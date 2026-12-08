import { credentials } from '@config/credentials';
import { test } from '@fixtures/test-base';

test('rejects an unknown username', async ({ page, loginPage }) => {
    await page.goto('/playwright/ttacart/');
    await loginPage.loginAs('unknown_user', credentials.password);
    await loginPage.expectErrorContains('Username and password do not match');
});
