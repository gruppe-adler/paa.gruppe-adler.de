import { expect, fileItem, fixture, test } from './helpers';

test('loads all fonts', async ({ page }) => {
    await page.goto('/');

    const fonts = await page.evaluate(async () => {
        await document.fonts.ready;

        return Array.from(document.fonts, ({ family, status }) => `${family.replace(/['"]/g, '')}: ${status}`);
    });

    expect(fonts.sort()).toEqual(['Material Icons Round: loaded', 'Oswald: loaded', 'Source Sans Pro: loaded']);
});

test('opens external links in a new tab without giving them access to the page', async ({ page }) => {
    await page.goto('/');

    const links = await page
        .locator('a[target="_blank"]')
        .evaluateAll((anchors: HTMLAnchorElement[]) => anchors.map(({ href, rel }) => ({ href, rel })));

    expect(links.map(({ href }) => href)).toEqual([
        'https://github.com/gruppe-adler/paa-gimp-plugin',
        'https://github.com/gruppe-adler/PaaPhotoshopPlugin',
        'https://github.com/gruppe-adler/paa.gruppe-adler.de#privacy',
        'https://github.com/gruppe-adler/paa.gruppe-adler.de#impressum',
        'https://gruppe-adler.de/',
        'https://discord.gg/MNg82zdau9',
        'https://github.com/gruppe-adler/paa.gruppe-adler.de/issues/new/choose',
        'mailto:derzade@gruppe-adler.de'
    ]);
    for (const { href, rel } of links) {
        expect(rel, href).toBe('noreferrer noopener');
    }
});

test('removes a deleted file at once when reduced motion is preferred', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles([fixture('opaque.png'), fixture('alpha.png')]);
    await expect(page.getByTestId('file-item-main-action-done')).toHaveCount(2);

    await fileItem(page, 'opaque.paa').getByTestId('file-item-more').click();
    await fileItem(page, 'opaque.paa').getByTestId('file-item-action-delete').click();

    // Without waiting for an animation
    expect(await page.getByTestId('file-item').count()).toBe(1);
});

test('reports conversions to analytics', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
        const calls: unknown[] = [];
        Object.assign(window, { gtagCalls: calls, gtag: (...args: unknown[]) => calls.push(args) });
    });

    await page.getByTestId('file-input').setInputFiles([fixture('opaque.png'), fixture('dxt1.paa')]);
    await expect(page.getByTestId('file-item-main-action-done')).toHaveCount(2);

    const calls = await page.evaluate(() => (window as unknown as { gtagCalls: unknown[] }).gtagCalls);
    const event = (action: string) => [
        'event',
        action,
        { event_category: 'conversion', non_interaction: true, event_label: 'image/png' }
    ];
    expect(calls).toHaveLength(2);
    expect(calls).toEqual(expect.arrayContaining([event('toPAA'), event('fromPAA')]));
});

test('sends nothing to analytics outside of the production site', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles(fixture('opaque.png'));
    await expect(page.getByTestId('file-item-main-action-done')).toBeVisible();

    expect(await page.evaluate(() => (window as unknown as { dataLayer: unknown[] }).dataLayer)).toEqual([]);
});
