import { readFile } from 'node:fs/promises';
import { expect, fixture, test } from './helpers';

test('home page', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('logo').locator('canvas')).toBeVisible();
    await page.evaluate(async () => await document.fonts.ready);

    // The logo is animated
    await expect(page).toHaveScreenshot({ mask: [page.getByTestId('logo')] });
});

test('home page on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByTestId('logo').locator('canvas')).toBeVisible();
    await page.evaluate(async () => await document.fonts.ready);

    await expect(page).toHaveScreenshot({ mask: [page.getByTestId('logo')] });
});

test('file list and dialogs', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles([
        { name: 'opaque.png', mimeType: 'image/png', buffer: await readFile(fixture('opaque.png')) },
        { name: 'odd-size.png', mimeType: 'image/png', buffer: await readFile(fixture('odd-size.png')) },
        { name: 'corrupt.png', mimeType: 'image/png', buffer: Buffer.from('not a png') }
    ]);
    await expect(page.getByTestId('file-item-main-action-done')).toBeVisible();
    await expect(page.getByTestId('file-item-main-action-warning')).toBeVisible();
    await expect(page.getByTestId('file-item-main-action-error')).toBeVisible();
    await expect(page).toHaveScreenshot('file-list.png');

    await page.getByTestId('file-item-main-action-warning').click();
    await expect(page.getByTestId('dialog')).toHaveClass(/grad-paa-dialog--shown/);
    await expect(page).toHaveScreenshot('warning-dialog.png');
    await page.getByTestId('dialog-close').click();
    await expect(page.getByTestId('dialog')).toHaveCount(0);

    await page.getByTestId('file-input').setInputFiles(fixture('opaque.png'));
    await expect(page.getByTestId('dialog')).toHaveClass(/grad-paa-dialog--shown/);
    await expect(page).toHaveScreenshot('duplicate-dialog.png');
});
