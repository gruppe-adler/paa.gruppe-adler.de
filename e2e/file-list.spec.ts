import { expect, fileItem, fixture, test } from './helpers';

test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles([fixture('opaque.png'), fixture('alpha.png')]);
    await expect(page.getByTestId('file-item-main-action-done')).toHaveCount(2);
});

test('shows the file list instead of the home page while there are files', async ({ page }) => {
    await expect(page.getByTestId('file-list')).toBeVisible();
    await expect(page.getByTestId('home')).toBeHidden();
});

test('adds more files to the list', async ({ page }) => {
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByTestId('convert-more').click();
    await (await fileChooserPromise).setFiles(fixture('dxt1.paa'));

    await expect(page.getByTestId('file-item-name')).toHaveText(['opaque.paa', 'alpha.paa', 'dxt1.png']);
});

test('deletes single files and returns to the home page after the last one', async ({ page }) => {
    await fileItem(page, 'opaque.paa').getByTestId('file-item-more').click();
    await fileItem(page, 'opaque.paa').getByTestId('file-item-action-delete').click();
    await expect(page.getByTestId('file-item-name')).toHaveText(['alpha.paa']);

    await fileItem(page, 'alpha.paa').getByTestId('file-item-more').click();
    await fileItem(page, 'alpha.paa').getByTestId('file-item-action-delete').click();
    await expect(page.getByTestId('home')).toBeVisible();
    await expect(page.getByTestId('file-list')).toBeHidden();
});

test('deletes all files only after confirmation', async ({ page }) => {
    await page.getByTestId('delete-all').click();
    await expect(page.getByTestId('dialog')).toContainText('Delete all files?');
    await page.getByTestId('dialog-action-cancel').click();
    await expect(page.getByTestId('dialog')).toHaveCount(0);
    await expect(page.getByTestId('file-item')).toHaveCount(2);

    await page.getByTestId('delete-all').click();
    await page.getByTestId('dialog-action-delete-all').click();
    await expect(page.getByTestId('file-item')).toHaveCount(0);
    await expect(page.getByTestId('home')).toBeVisible();
    // The logo animation is set up again, but not twice
    await expect(page.getByTestId('logo').locator('canvas')).toHaveCount(1);
});
