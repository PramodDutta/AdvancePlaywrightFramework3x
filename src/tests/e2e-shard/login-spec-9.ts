import { test } from '@fixtures/test-base';

test('rejects a wrong username and password', async ({ page, loginPage }) => {
    await page.goto('/playwright/ttacart/');
    await loginPage.loginAs('unknown_user', 'wrong_password');
    await loginPage.expectErrorContains('Username and password do not match');
});
