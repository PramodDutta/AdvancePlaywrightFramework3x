import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: '.',
    fullyParallel: true,
    workers: 1,
    forbidOnly: true,
    projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
    use: { trace: 'retain-on-failure' },
});
