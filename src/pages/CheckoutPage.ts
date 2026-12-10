import { expect, type Locator, type Page } from '@playwright/test';

export interface CustomerDetails {
  name: string;
  email: string;
  city: string;
}

export class CheckoutPage {
  readonly page: Page;
  readonly promoInput: Locator;
  readonly applyPromoButton: Locator;
  readonly promoFeedback: Locator;
  readonly subtotal: Locator;
  readonly discount: Locator;
  readonly shipping: Locator;
  readonly grandTotal: Locator;
  readonly nameInput: Locator;
  readonly emailInput: Locator;
  readonly cityInput: Locator;
  readonly placeOrderButton: Locator;
  readonly statusBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.promoInput = page.getByTestId('promo-input');
    this.applyPromoButton = page.getByTestId('apply-promo');
    this.promoFeedback = page.getByTestId('promo-feedback');
    this.subtotal = page.getByTestId('subtotal');
    this.discount = page.getByTestId('discount');
    this.shipping = page.getByTestId('shipping');
    this.grandTotal = page.getByTestId('grand-total');
    this.nameInput = page.getByTestId('customer-name');
    this.emailInput = page.getByTestId('customer-email');
    this.cityInput = page.getByTestId('shipping-city');
    this.placeOrderButton = page.getByTestId('place-order-btn');
    this.statusBanner = page.getByTestId('checkout-status');
  }

  async applyPromo(code: string): Promise<void> {
    await this.promoInput.fill(code);
    await this.applyPromoButton.click();
  }

  async removeItem(sku: string): Promise<void> {
    await this.page.getByTestId(`remove-${sku}`).click();
  }

  async submitOrder(customer: CustomerDetails): Promise<void> {
    await this.nameInput.fill(customer.name);
    await this.emailInput.fill(customer.email);
    await this.cityInput.fill(customer.city);
    await this.placeOrderButton.click();
    await expect(this.statusBanner).toBeVisible();
  }
}
