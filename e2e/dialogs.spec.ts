import { expect, fixture, test } from './helpers';

test('closes an info dialog with its close button or a click next to it', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles(fixture('odd-size.png'));

    await page.getByTestId('file-item-main-action-warning').click();
    await page.getByTestId('dialog-close').click();
    await expect(page.getByTestId('dialog')).toHaveCount(0);

    await page.getByTestId('file-item-main-action-warning').click();
    await page.getByTestId('dialog-backdrop').click({ position: { x: 5, y: 5 } });
    await expect(page.getByTestId('dialog')).toHaveCount(0);
});

test('keeps a dialog that asks for a decision open until it is made', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles(fixture('opaque.png'));

    await page.getByTestId('delete-all').click();
    await expect(page.getByTestId('dialog-close')).toHaveCount(0);
    await page.getByTestId('dialog-backdrop').click({ position: { x: 5, y: 5 } });

    await expect(page.getByTestId('dialog')).toHaveClass(/grad-paa-dialog--shown/);
    await expect(page.getByTestId('file-item')).toHaveCount(1);
});
