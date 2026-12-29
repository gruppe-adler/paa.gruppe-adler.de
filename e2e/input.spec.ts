import { readFile } from 'node:fs/promises';
import { download, expect, fileItem, fixture, test } from './helpers';

for (const { title, attributes } of [
    { title: 'width and height', attributes: 'width="64" height="32"' },
    { title: 'only a viewBox', attributes: 'viewBox="0 0 64 32"' }
]) {
    test(`converts an SVG with ${title}`, async ({ page }) => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}><rect width="64" height="32" fill="#c8102e"/></svg>`;

        await page.goto('/');
        await page
            .getByTestId('file-input')
            .setInputFiles({ name: 'image.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
        const paa = await download(fileItem(page, 'image.paa').getByTestId('file-item-main-action-done'));

        await page.getByTestId('file-input').setInputFiles({ name: 'image.paa', mimeType: '', buffer: paa.data });
        const png = await download(fileItem(page, 'image.png').getByTestId('file-item-main-action-done'));

        // Width and height are the first two fields of a PNG's header
        expect([png.data.readUInt32BE(16), png.data.readUInt32BE(20)]).toEqual([64, 32]);
    });
}

test('offers multiple files of all supported formats in the file chooser', async ({ page }) => {
    await page.goto('/');

    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByTestId('convert-files').click();
    expect((await fileChooserPromise).isMultiple()).toBe(true);

    // Which other formats follow depends on the browser
    await expect(page.getByTestId('file-input')).toHaveAttribute(
        'accept',
        /^image\/vnd\.paa,image\/png,image\/jpeg,image\/svg\+xml,image\/bmp,image\/gif,image\/x-icon,image\/vnd\.microsoft\.icon,.*\.paa$/
    );
});

test('keeps the file name and only swaps the extension', async ({ page }) => {
    const png = await readFile(fixture('opaque.png'));
    const paa = await readFile(fixture('dxt1.paa'));

    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles([
        { name: 'my.texture_co.png', mimeType: 'image/png', buffer: png },
        { name: 'UPPER.PNG', mimeType: 'image/png', buffer: png },
        { name: 'UPPER.PAA', mimeType: '', buffer: paa }
    ]);

    await expect(page.getByTestId('file-item-name')).toHaveText(['my.texture_co.paa', 'UPPER.paa', 'UPPER.png']);
    await expect(page.getByTestId('file-item-main-action-done')).toHaveCount(3);
});
