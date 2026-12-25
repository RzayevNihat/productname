import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCategories,
  getInventorySummary,
  parseProductsCsv,
  searchProducts,
} from '../catalog.mjs';

const CSV = [
  'Product Name,Product Category,Price,Count',
  'Apple,Food,0.5,43',
  'Headphones,Electronics,50,0',
  '"Coffee, ground",Food,4.25,12',
].join('\n');

test('parses the required catalogue columns and quoted commas', () => {
  const products = parseProductsCsv(CSV);
  assert.equal(products.length, 3);
  assert.deepEqual(products[2], { name: 'Coffee, ground', category: 'Food', price: 4.25, count: 12 });
});

test('rejects a CSV that is missing a required column', () => {
  assert.throws(() => parseProductsCsv('Product Name,Price\nApple,0.5'), /missing required columns/);
});

test('searches by text, category, maximum price and listed stock', () => {
  const products = parseProductsCsv(CSV);
  const result = searchProducts(products, {
    query: 'head',
    category: 'Electronics',
    maxPrice: 60,
    inStockOnly: true,
  });
  assert.deepEqual(result, { count: 0, products: [] });
});

test('returns filtered products and enforces a result limit', () => {
  const products = parseProductsCsv(CSV);
  const result = searchProducts(products, { category: 'Food', maxResults: 1 });
  assert.equal(result.count, 2);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].name, 'Apple');
});

test('returns categories and an inventory summary without customer data', () => {
  const products = parseProductsCsv(CSV);
  assert.deepEqual(getCategories(products), ['Electronics', 'Food']);
  assert.deepEqual(getInventorySummary(products), {
    productTypes: 3,
    listedUnits: 55,
    categories: [
      { category: 'Electronics', skuCount: 1, listedUnits: 0 },
      { category: 'Food', skuCount: 2, listedUnits: 55 },
    ],
  });
});

test('rejects malformed search filters instead of silently ignoring them', () => {
  const products = parseProductsCsv(CSV);
  assert.match(searchProducts(products, { maxPrice: -1 }).error, /non-negative number/);
  assert.match(searchProducts(products, { inStockOnly: 'yes' }).error, /true or false/);
});
