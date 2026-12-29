import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { DIST, expect, test } from './helpers';

test('precaches everything the app needs to work offline', async () => {
    // The service worker has to keep this exact path, otherwise returning visitors are stuck on their cached version
    const serviceWorker = await readFile(path.join(DIST, 'service-worker.js'), 'utf8');
    const precached = Array.from(serviceWorker.matchAll(/"url":"([^"]+)"/g), ([, url]) => url);

    const assets = (await readdir(path.join(DIST, 'assets')))
        .filter(file => /\.(js|css|wasm|woff2)$/.test(file))
        .map(file => `assets/${file}`);

    expect(assets).toEqual(
        expect.arrayContaining([
            expect.stringMatching(/\.wasm$/),
            expect.stringMatching(/fromPAA\.worker.*\.js$/),
            expect.stringMatching(/toPAA\.worker.*\.js$/)
        ])
    );
    expect(precached).toEqual(expect.arrayContaining(['index.html', ...assets]));
});

test('links a web app manifest with existing icons', async () => {
    const html = await readFile(path.join(DIST, 'index.html'), 'utf8');
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest">');

    const manifest = JSON.parse(await readFile(path.join(DIST, 'manifest.webmanifest'), 'utf8'));
    expect(manifest).toMatchObject({
        name: 'PAA Converter - Gruppe Adler',
        short_name: 'GRAD PAA',
        display: 'standalone',
        theme_color: '#000000',
        background_color: '#000000',
        start_url: '.'
    });
    expect(manifest.icons).toHaveLength(4);
    for (const { src } of manifest.icons) {
        expect(existsSync(path.join(DIST, src)), src).toBe(true);
    }
});

test('uses an absolute URL for the image of link previews', async () => {
    const html = await readFile(path.join(DIST, 'index.html'), 'utf8');
    const image = /property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? '';

    expect(image).toMatch(/^https:\/\/paa\.gruppe-adler\.de\/assets\/logo-.+\.png$/);
    expect(existsSync(path.join(DIST, new URL(image).pathname))).toBe(true);
});

test('describes the page for search engines and link previews', async () => {
    const html = await readFile(path.join(DIST, 'index.html'), 'utf8');

    expect(html).toContain('<title>PAA Converter - Gruppe Adler</title>');
    for (const meta of [
        'name="description" content="Online converter for Arma 3\'s PAA format.',
        'name="robots" content="index, follow"',
        'name="twitter:card" content="summary"',
        'property="og:title" content="PAA Converter - Gruppe Adler"',
        'property="og:url" content="https://paa.gruppe-adler.de"',
        'property="og:description" content="Online converter for Arma 3\'s PAA format.'
    ]) {
        expect(html.replace(/\s+/g, ' ')).toContain(meta);
    }
});

test('emits robots.txt and the licenses of the bundled dependencies', () => {
    expect(existsSync(path.join(DIST, 'robots.txt'))).toBe(true);
    expect(existsSync(path.join(DIST, 'licenses.md'))).toBe(true);
});
