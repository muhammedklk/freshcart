import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateCartTotals, hydrateCartItems, itemKey } from '../services/cartService.js';
import { DEFAULT_STORE_CONFIG } from '../services/deliveryService.js';
import { formatINR, slugify } from '../utils/format.js';

describe('FreshCart Frontend Unit Tests', () => {
  it('formats INR cleanly and generates URL-safe slugs', () => {
    assert.equal(formatINR(1250), '₹1,250');
    assert.equal(formatINR(0), '₹0');
    assert.equal(slugify('Dairy & Eggs 500g'), 'dairy-and-eggs-500g');
  });

  it('hydrates cart items dynamically from injected catalog resolver instead of stale static imports', () => {
    const dynamicCatalog = {
      'custom-sku': {
        id: 'custom-sku',
        name: 'Custom Farm Figs',
        price: 320,
        originalPrice: 400,
        unit: '250 g',
        variants: [{ label: '500 g', unit: '500 g', price: 600, originalPrice: 750 }],
      },
    };
    const items = hydrateCartItems(
      [{ id: 'custom-sku', unit: '500 g', quantity: 2 }],
      (id) => dynamicCatalog[id] || null,
    );

    assert.equal(items.length, 1);
    assert.equal(items[0].key, itemKey('custom-sku', '500 g'));
    assert.equal(items[0].price, 600);
    assert.equal(items[0].originalPrice, 750);
  });

  it('computes cart totals using dynamic StoreConfig delivery, threshold, auto-offer, and tax rules', () => {
    const items = [
      { id: 'item-1', quantity: 2, price: 200, originalPrice: 250, product: { price: 200, originalPrice: 250 } },
    ];
    const cfg = {
      ...DEFAULT_STORE_CONFIG,
      deliveryFee: 45,
      freeDeliveryThreshold: 500,
      autoDiscountThreshold: 350,
      autoDiscountAmount: 40,
      taxRate: 5,
      taxIncludedInPrice: false,
    };
    const totals = calculateCartTotals(items, '', { storeConfig: cfg });
    assert.equal(totals.subtotal, 400);
    assert.equal(totals.itemSavings, 100);
    assert.equal(totals.autoDiscount, 40);
    assert.equal(totals.delivery, 45);
    assert.equal(totals.taxAmount, 18); // 5% of (400 - 40) = 18
    assert.equal(totals.total, 423); // 360 + 45 + 18
  });

  it('applies mock fallback coupons in local mock mode cleanly and rejects inactive ones', () => {
    const items = [{ id: 'a', quantity: 1, price: 600, originalPrice: 600, product: { price: 600 } }];
    const withFresh = calculateCartTotals(items, 'FRESH150');
    assert.equal(withFresh.couponDiscount, 150);
    assert.equal(withFresh.delivery, 59);
    assert.equal(withFresh.total, 509);

    const invalid = calculateCartTotals(items, 'DOESNOTEXIST');
    assert.equal(invalid.couponDiscount, 0);
  });
});

describe('API base & URL resolution for unified deployment', () => {
  it('defaults to mock mode in Node test env and relative /api in Vite browser env without /api duplication', async () => {
    const { API_CONFIG, normalizeApiBase, resolveApiUrl } = await import('../config/api.js');
    const { getAdminApiBase } = await import('../services/adminService.js');

    assert.equal(API_CONFIG.baseUrl, '');
    assert.equal(API_CONFIG.useMock, true);
    assert.equal(getAdminApiBase(), '/api');

    assert.equal(normalizeApiBase('', true), '/api');
    assert.equal(normalizeApiBase('/', true), '/api');
    assert.equal(normalizeApiBase('/api/', true), '/api');
    assert.equal(normalizeApiBase('/api/api/', true), '/api');
    assert.equal(normalizeApiBase('https://freshcart.example.com/api/', true), 'https://freshcart.example.com/api');

    assert.equal(resolveApiUrl('/products', '/api'), '/api/products');
    assert.equal(resolveApiUrl('/api/products', '/api'), '/api/products');
    assert.equal(resolveApiUrl('orders/123', '/api'), '/api/orders/123');
    assert.equal(resolveApiUrl('/api?ok=1', '/api'), '/api?ok=1');
    assert.equal(resolveApiUrl('/auth/refresh', '/api'), '/api/auth/refresh');
  });
});

