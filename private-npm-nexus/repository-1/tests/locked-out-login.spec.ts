import { test, expect } from '@tta/tta-cart-common';

test('a locked-out shopper stays on the login page', async ({ page, loginPage }) => {
  await loginPage.open();
  const loginURL = page.url();
  await loginPage.loginAs('locked_out_user', process.env.TTA_SECRET ?? 'tta_secret');

  await loginPage.expectErrorContains('locked out');
  await expect(page).toHaveURL(loginURL);
});
