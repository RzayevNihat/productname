// Serves the product assistant page and a read-only MCP server backed by a product CSV.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import {
  getCategories,
  getInventorySummary,
  parseProductsCsv,
  PRODUCT_TOOLS,
  searchProducts,
} from './catalog.mjs';

const PORT = Number(process.env.PORT ?? 7107);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('PORT must be a valid TCP port.');
}

const SITE_KEY = process.env.TENSORPASS_SITE_KEY?.trim() ?? '';

async function loadProductCsv() {
  try {
    return await readFile(new URL('../products.csv', import.meta.url), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
    return readFile(new URL('./products.csv', import.meta.url), 'utf8');
  }
}

const products = parseProductsCsv(await loadProductCsv());
const pageTemplate = await readFile(new URL('./index.html', import.meta.url), 'utf8');

function escapeAttribute(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

function renderPage() {
  const siteKeyAttribute = SITE_KEY ? ' data-site-key="' + escapeAttribute(SITE_KEY) + '"' : '';
  return pageTemplate.replace(' data-site-key="__TENSORPASS_SITE_KEY__"', siteKeyAttribute);
}

function createProductMcpServer() {
  const server = new Server(
    { name: 'product-catalogue', version: '1.0.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: PRODUCT_TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    let result;

    if (params.name === 'search_products') {
      result = searchProducts(products, params.arguments ?? {});
    } else if (params.name === 'get_product_categories') {
      result = { categories: getCategories(products) };
    } else if (params.name === 'get_inventory_summary') {
      result = getInventorySummary(products);
    } else {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Unknown read-only tool: ' + params.name }],
      };
    }

    return {
      isError: Boolean(result.error),
      content: [{ type: 'text', text: JSON.stringify(result) }],
    };
  });

  return server;
}

async function handleMcp(request, response) {
  const mcpServer = createProductMcpServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });

  response.on('close', () => {
    void transport.close();
    void mcpServer.close();
  });

  await mcpServer.connect(transport);
  await transport.handleRequest(request, response);
}

const httpServer = createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');

  if (request.method === 'GET' && pathname === '/healthz') {
    response.writeHead(200, {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    }).end('ok');
    return;
  }

  if (request.method === 'GET' && pathname === '/.well-known/tensorpass-site.txt') {
    if (!SITE_KEY) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('TensorPass site key is not configured.');
      return;
    }

    response.writeHead(200, {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    }).end('tensorpass-key=' + SITE_KEY + '\\n');
    return;
  }

  if (request.method === 'GET' && pathname === '/') {
    response.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    }).end(renderPage());
    return;
  }

  if (pathname === '/api/mcp') {
    handleMcp(request, response).catch((error) => {
      console.error('MCP request failed:', error);
      if (!response.headersSent) {
        response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      }
      if (!response.writableEnded) {
        response.end('The product assistant could not complete this MCP request.');
      }
    });
    return;
  }

  response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
});

httpServer.listen(PORT, () => {
  console.log('Product assistant is running at http://localhost:' + PORT);
  console.log('Loaded ' + products.length + ' product records from the CSV catalogue.');
  console.log(SITE_KEY ? 'TensorPass site key: configured.' : 'TensorPass site key: not set (AI Wallet users can still test the chat).');
});
