import { credentials } from '@config/credentials';
import { test } from '@fixtures/test-base';

test('rejects a wrong password', async ({ page, loginPage }) => {
    await page.goto('/playwright/ttacart/');
    await loginPage.loginAs(credentials.standardUser, 'wrong_password');
    await loginPage.expectErrorContains('Username and password do not match');
});
