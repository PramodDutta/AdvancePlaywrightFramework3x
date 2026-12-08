import { credentials } from '@config/credentials';
import { test } from '@fixtures/test-base';

test('logs in as the standard user @login', async ({ page, loginPage, inventoryPage }) => {
    await page.goto('/playwright/ttacart/');
    await loginPage.loginAs(credentials.standardUser, credentials.password);
    await inventoryPage.assertLoaded();
});
