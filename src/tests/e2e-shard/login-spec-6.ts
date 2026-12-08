import { credentials } from '@config/credentials';
import { test } from '@fixtures/test-base';

test('rejects a locked-out user', async ({ page, loginPage }) => {
    await page.goto('/playwright/ttacart/');
    await loginPage.loginAs('locked_out_user', credentials.password);
    await loginPage.expectErrorContains('locked out');
});
