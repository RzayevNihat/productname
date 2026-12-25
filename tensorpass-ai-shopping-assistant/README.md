# Product Finder — TensorPass AI Connect demo

A small, read-only AI shopping assistant built with **TensorPass AI Connect**, an MCP server and the sample product catalogue from the Product Management App repository. When run inside that repository, it reads the parent `products.csv`; when downloaded on its own, it falls back to the small sample `products.csv` bundled here.

The visitor asks a question in natural language. AI Connect passes the question to the visitor's connected AI account, while the MCP server exposes only three read-only tools:

- `search_products` — filters products by text, category, listed price and listed count.
- `get_product_categories` — returns the categories present in the CSV.
- `get_inventory_summary` — returns product and listed-unit counts by category.

No product, customer or order records can be changed through the assistant. The app does not expose customer records. The CSV has no currency column, so the assistant is instructed not to invent one.

## Requirements

- Node.js 22 or later
- npm
- A browser with AI Wallet installed, or another sign-in option supported by the TensorPass chat

## Run locally

From the repository root:

```powershell
cd tensorpass-ai-shopping-assistant
Copy-Item .env.example .env
npm install
```

Open `.env` and set `TENSORPASS_SITE_KEY` to the public site key shown on [Your sites](https://plan.tensorpass.app/sites). Leave it blank if you only want to inspect the page; the key enables TensorPass site-key features such as free answers and TensorPass sign-in.

The key currently shown for `aiconnect-python-demo.example` is tied to a placeholder domain. It can be useful for local testing, but it does not make the demo publicly reachable. Before deploying, create a new key in Your sites for the exact public domain or hosting subdomain you will use, then set it as `TENSORPASS_SITE_KEY` in the host's environment. This server automatically serves the required verification line at `/.well-known/tensorpass-site.txt` when that variable is set. The TensorPass site-key guide also allows the same line as a DNS TXT record named `_tensorpass.<domain>`.

Start the server:

```powershell
npm start
```

Open [http://localhost:7107](http://localhost:7107). Connect AI Wallet or use one of the sign-in options shown by the chat. The MCP endpoint is served from the same origin at `/api/mcp`. On the TensorPass listing page, keep **The SDK** selected: the chat element declares `mcp="/api/mcp"`, which the SDK can announce once the public site and endpoint are reachable. Do not enter `localhost` as a public MCP address.

## Try these questions

- “Show me headphones under 60.”
- “Which products are in the Bakery category?”
- “Find products with a listed count above 40.”
- “Summarise the catalogue by category.”

Prices and counts are only the values in the repository's sample CSV. The currency is not specified in that file, and the count is not a guarantee of live stock.

## Tests

```powershell
npm test
```

The tests cover CSV parsing (including quoted commas), missing columns, combined search filters, result limits, category aggregation and invalid filter values. They use Node's built-in test runner and need no external test framework.

## Configuration and security

- `TENSORPASS_SITE_KEY` is injected into the HTML by the server at runtime. It is not hard-coded in the page.
- `.env` and `node_modules/` are excluded by `.gitignore`.
- A TensorPass site key is designed to be public; it is not an AI-provider API key. Never put provider credentials or private tokens in the browser or in Git.
- The MCP server exposes read-only catalogue tools only. It never writes to the CSV or exposes customer data.
- For a public deployment, serve the page and `/api/mcp` from the same HTTPS origin. Set a new site key for the real domain.

## Project structure

```text
tensorpass-ai-shopping-assistant/
├── .env.example
├── .gitignore
├── README.md
├── catalog.mjs
├── index.html
├── package.json
├── products.csv
├── server.mjs
└── test/
    └── catalog.test.mjs
```

## Technologies

TensorPass AI Connect Web Components · Model Context Protocol (MCP) · Node.js HTTP server · JavaScript ES modules · Node.js test runner.
