import { test, expect } from '@playwright/test';
import { CartPage } from '../../src/pages/CartPage';

const origin = 'http://cart.test';
test.use({ baseURL: origin });

for (const items of [[], ['Backpack'], ['Backpack', 'Bike Light'], ['Backpack', 'Bike Light', 'Bottle']]) {
    test(`cart displays the correct product names for size ${items.length}`, async ({ page }) => {
        await page.route(origin + CartPage.PATH, route => route.fulfill({
            contentType: 'text/html',
            body: `<h1 data-test="title">Your Cart</h1>
                ${items.map(name => `<div data-test="inventory-item">
                    <span data-test="inventory-item-name">${name}</span>
                </div>`).join('')}`,
        }));

        const cart = new CartPage(page);
        await cart.open();
        expect(await cart.itemNamesList()).toEqual(items);
    });
}
