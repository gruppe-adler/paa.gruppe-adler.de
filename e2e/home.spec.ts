import { expect, test } from './helpers';

test('replaces the logo with its animation', async ({ page }) => {
    await page.goto('/');
    const logo = page.getByTestId('logo');

    await expect(logo.locator('img')).toHaveCount(0);
    await expect(logo.locator('canvas')).toHaveCount(1);
    await expect
        .poll(
            async () =>
                await logo.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
                    const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;

                    return pixels?.some(value => value !== 0);
                })
        )
        .toBe(true);
});

test('opens and closes the feedback dialog', async ({ page }) => {
    await page.goto('/');
    const feedback = page.getByTestId('feedback');

    // The dialog is always part of the page and only reacts to the pointer while it is open
    await expect(feedback).toHaveCSS('pointer-events', 'none');

    await page.getByTestId('feedback-link').click();
    await expect(page).toHaveURL(/#feedback$/);
    await expect(feedback).toHaveCSS('pointer-events', 'auto');

    await page.getByTestId('feedback-close').click();
    await expect(page).not.toHaveURL(/#feedback$/);
    await expect(feedback).toHaveCSS('pointer-events', 'none');
});

test('offers to install the app when the browser allows it', async ({ page }) => {
    await page.goto('/');
    const install = page.getByTestId('install');

    await expect(install).toHaveCSS('opacity', '0');

    // Browsers only fire this event for real once they consider the app installable
    await page.evaluate(() => {
        const event = Object.assign(new Event('beforeinstallprompt'), {
            prompt: async () => {
                Object.assign(window, { installPrompted: true });
            },
            userChoice: Promise.resolve({ outcome: 'accepted' })
        });
        window.dispatchEvent(event);
    });
    await expect(install).toHaveCSS('opacity', '1');

    await install.click();
    expect(await page.evaluate(() => 'installPrompted' in window)).toBe(true);
    await expect(install).toHaveCSS('opacity', '0');
});
