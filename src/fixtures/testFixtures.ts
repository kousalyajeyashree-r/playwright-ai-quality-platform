import { test as base, expect } from '@playwright/test';
import { StorefrontPage } from '../pages/StorefrontPage';
import { CheckoutPage } from '../pages/CheckoutPage';

export interface NetworkFaultController {
  injectApiStatus(urlPattern: string | RegExp, status: number, body: Record<string, unknown>): Promise<void>;
}

type QualityFixtures = {
  storefront: StorefrontPage;
  checkout: CheckoutPage;
  faultInjector: NetworkFaultController;
  consoleErrors: string[];
};

export const test = base.extend<QualityFixtures>({
  storefront: async ({ page }, use) => {
    await use(new StorefrontPage(page));
  },
  checkout: async ({ page }, use) => {
    await use(new CheckoutPage(page));
  },
  faultInjector: async ({ page }, use) => {
    await use({
      async injectApiStatus(urlPattern, status, body) {
        await page.route(urlPattern, async (route) => {
          await route.fulfill({
            status,
            contentType: 'application/json',
            body: JSON.stringify(body),
          });
        });
      },
    });
  },
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await use(errors);
  },
});

export { expect };
