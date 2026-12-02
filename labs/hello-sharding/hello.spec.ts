import { expect, test } from '@playwright/test';

function greet(name: string) {
    return `Hello, ${name}!`;
}

test('say hello to World', () => {
    expect(greet('World')).toBe('Hello, World!');
});

test('say hello to Moon', () => {
    expect(greet('Moon')).toBe('Hello, Moon!');
});
