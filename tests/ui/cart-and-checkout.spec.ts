import { test, expect } from '../../src/fixtures/testFixtures';
import { OrderResponseSchema } from '../../src/contracts/schemas';

test.describe('Cart, Promo Pricing & Express Checkout', () => {
  test('completes full Search -> Cart -> Promo -> Checkout E2E journey with API verification @smoke', async ({
    storefront,
    checkout,
    page,
    request,
    consoleErrors,
  }) => {
    await storefront.goto();
    await storefront.addProductToCart('SKU-101'); // $79.99 (free shipping >= $75)
    await expect(storefront.cartBadge).toContainText('1');

    await checkout.applyPromo('SAVE10');
    await expect(checkout.promoFeedback).toContainText('SAVE10 applied');
    await expect(checkout.subtotal).toHaveText('$79.99');
    await expect(checkout.discount).toHaveText('-$8.00');
    await expect(checkout.shipping).toHaveText('$0.00');
    await expect(checkout.grandTotal).toHaveText('$71.99');

    const [orderResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/orders') && res.request().method() === 'POST'),
      checkout.submitOrder({
        name: 'Jeyashree Saravanan',
        email: 'kousalya.jeyashree@gmail.com',
        city: 'Bengaluru',
      }),
    ]);

    expect(orderResponse.status()).toBe(201);
    const createdOrder = OrderResponseSchema.parse(await orderResponse.json());
    await expect(checkout.statusBanner).toContainText(createdOrder.orderId);
    await expect(storefront.cartBadge).toContainText('0');

    // Cross-layer UI + API consistency check
    const lookup = await request.get(`/api/orders/${createdOrder.orderId}`);
    expect(lookup.status()).toBe(200);
    const persisted = OrderResponseSchema.parse(await lookup.json());
    expect(persisted.total).toBe(71.99);
    expect(consoleErrors).toEqual([]);
  });

  test('applies shipping fee under $75 and handles invalid promo gracefully', async ({ storefront, checkout }) => {
    await storefront.goto();
    await storefront.addProductToCart('SKU-102'); // $34.50
    await checkout.applyPromo('EXPIRED99');

    await expect(checkout.promoFeedback).toContainText('Invalid promo code');
    await expect(checkout.shipping).toHaveText('$7.99');
    await expect(checkout.grandTotal).toHaveText('$42.49');

    await checkout.removeItem('SKU-102');
    await expect(storefront.cartBadge).toContainText('0');
  });

  test('blocks empty cart submission with clear validation alert', async ({ storefront, checkout }) => {
    await storefront.goto();
    await checkout.submitOrder({
      name: 'QA Test User',
      email: 'qa@example.com',
      city: 'Bengaluru',
    });
    await expect(checkout.statusBanner).toContainText('Add at least one item');
  });
});
