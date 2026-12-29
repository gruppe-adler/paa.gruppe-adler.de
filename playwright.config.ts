import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './e2e',
    globalSetup: './e2e/global-setup.ts',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
    use: {
        trace: 'retain-on-failure'
    },
    expect: {
        timeout: 10_000
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]
});
