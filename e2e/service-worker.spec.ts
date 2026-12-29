import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { DIST, type DistServer, download, expect, fileItem, fixture, PAA_DXT1, test } from './helpers';

/**
 * Open the app and wait until it's fully installed for offline use
 */
async function install(page: Page): Promise<void> {
    await page.goto('/');

    await expect
        .poll(async () => await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state))
        .toBe('activated');
}

/**
 * Install the app, take the server down and open the app again
 */
async function openOffline(page: Page, server: DistServer): Promise<string[]> {
    await install(page);
    await server.close();

    const failedRequests: string[] = [];
    page.on('requestfailed', req => {
        if (req.url().startsWith(server.url)) failedRequests.push(req.url());
    });

    await page.reload();

    return failedRequests;
}

/**
 * Install the app, deploy a new version of it (recognizable by its title)
 * and open the app again, which makes it find the update.
 */
async function openWithUpdateAvailable(page: Page, server: DistServer): Promise<void> {
    await install(page);

    const html = await readFile(path.join(DIST, 'index.html'), 'utf8');
    const serviceWorker = await readFile(path.join(DIST, 'service-worker.js'), 'utf8');
    // The precache manifest within the service worker references each file with a hash of its content
    const revision = createHash('md5').update(html).digest('hex');
    expect(serviceWorker).toContain(revision);

    server.overrides.set('/index.html', html.replace('<title>', '<title>v2 '));
    server.overrides.set('/service-worker.js', serviceWorker.replaceAll(revision, 'v2'));

    await page.reload();

    await expect(page.getByTestId('snackbar')).toContainText('Update available', { timeout: 15_000 });
    await expect(page).not.toHaveTitle(/^v2/);
}

test('installs the service worker and announces offline support', async ({ page, server }) => {
    await install(page);

    await expect(page.getByTestId('snackbar')).toContainText('Ready to work offline');
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.scriptURL)).toBe(
        `${server.url}/service-worker.js`
    );
});

test('hides the offline announcement after a few seconds', async ({ page }) => {
    await install(page);

    await expect(page.getByTestId('snackbar')).toBeVisible();
    await expect(page.getByTestId('snackbar')).toBeHidden({ timeout: 15_000 });
});

test('hides the offline announcement when it is dismissed', async ({ page }) => {
    await install(page);

    await page.getByTestId('snackbar-action-dismiss').click();

    await expect(page.getByTestId('snackbar')).toBeHidden({ timeout: 3_000 });
});

test('announces offline support only on the first visit', async ({ page }) => {
    await install(page);
    await page.reload();

    // The app decides about the announcement once its registration is done, which is before this one is
    await page.evaluate(async () => await navigator.serviceWorker.register('/service-worker.js'));
    expect(await page.getByTestId('snackbar').count()).toBe(0);
});

test('loads while offline', async ({ page, server }) => {
    const failedRequests = await openOffline(page, server);

    await expect(page.getByTestId('home')).toBeVisible();
    await expect(page.getByTestId('convert-files')).not.toHaveClass(/grad-paa-btn--loader/);
    // The logo animation replaces the placeholder image with a canvas
    await expect(page.getByTestId('logo').locator('canvas')).toBeVisible();
    await page.evaluate(async () => await document.fonts.ready);
    expect(failedRequests).toEqual([]);
});

test('converts files while offline', async ({ page, server }) => {
    const failedRequests = await openOffline(page, server);

    await page.getByTestId('file-input').setInputFiles([fixture('opaque.png'), fixture('dxt5.paa')]);

    const paa = await download(fileItem(page, 'opaque.paa').getByTestId('file-item-main-action-done'));
    expect(paa.data.readUInt16LE(0)).toBe(PAA_DXT1);
    await expect(fileItem(page, 'dxt5.png').getByTestId('file-item-main-action-done')).toBeVisible();
    expect(failedRequests).toEqual([]);
});

test('switches to the new version when an update is accepted', async ({ page, server }) => {
    await openWithUpdateAvailable(page, server);

    await page.getByTestId('snackbar-action-reload').click();

    await expect(page).toHaveTitle(/^v2/);
});

test('stays on the installed version when an update is dismissed', async ({ page, server }) => {
    await openWithUpdateAvailable(page, server);

    await page.getByTestId('snackbar-action-dismiss').click();
    await expect(page.getByTestId('snackbar')).toBeHidden();

    await page.reload();
    await expect(page).not.toHaveTitle(/^v2/);
    await expect(page.getByTestId('home')).toBeVisible();
});
