import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { download, expect, fixture, test } from './helpers';

const CORRUPT_PNG = { name: 'corrupt.png', mimeType: 'image/png', buffer: Buffer.from('not a png') };

for (const { title, file, warning, details } of [
    {
        title: 'an image whose dimensions are not powers of two',
        file: fixture('odd-size.png'),
        warning: 'Dimensions have to be powers of two',
        details: ['The dimensions (width and height) of PAA images have to be powers of two']
    },
    {
        title: 'a file in an unknown format',
        file: { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') },
        warning: 'Non supported format',
        details: ['We support the following file formats', 'PAA', 'PNG', 'JPEG', 'SVG']
    },
    {
        title: 'a PAA of an unsupported type',
        // 0xFF02 is DXT2
        file: { name: 'dxt2.paa', mimeType: '', buffer: Buffer.from([0x02, 0xff, 0x00, 0x00]) },
        warning: 'Unsupported PAA type',
        details: ['we only support the most common types DXT1 and DXT5']
    },
    {
        title: 'a file that only claims to be a PAA',
        file: { name: 'fake.paa', mimeType: '', buffer: Buffer.from('not a paa') },
        warning: 'Invalid PAA file',
        details: ['Seems like your file is not a valid PAA file']
    },
    {
        title: 'a malformed SVG',
        file: { name: 'malformed.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg') },
        warning: 'Invalid SVG image',
        details: ['Seems like your file is not a valid SVG image']
    },
    {
        title: 'an SVG without dimensions',
        file: {
            name: 'endless.svg',
            mimeType: 'image/svg+xml',
            buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64"/></svg>')
        },
        warning: 'SVGs must have width/height or viewBox',
        details: ['SVGs must have either width and height attributes or a valid viewBox attribute']
    }
]) {
    test(`warns about ${title} instead of converting it`, async ({ page }) => {
        await page.goto('/');
        await page.getByTestId('file-input').setInputFiles(file);

        await expect(page.getByTestId('file-item-message')).toContainText(warning);
        await expect(page.getByTestId('download-all')).toBeHidden();

        await page.getByTestId('file-item-main-action-warning').click();
        await expect(page.getByTestId('dialog')).toContainText(warning);
        for (const text of details) {
            await expect(page.getByTestId('dialog')).toContainText(text);
        }
    });
}

test('lists every supported format once', async ({ page }) => {
    await page.goto('/');
    await page
        .getByTestId('file-input')
        .setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') });

    await page.getByTestId('file-item-main-action-warning').click();
    const formats = await page.getByTestId('supported-format').allTextContents();

    expect(formats).toEqual(expect.arrayContaining(['PAA', 'PNG', 'JPEG', 'SVG', 'BMP', 'GIF', 'ICO']));
    expect(formats).toEqual(Array.from(new Set(formats)));
});

test('shows what went wrong when a file fails to convert', async ({ page }) => {
    // Starts like a valid PAA, but ends within its header
    const truncated = (await readFile(fixture('dxt1.paa'))).subarray(0, 64);

    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles({ name: 'truncated.paa', mimeType: '', buffer: truncated });

    await expect(page.getByTestId('file-item-message')).toContainText('An error occurred');
    await expect(page.getByTestId('download-all')).toBeHidden();

    await page.getByTestId('file-item-main-action-error').click();
    await expect(page.getByTestId('dialog')).toContainText('An Error occurred');
    // The decoder crashes on this file
    await expect(page.getByTestId('dialog')).toContainText('RuntimeError');
});

for (const { title, file, action } of [
    {
        title: 'a file that failed to convert',
        file: CORRUPT_PNG,
        action: 'file-item-main-action-error'
    },
    {
        title: 'an invalid PAA',
        file: { name: 'fake.paa', mimeType: '', buffer: Buffer.from('not a paa') },
        action: 'file-item-main-action-warning'
    }
]) {
    test(`leads to the feedback dialog to report ${title}`, async ({ page }) => {
        await page.goto('/');
        await page.getByTestId('file-input').setInputFiles(file);

        await page.getByTestId(action).click();
        await page.getByTestId('report-error').click();

        await expect(page.getByTestId('dialog')).toHaveCount(0);
        await expect(page).toHaveURL(/#feedback$/);
    });
}

test('keeps converting the other files when one fails', async ({ page }) => {
    await page.goto('/');
    await page
        .getByTestId('file-input')
        .setInputFiles([
            CORRUPT_PNG,
            { name: 'opaque.png', mimeType: 'image/png', buffer: await readFile(fixture('opaque.png')) },
            { name: 'odd-size.png', mimeType: 'image/png', buffer: await readFile(fixture('odd-size.png')) }
        ]);

    await expect(page.getByTestId('file-item-main-action-error')).toHaveCount(1);
    await expect(page.getByTestId('file-item-main-action-warning')).toHaveCount(1);
    await expect(page.getByTestId('file-item-main-action-done')).toHaveCount(1);

    // Only the converted file ends up in the zip
    const archive = await download(page.getByTestId('download-all'));
    const zip = await JSZip.loadAsync(archive.data);
    expect(Object.keys(zip.files)).toEqual(['opaque.paa']);
});
