import { readFile } from 'node:fs/promises';
import type { JSHandle, Page } from '@playwright/test';
import { expect, fixture, test } from './helpers';

/**
 * Create what the browser hands to the page while a PNG file is dragged
 */
async function dragFile(page: Page): Promise<JSHandle<DataTransfer>> {
    const png = await readFile(fixture('opaque.png'));

    return await page.evaluateHandle(base64 => {
        const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File([bytes], 'opaque.png', { type: 'image/png' }));

        return dataTransfer;
    }, png.toString('base64'));
}

/**
 * Drag over the page and return whether that shows the drop overlay.
 * The overlay hides again shortly after the last movement, so this is checked right away within the page.
 */
async function dragOver(page: Page, dataTransfer: JSHandle<DataTransfer>): Promise<boolean> {
    return await page.getByTestId('overlay').evaluate((overlay, dataTransfer) => {
        document.body.dispatchEvent(new DragEvent('dragover', { dataTransfer, bubbles: true }));

        return overlay.classList.contains('grad-paa-overlay--shown');
    }, dataTransfer);
}

test('shows the drop overlay only while files are dragged over the page', async ({ page }) => {
    await page.goto('/');

    expect(await dragOver(page, await dragFile(page))).toBe(true);
    await expect(page.getByTestId('overlay')).not.toHaveClass(/grad-paa-overlay--shown/);
});

test('ignores dragged content that is not a file', async ({ page }) => {
    await page.goto('/');
    const text = await page.evaluateHandle(() => {
        const dataTransfer = new DataTransfer();
        dataTransfer.setData('text/plain', 'opaque.png');

        return dataTransfer;
    });

    expect(await dragOver(page, text)).toBe(false);
});

test('converts dropped files', async ({ page }) => {
    await page.goto('/');
    const dataTransfer = await dragFile(page);

    await dragOver(page, dataTransfer);
    await page.getByTestId('overlay').dispatchEvent('drop', { dataTransfer });

    await expect(page.getByTestId('file-item-name')).toHaveText(['opaque.paa']);
    await expect(page.getByTestId('file-item-main-action-done')).toBeVisible();
});
