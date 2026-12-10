import { test, expect } from '@playwright/test';
import {
  ApiErrorSchema,
  OrderResponseSchema,
  ProductListResponseSchema,
} from '../../src/contracts/schemas';

const AUTH_HEADERS = {
  'x-api-token': 'novacart-demo-token',
};

test.describe('Microservice API & Contract Validation', () => {
  test('validates product catalog schema, pagination & latency SLA (<300ms) @smoke', async ({ request }) => {
    const start = Date.now();
    const res = await request.get('/api/products?page=1&limit=3&sort=price-asc');
    const durationMs = Date.now() - start;

    expect(res.status()).toBe(200);
    expect(durationMs).toBeLessThan(300);

    const parsed = ProductListResponseSchema.parse(await res.json());
    expect(parsed.items).toHaveLength(3);
    expect(parsed.pagination).toEqual({ page: 1, limit: 3, total: 6 });
  });

  test('detects breaking API contract drift via Zod schema enforcement', async ({ request }) => {
    const res = await request.get('/api/products', {
      headers: { 'x-mock-fault': 'schema-drift' },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    const result = ProductListResponseSchema.safeParse(body);
    expect(result.success).toBe(false);
  });

  test('enforces API authentication and validates error contract on unauthorized POST', async ({ request }) => {
    const res = await request.post('/api/orders', {
      data: {
        customer: { name: 'No Auth', email: 'noauth@example.com', city: 'Bengaluru' },
        items: [{ sku: 'SKU-101', qty: 1 }],
      },
    });
    expect(res.status()).toBe(401);
    const err = ApiErrorSchema.parse(await res.json());
    expect(err.code).toBe('UNAUTHORIZED');
  });

  test('creates and retrieves an order with FLAT15 discount calculation', async ({ request }) => {
    const createRes = await request.post('/api/orders', {
      headers: AUTH_HEADERS,
      data: {
        customer: { name: 'Contract Runner', email: 'contract@example.com', city: 'Bengaluru' },
        promoCode: 'FLAT15',
        items: [{ sku: 'SKU-103', qty: 1 }], // $119 - $15 = $104
      },
    });
    expect(createRes.status()).toBe(201);
    const created = OrderResponseSchema.parse(await createRes.json());
    expect(created.discount).toBe(15);
    expect(created.total).toBe(104);

    const fetchRes = await request.get(`/api/orders/${created.orderId}`);
    expect(fetchRes.status()).toBe(200);
    const fetched = OrderResponseSchema.parse(await fetchRes.json());
    expect(fetched.orderId).toBe(created.orderId);
  });

  test('rejects orders exceeding available stock with 409 conflict contract', async ({ request }) => {
    const res = await request.post('/api/orders', {
      headers: AUTH_HEADERS,
      data: {
        customer: { name: 'Stock Tester', email: 'stock@example.com', city: 'Bengaluru' },
        items: [{ sku: 'SKU-105', qty: 1 }],
      },
    });
    expect(res.status()).toBe(409);
    const err = ApiErrorSchema.parse(await res.json());
    expect(err.code).toBe('OUT_OF_STOCK');
  });
});
