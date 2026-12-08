import { test as base } from '@playwright/test';
import { CartPage } from './pages/CartPage';
import { InventoryPage } from './pages/InventoryPage';
import { LoginPage } from './pages/LoginPage';

export { expect } from '@playwright/test';
export { CartPage, InventoryPage, LoginPage };
export { UtilElementLocator } from './utils/UtilElementLocator';
export { createLogger } from './utils/logger';
export { visualStep } from './utils/visualSteps';

type CartFixtures = {
  loginPage: LoginPage;
  inventoryPage: InventoryPage;
  cartPage: CartPage;
};

export const test = base.extend<CartFixtures>({
  loginPage: async ({ page }, use) => { await use(new LoginPage(page)); },
  inventoryPage: async ({ page }, use) => { await use(new InventoryPage(page)); },
  cartPage: async ({ page }, use) => { await use(new CartPage(page)); },
});
