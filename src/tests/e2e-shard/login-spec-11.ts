import { credentials } from '@config/credentials';
import { expect, test } from '@fixtures/test-base';

test('requires a password', async ({ page }) => {
    await page.goto('/playwright/ttacart/');
    await page.locator('[data-test="username"]').fill(credentials.standardUser);
    await page.locator('[data-test="login-button"]').click();
    await expect(page.locator('[data-test="password"]:invalid')).toBeFocused();
});
