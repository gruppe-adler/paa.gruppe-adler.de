import { readFile } from 'node:fs/promises';
import type { Page, Route } from '@playwright/test';
import { download, expect, fileItem, fixture, test } from './helpers';

// Workers that are controlled by the service worker would get the WebAssembly module from its cache
test.use({ serviceWorkers: 'block' });

/**
 * Hold back the WebAssembly module, which keeps every conversion running until it is released
 */
async function holdConversions(
    page: Page
): Promise<{ releaseOne: () => Promise<void>; releaseAll: () => Promise<void> }> {
    const held: Route[] = [];
    let holding = true;

    await page.route('**/*.wasm', async route => {
        if (holding) held.push(route);
        else await route.continue();
    });

    return {
        releaseOne: async () => {
            await expect.poll(() => held.length).toBeGreaterThan(0);
            await held.shift()?.continue();
        },
        releaseAll: async () => {
            holding = false;
            await Promise.all(held.splice(0).map(async route => await route.continue()));
        }
    };
}

test('opens the menu of a file and closes it with a click elsewhere', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles(fixture('opaque.png'));
    const menu = page.getByTestId('file-item-menu');

    await expect(menu).toBeHidden();

    await page.getByTestId('file-item-more').click();
    // Wait until it's scaled to its full size
    await expect(menu).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');

    await page.getByTestId('file-item-name').click();
    await expect(menu).toBeHidden();
});

test('offers the actions that fit the state of a file', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles([
        { name: 'opaque.png', mimeType: 'image/png', buffer: await readFile(fixture('opaque.png')) },
        { name: 'odd-size.png', mimeType: 'image/png', buffer: await readFile(fixture('odd-size.png')) },
        { name: 'corrupt.png', mimeType: 'image/png', buffer: Buffer.from('not a png') }
    ]);

    for (const [name, actions] of [
        ['opaque.paa', ['Download', 'Delete']],
        ['odd-size.paa', ['Show Warning', 'Delete']],
        ['corrupt.paa', ['Show Error', 'Delete']]
    ] as const) {
        await expect(fileItem(page, name).getByTestId(/^file-item-action-/)).toContainText(actions);
    }

    await fileItem(page, 'opaque.paa').getByTestId('file-item-more').click();
    const paa = await download(fileItem(page, 'opaque.paa').getByTestId('file-item-action-download'));
    expect(paa.name).toBe('opaque.paa');
});

test('cancels a running conversion without affecting the others', async ({ page }) => {
    const conversions = await holdConversions(page);
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles([fixture('opaque.png'), fixture('alpha.png')]);
    await expect(page.getByTestId('file-item-main-action-loading')).toHaveCount(2);

    await fileItem(page, 'opaque.paa').getByTestId('file-item-more').click();
    await fileItem(page, 'opaque.paa').getByTestId('file-item-action-cancel').click();
    await expect(page.getByTestId('file-item-name')).toHaveText(['alpha.paa']);

    await conversions.releaseAll();
    await expect(page.getByTestId('file-item-main-action-done')).toHaveCount(1);
});

test('queues files beyond eight running conversions and lets one skip the queue', async ({ page }) => {
    const png = await readFile(fixture('opaque.png'));
    const file = (name: string) => ({ name, mimeType: 'image/png', buffer: png });

    const conversions = await holdConversions(page);
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles(Array.from({ length: 8 }, (_, i) => file(`running_${i}.png`)));
    await expect(page.getByTestId('file-item-main-action-loading')).toHaveCount(8);

    await page.getByTestId('file-input').setInputFiles(file('first.png'));
    await expect(page.getByTestId('file-item-main-action-queued')).toHaveCount(1);
    await page.getByTestId('file-input').setInputFiles(file('second.png'));
    await expect(page.getByTestId('file-item-main-action-queued')).toHaveCount(2);

    await fileItem(page, 'second.paa').getByTestId('file-item-more').click();
    await fileItem(page, 'second.paa').getByTestId('file-item-action-prioritize').click();

    // One conversion finishes, so the next file in the queue gets its turn
    await conversions.releaseOne();
    await expect(fileItem(page, 'second.paa').getByTestId('file-item-main-action-loading')).toBeVisible();
    await expect(fileItem(page, 'first.paa').getByTestId('file-item-main-action-queued')).toBeVisible();

    await conversions.releaseAll();
    await expect(page.getByTestId('file-item-main-action-done')).toHaveCount(10);
});

test('still converts new files after running conversions were deleted', async ({ page }) => {
    const png = await readFile(fixture('opaque.png'));

    const conversions = await holdConversions(page);
    await page.goto('/');
    await page
        .getByTestId('file-input')
        .setInputFiles(Array.from({ length: 8 }, (_, i) => ({ name: `${i}.png`, mimeType: 'image/png', buffer: png })));
    await expect(page.getByTestId('file-item-main-action-loading')).toHaveCount(8);

    await page.getByTestId('delete-all').click();
    await page.getByTestId('dialog-action-delete-all').click();
    await expect(page.getByTestId('file-item')).toHaveCount(0);
    await conversions.releaseAll();

    await page.getByTestId('file-input').setInputFiles(fixture('opaque.png'));
    await expect(page.getByTestId('file-item-main-action-done')).toBeVisible();
});
