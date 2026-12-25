// Reads the product CSV and provides safe, read-only catalogue operations for the MCP server.

const REQUIRED_COLUMNS = ['Product Name', 'Product Category', 'Price', 'Count'];

function parseCsvRows(input) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];

    if (inQuotes) {
      if (character === '"' && input[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        inQuotes = false;
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"' && field.length === 0) {
      inQuotes = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      row.push(field.replace(/\r$/, ''));
      if (row.some((cell) => cell.trim() !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (inQuotes) {
    throw new Error('The product CSV contains an unclosed quoted field.');
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ''));
    if (row.some((cell) => cell.trim() !== '')) {
      rows.push(row);
    }
  }

  return rows;
}

export function parseProductsCsv(input) {
  if (typeof input !== 'string' || input.trim() === '') {
    throw new Error('The product CSV is empty.');
  }

  const rows = parseCsvRows(input);
  const headers = rows.shift()?.map((header) => header.trim()) ?? [];
  const indexes = Object.fromEntries(headers.map((header, index) => [header, index]));
  const missing = REQUIRED_COLUMNS.filter((column) => indexes[column] === undefined);

  if (missing.length > 0) {
    throw new Error('The product CSV is missing required columns: ' + missing.join(', ') + '.');
  }

  return rows.map((cells, rowIndex) => {
    const name = (cells[indexes['Product Name']] ?? '').trim();
    const category = (cells[indexes['Product Category']] ?? '').trim();
    const price = Number(cells[indexes.Price]);
    const count = Number(cells[indexes.Count]);

    if (!name || !category || !Number.isFinite(price) || price < 0 || !Number.isInteger(count) || count < 0) {
      throw new Error('Invalid product data on CSV row ' + (rowIndex + 2) + '.');
    }

    return { name, category, price, count };
  });
}

function readOptionalNumber(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return { value: undefined };
  }

  const number = typeof value === 'string' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) {
    return { error: fieldName + ' must be a non-negative number.' };
  }

  return { value: number };
}

export function searchProducts(products, args = {}) {
  if (args.query !== undefined && args.query !== null && typeof args.query !== 'string') {
    return { error: 'query must be text.' };
  }
  if (args.category !== undefined && args.category !== null && typeof args.category !== 'string') {
    return { error: 'category must be text.' };
  }
  if (args.inStockOnly !== undefined && typeof args.inStockOnly !== 'boolean') {
    return { error: 'inStockOnly must be true or false.' };
  }

  const maxPrice = readOptionalNumber(args.maxPrice, 'maxPrice');
  if (maxPrice.error) {
    return maxPrice;
  }

  const maxResults = readOptionalNumber(args.maxResults, 'maxResults');
  if (maxResults.error || (maxResults.value !== undefined && (!Number.isInteger(maxResults.value) || maxResults.value < 1))) {
    return { error: 'maxResults must be a positive whole number.' };
  }

  const query = args.query?.trim().toLowerCase() ?? '';
  const category = args.category?.trim().toLowerCase() ?? '';
  const limit = Math.min(maxResults.value ?? 12, 30);
  const matches = products.filter((product) => {
    const matchesText = !query || (product.name + ' ' + product.category).toLowerCase().includes(query);
    const matchesCategory = !category || product.category.toLowerCase() === category;
    const matchesPrice = maxPrice.value === undefined || product.price <= maxPrice.value;
    const matchesStock = args.inStockOnly !== true || product.count > 0;
    return matchesText && matchesCategory && matchesPrice && matchesStock;
  });

  return {
    count: matches.length,
    products: matches.slice(0, limit).map((product) => ({ ...product })),
  };
}

export function getInventorySummary(products) {
  const categories = new Map();

  for (const product of products) {
    const current = categories.get(product.category) ?? { category: product.category, skuCount: 0, listedUnits: 0 };
    current.skuCount += 1;
    current.listedUnits += product.count;
    categories.set(product.category, current);
  }

  return {
    productTypes: products.length,
    listedUnits: products.reduce((total, product) => total + product.count, 0),
    categories: [...categories.values()].sort((left, right) => left.category.localeCompare(right.category)),
  };
}

export function getCategories(products) {
  return [...new Set(products.map((product) => product.category))].sort((left, right) => left.localeCompare(right));
}

export const PRODUCT_TOOLS = [
  {
    name: 'search_products',
    description: 'Search the product catalogue by product name, category, maximum listed price, or listed stock. With no arguments, returns the first products alphabetically.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words found in a product name or category.' },
        category: { type: 'string', description: 'An exact category name from the catalogue.' },
        maxPrice: { type: 'number', minimum: 0, description: 'Only products at or below this numeric price.' },
        inStockOnly: { type: 'boolean', description: 'When true, only products with a listed count above zero.' },
        maxResults: { type: 'number', minimum: 1, maximum: 30, description: 'Maximum number of products to return. Defaults to 12.' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_product_categories',
    description: 'List the exact product categories available in the catalogue.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_inventory_summary',
    description: 'Return the number of product types and the listed unit counts, grouped by category.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
];
