import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

export { expect };

export const DIST = path.join(__dirname, '..', 'dist');

const MIME_TYPES: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.wasm': 'application/wasm',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.webmanifest': 'application/manifest+json',
    '.txt': 'text/plain'
};

export interface DistServer {
    url: string;
    /** Content to serve instead of the built files (by path) */
    overrides: Map<string, string>;
    close: () => Promise<void>;
}

export const test = base.extend<{ server: DistServer }>({
    /**
     * Every test gets its own server (and therefore origin) for the built app.
     * Unlike `vite preview` it responds with 404 for missing files and tests can take it down or deploy new versions.
     */
    server: async ({}, use) => {
        const overrides = new Map<string, string>();

        const httpServer = createServer((req, res) => {
            const { pathname } = new URL(req.url ?? '/', 'http://localhost');
            const file = pathname === '/' ? '/index.html' : pathname;
            const override = overrides.get(file);

            (override !== undefined ? Promise.resolve(override) : readFile(path.join(DIST, file))).then(
                body => {
                    res.writeHead(200, {
                        'Content-Type': MIME_TYPES[path.extname(file)] ?? 'application/octet-stream',
                        'Cache-Control': 'no-cache'
                    });
                    res.end(body);
                },
                () => {
                    res.writeHead(404);
                    res.end();
                }
            );
        });
        await new Promise<void>(resolve => httpServer.listen(0, 'localhost', resolve));

        const server: DistServer = {
            url: `http://localhost:${(httpServer.address() as AddressInfo).port}`,
            overrides,
            close: async () => {
                await new Promise(resolve => {
                    httpServer.close(resolve);
                    httpServer.closeAllConnections();
                });
            }
        };

        await use(server);
        await server.close();
    },
    baseURL: async ({ server }, use) => {
        await use(server.url);
    },
    context: async ({ context }, use) => {
        // Never load the real Google Analytics script
        await context.route('https://www.googletagmanager.com/**', route =>
            route.fulfill({ contentType: 'text/javascript', body: '' })
        );
        await use(context);
    }
});

export const PAA_DXT1 = 0xff01;
export const PAA_DXT5 = 0xff05;

export function fixture(name: string): string {
    return path.join(__dirname, 'fixtures', name);
}

/**
 * Locate the file list item by the name of the converted file
 */
export function fileItem(page: Page, newName: string): Locator {
    return page.getByTestId('file-item').filter({
        has: page.getByTestId('file-item-name').and(page.getByText(newName, { exact: true }))
    });
}

/**
 * Click the given element and return the file that gets downloaded
 */
export async function download(trigger: Locator): Promise<{ name: string; data: Buffer }> {
    const downloadPromise = trigger.page().waitForEvent('download');
    await trigger.click();
    const download = await downloadPromise;

    return { name: download.suggestedFilename(), data: await readFile(await download.path()) };
}

/**
 * Decode both PNGs in the browser and expect them to have the same dimensions and
 * no color channel of any pixel to differ by more than the given tolerance.
 */
export async function expectPngsToMatch(
    page: Page,
    actual: Buffer,
    expected: Buffer,
    tolerance: number
): Promise<void> {
    const result = await page.evaluate(
        async pngs => {
            const [actual, expected] = await Promise.all(
                pngs.map(async base64 => {
                    const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob();
                    const bitmap = await createImageBitmap(blob);
                    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
                    if (ctx === null) throw new Error("Couldn't get context of canvas.");
                    ctx.drawImage(bitmap, 0, 0);

                    return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
                })
            );

            let maxDifference = 0;
            for (let i = 0; i < expected.data.length; i++) {
                maxDifference = Math.max(maxDifference, Math.abs(actual.data[i] - expected.data[i]));
            }

            return {
                actualSize: [actual.width, actual.height],
                expectedSize: [expected.width, expected.height],
                maxDifference
            };
        },
        [actual.toString('base64'), expected.toString('base64')]
    );

    expect(result.actualSize).toEqual(result.expectedSize);
    expect(result.maxDifference).toBeLessThanOrEqual(tolerance);
}
