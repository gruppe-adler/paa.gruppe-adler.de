import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { download, expect, expectPngsToMatch, fileItem, fixture, PAA_DXT1, PAA_DXT5, test } from './helpers';

/**
 * PAA compression is lossy, so converted images never match their source exactly.
 * This is the allowed difference per color channel (0 - 255).
 */
const TOLERANCE = 4;

test('boots without errors', async ({ page }) => {
    const problems: string[] = [];
    page.on('console', msg => {
        if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', err => problems.push(`uncaught: ${err}`));
    page.on('requestfailed', req => problems.push(`request failed: ${req.url()}`));
    page.on('response', res => {
        if (res.status() >= 400) problems.push(`HTTP ${res.status()}: ${res.url()}`);
    });

    await page.goto('/');

    // The loader is removed once the app is ready
    await expect(page.getByTestId('convert-files')).not.toHaveClass(/grad-paa-btn--loader/);
    expect(problems).toEqual([]);
});

test('converts a PNG picked with the file chooser to PAA', async ({ page }) => {
    await page.goto('/');

    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByTestId('convert-files').click();
    await (await fileChooserPromise).setFiles(fixture('opaque.png'));

    const item = fileItem(page, 'opaque.paa');
    await expect(item).toContainText('from opaque.png');

    const paa = await download(item.getByTestId('file-item-main-action-done'));
    expect(paa.name).toBe('opaque.paa');
    expect(paa.data.readUInt16LE(0)).toBe(PAA_DXT1);
});

for (const { paa, png } of [
    { paa: 'dxt1.paa', png: 'opaque.png' },
    { paa: 'dxt5.paa', png: 'alpha.png' }
]) {
    test(`converts ${paa} to PNG`, async ({ page }) => {
        const pngName = paa.replace('.paa', '.png');

        await page.goto('/');
        await page.getByTestId('file-input').setInputFiles(fixture(paa));

        const result = await download(fileItem(page, pngName).getByTestId('file-item-main-action-done'));

        expect(result.name).toBe(pngName);
        await expectPngsToMatch(page, result.data, await readFile(fixture(png)), TOLERANCE);
    });
}

for (const { file, reference = file, type = PAA_DXT1, mimeType } of [
    { file: 'opaque.png' },
    { file: 'alpha.png', type: PAA_DXT5 },
    // 2048 x 2048 RGBA pixels are 16 MB, which is exactly the initial WebAssembly memory
    { file: 'large.png' },
    { file: 'wide.png' },
    { file: 'small.jpg', reference: 'small.png' },
    { file: 'small.bmp', reference: 'small.png' },
    { file: 'small.gif', reference: 'small.png' },
    { file: 'small.webp', reference: 'small.png' },
    // Depending on the operating system, browsers report one or the other for .ico files
    { file: 'small.ico', reference: 'small.png', mimeType: 'image/x-icon' },
    { file: 'small.ico', reference: 'small.png', mimeType: 'image/vnd.microsoft.icon' },
    { file: 'small.avif', reference: 'small.png' }
]) {
    test(`round-trips ${file}${mimeType ? ` (${mimeType})` : ''} through PAA`, async ({ page }) => {
        const paaName = file.replace(/\.\w+$/, '.paa');
        const source = await readFile(fixture(file));

        await page.goto('/');
        await page
            .getByTestId('file-input')
            .setInputFiles(mimeType === undefined ? fixture(file) : { name: file, mimeType, buffer: source });
        const paa = await download(fileItem(page, paaName).getByTestId('file-item-main-action-done'));
        expect(paa.data.readUInt16LE(0)).toBe(type);

        await page.getByTestId('file-input').setInputFiles({ name: paaName, mimeType: '', buffer: paa.data });
        const result = await download(
            fileItem(page, paaName.replace('.paa', '.png')).getByTestId('file-item-main-action-done')
        );

        await expectPngsToMatch(page, result.data, await readFile(fixture(reference)), TOLERANCE);
    });
}

test('converts many files at once', async ({ page }) => {
    const files: { name: string; mimeType: string; buffer: Buffer }[] = [];
    for (let i = 0; i < 20; i++) {
        const name = ['opaque.png', 'alpha.png', 'dxt1.paa', 'dxt5.paa'][i % 4];
        // Browsers don't know a MIME type for .paa files either
        const mimeType = name.endsWith('.png') ? 'image/png' : '';
        files.push({ name: `${i}_${name}`, mimeType, buffer: await readFile(fixture(name)) });
    }

    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles(files);

    await expect(page.getByTestId('file-item')).toHaveCount(20);
    await expect(page.getByTestId('file-item-main-action-done')).toHaveCount(20);
});

test('downloads all converted files as a zip', async ({ page }) => {
    await page.goto('/');
    await page
        .getByTestId('file-input')
        .setInputFiles([fixture('opaque.png'), fixture('alpha.png'), fixture('dxt1.paa')]);

    const singles: { name: string; data: Buffer }[] = [];
    for (const name of ['opaque.paa', 'alpha.paa', 'dxt1.png']) {
        singles.push(await download(fileItem(page, name).getByTestId('file-item-main-action-done')));
    }

    const archive = await download(page.getByTestId('download-all'));
    expect(archive.name).toBe('gruppe_adler_paa.zip');

    const zip = await JSZip.loadAsync(archive.data);
    expect(Object.keys(zip.files).sort()).toEqual(singles.map(({ name }) => name).sort());
    for (const { name, data } of singles) {
        expect((await zip.file(name)?.async('nodebuffer'))?.equals(data), name).toBe(true);
    }
});
