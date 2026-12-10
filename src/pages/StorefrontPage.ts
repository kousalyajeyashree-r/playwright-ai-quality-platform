import { expect, type Locator, type Page } from '@playwright/test';

export class StorefrontPage {
  readonly page: Page;
  readonly searchInput: Locator;
  readonly categoryFilter: Locator;
  readonly sortSelect: Locator;
  readonly productCards: Locator;
  readonly catalogError: Locator;
  readonly cartBadge: Locator;

  constructor(page: Page) {
    this.page = page;
    this.searchInput = page.getByTestId('search-input');
    this.categoryFilter = page.getByTestId('category-filter');
    this.sortSelect = page.getByTestId('sort-select');
    this.productCards = page.getByTestId('product-card');
    this.catalogError = page.locator('#catalog-error');
    this.cartBadge = page.getByTestId('cart-badge');
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
    await expect(this.productCards.first()).toBeVisible();
  }

  async search(query: string): Promise<void> {
    await this.searchInput.fill(query);
  }

  async filterByCategory(category: 'all' | 'electronics' | 'home' | 'accessories'): Promise<void> {
    await this.categoryFilter.selectOption(category);
  }

  async sortBy(sort: 'featured' | 'price-asc' | 'price-desc'): Promise<void> {
    await this.sortSelect.selectOption(sort);
  }

  async addProductToCart(sku: string): Promise<void> {
    await this.page.getByTestId(`add-${sku}`).click();
  }

  async getVisiblePrices(): Promise<number[]> {
    const texts = await this.productCards.locator('.price').allTextContents();
    return texts.map((t) => Number(t.replace(/[^0-9.]/g, '')));
  }
}
