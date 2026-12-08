import { credentials } from '@config/credentials';
import { expect, test } from '@fixtures/test-base';

test('requires a username', async ({ page }) => {
    await page.goto('/playwright/ttacart/');
    await page.locator('[data-test="password"]').fill(credentials.password);
    await page.locator('[data-test="login-button"]').click();
    await expect(page.locator('[data-test="username"]:invalid')).toBeFocused();
});
