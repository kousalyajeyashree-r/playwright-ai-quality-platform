import { test, expect } from '../../src/fixtures/testFixtures';

test.describe('Search & Product Listing Page (PLP)', () => {
  test('filters products by search keyword and category @smoke', async ({ storefront, consoleErrors }) => {
    await storefront.goto();
    await expect(storefront.productCards).toHaveCount(6);

    await storefront.filterByCategory('electronics');
    await expect(storefront.productCards).toHaveCount(3);

    await storefront.search('Keyboard');
    await expect(storefront.productCards).toHaveCount(1);
    await expect(storefront.productCards.first()).toContainText('ProMech Compact Keyboard');
    expect(consoleErrors).toEqual([]);
  });

  test('sorts catalog by price ascending and descending', async ({ storefront }) => {
    await storefront.goto();

    await storefront.sortBy('price-asc');
    await expect(storefront.productCards.first()).toContainText('Nordic Thermal Flask');
    const ascPrices = await storefront.getVisiblePrices();
    expect(ascPrices).toEqual([...ascPrices].sort((a, b) => a - b));

    await storefront.sortBy('price-desc');
    await expect(storefront.productCards.first()).toContainText('ProMech Compact Keyboard');
    const descPrices = await storefront.getVisiblePrices();
    expect(descPrices).toEqual([...descPrices].sort((a, b) => b - a));
  });

  test('disables Add to Cart for out-of-stock SKUs', async ({ storefront, page }) => {
    await storefront.goto();
    const outOfStockBtn = page.getByTestId('add-SKU-105');
    await expect(outOfStockBtn).toBeDisabled();
    await expect(outOfStockBtn).toHaveText(/Out of Stock/i);
  });

  test('surfaces resilient error banner when catalog API fails (network fault injection)', async ({
    storefront,
    faultInjector,
    page,
  }) => {
    await faultInjector.injectApiStatus(/\/api\/products/, 503, {
      error: 'Catalog microservice temporarily unavailable',
      code: 'UPSTREAM_503',
    });

    await page.goto('/');
    await expect(storefront.catalogError).toBeVisible();
    await expect(storefront.catalogError).toContainText('503');
  });
});
