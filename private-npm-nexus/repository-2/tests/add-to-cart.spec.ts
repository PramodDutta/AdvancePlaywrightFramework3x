import { test, expect } from '@tta/tta-cart-common';

test('a shopper can add the red shirt to an empty cart', async ({
  page, loginPage, inventoryPage, cartPage,
}) => {
  const productId = 'test-allthethings-tshirt-red';
  await loginPage.open();
  await loginPage.loginAs(process.env.STANDARD_USER ?? 'standard_user', process.env.TTA_SECRET ?? 'tta_secret');
  await inventoryPage.assertLoaded();
  await inventoryPage.addToCart(productId);
  await inventoryPage.openCart();

  await cartPage.assertLoaded();
  await expect(page.getByTestId('inventory-item')).toHaveCount(1);
  await expect(page.getByTestId(`remove-${productId}`)).toBeVisible();
});
