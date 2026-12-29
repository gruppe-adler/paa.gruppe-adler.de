import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { download, expect, fixture, PAA_DXT1, PAA_DXT5, test } from './helpers';

/**
 * Add the opaque image as image.png and then the transparent one under the same name.
 * Which of them is in the list afterwards can be told by the type of the resulting PAA.
 */
async function addSameNameTwice(page: Page): Promise<void> {
    await page.goto('/');
    for (const content of ['opaque.png', 'alpha.png']) {
        await page
            .getByTestId('file-input')
            .setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: await readFile(fixture(content)) });
    }

    await expect(page.getByTestId('dialog')).toContainText('"image.paa" already exists');
}

test('renames a file whose name is already taken', async ({ page }) => {
    await addSameNameTwice(page);

    // There is nothing else to apply the choice to
    await expect(page.getByTestId('apply-to-all')).toHaveCount(0);
    await page.getByTestId('dialog-action-rename').click();
    await expect(page.getByTestId('dialog')).toHaveCount(0);
    await expect(page.getByTestId('file-item-name')).toHaveText(['image.paa', 'image_2.paa']);

    await page.getByTestId('file-input').setInputFiles({
        name: 'image.png',
        mimeType: 'image/png',
        buffer: await readFile(fixture('opaque.png'))
    });
    await page.getByTestId('dialog-action-rename').click();
    await expect(page.getByTestId('file-item-name')).toHaveText(['image.paa', 'image_2.paa', 'image_3.paa']);
    await expect(page.getByTestId('file-item-main-action-done')).toHaveCount(3);
});

test('replaces the existing file with the new one', async ({ page }) => {
    await addSameNameTwice(page);

    await page.getByTestId('dialog-action-replace').click();

    await expect(page.getByTestId('file-item')).toHaveCount(1);
    const paa = await download(page.getByTestId('file-item-main-action-done'));
    expect(paa.data.readUInt16LE(0)).toBe(PAA_DXT5);
});

test('replaces the existing file when Enter is pressed', async ({ page }) => {
    await addSameNameTwice(page);

    await page.keyboard.press('Enter');

    await expect(page.getByTestId('file-item')).toHaveCount(1);
    const paa = await download(page.getByTestId('file-item-main-action-done'));
    expect(paa.data.readUInt16LE(0)).toBe(PAA_DXT5);
});

test('skips the new file', async ({ page }) => {
    await addSameNameTwice(page);

    await page.getByTestId('dialog-action-skip').click();

    await expect(page.getByTestId('dialog')).toHaveCount(0);
    await expect(page.getByTestId('file-item')).toHaveCount(1);
    const paa = await download(page.getByTestId('file-item-main-action-done'));
    expect(paa.data.readUInt16LE(0)).toBe(PAA_DXT1);
});

test('asks when files in different formats result in the same name', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles(fixture('small.png'));
    await page.getByTestId('file-input').setInputFiles(fixture('small.jpg'));

    await expect(page.getByTestId('dialog')).toContainText('"small.paa" already exists');
    await page.getByTestId('dialog-action-rename').click();

    await expect(page.getByTestId('file-item-name')).toHaveText(['small.paa', 'small_2.paa']);
    // Only the converted file is renamed
    await expect(page.getByTestId('file-item').last()).toContainText('from small.jpg');
    await expect(page.getByTestId('file-item-main-action-done')).toHaveCount(2);
});

test('asks when files that are added together result in the same name', async ({ page }) => {
    await page.goto('/');
    await page
        .getByTestId('file-input')
        .setInputFiles([fixture('small.png'), fixture('small.jpg'), fixture('small.gif')]);

    await expect(page.getByTestId('dialog')).toContainText('"small.paa" already exists');
    await page.getByTestId('apply-to-all').check();
    await page.getByTestId('dialog-action-rename').click();

    await expect(page.getByTestId('file-item-name')).toHaveText(['small.paa', 'small_2.paa', 'small_3.paa']);
    await expect(page.getByTestId('dialog')).toHaveCount(0);
});

test('applies the choice to all duplicates on request', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles([fixture('opaque.png'), fixture('alpha.png')]);
    await page.getByTestId('file-input').setInputFiles([fixture('opaque.png'), fixture('alpha.png')]);

    await page.getByTestId('apply-to-all').check();
    await page.getByTestId('dialog-action-rename').click();

    await expect(page.getByTestId('file-item-name')).toHaveText([
        'opaque.paa',
        'alpha.paa',
        'opaque_2.paa',
        'alpha_2.paa'
    ]);
    await expect(page.getByTestId('dialog')).toHaveCount(0);
});
