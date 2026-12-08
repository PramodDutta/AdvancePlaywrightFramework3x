import { expect, test } from '@fixtures/test-base';

test('rejects both fields blank', async ({ page }) => {
    await page.goto('/playwright/ttacart/');
    await page.locator('[data-test="login-button"]').click();
    await expect(page.locator('form input:invalid')).toHaveCount(2);
});
