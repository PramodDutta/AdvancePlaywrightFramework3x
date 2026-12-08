import { credentials } from '@config/credentials';
import { test } from '@fixtures/test-base';

test('logs in as error_user', async ({ page, loginPage, inventoryPage }) => {
    await page.goto('/playwright/ttacart/');
    await loginPage.loginAs('error_user', credentials.password);
    await inventoryPage.assertLoaded();
});
