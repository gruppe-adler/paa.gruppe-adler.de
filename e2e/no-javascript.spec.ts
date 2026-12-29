import { expect, test } from './helpers';

test.use({ javaScriptEnabled: false });

test('asks to enable JavaScript instead of offering to convert files', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByTestId('noscript-warning')).toContainText('needs JavaScript to properly run');
    await expect(page.getByTestId('convert-files')).toBeHidden();
});
