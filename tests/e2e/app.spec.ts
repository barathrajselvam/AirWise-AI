import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const SCREENS = ['/', '/day', '/home', '/ask', '/impact', '/community', '/account'];

test.describe('accessibility (WCAG 2.2 AA rules)', () => {
  for (const path of SCREENS) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`${path} in ${scheme} mode has no axe violations`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        await page.goto(`/#${path}`);
        await page.locator('main h1').first().waitFor();
        await page.waitForLoadState('networkidle');
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
      });
    }
  }
});

test('today screen shows AQI with source and freshness', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/\d+|—/);
  await expect(page.getByText(/Confidence:/)).toBeVisible();
  await page.getByRole('button', { name: 'About this data' }).click();
  await expect(page.getByText(/Open-Meteo/)).toBeVisible();
});

test('forecast scrubber is keyboard operable and announces the hour', async ({ page }) => {
  await page.goto('/');
  const slider = page.getByRole('slider');
  await slider.focus();
  const before = await slider.getAttribute('aria-valuetext');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(slider).not.toHaveAttribute('aria-valuetext', before ?? '');
});

test('asking a question shows an answer, specialists and evidence', async ({ page }) => {
  await page.goto('/#/ask');
  await page.getByRole('button', { name: 'Should I open my windows?' }).click();
  await expect(page.getByText(/Safety check/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Indoor air', { exact: true })).toBeVisible();
  await page.getByText('Evidence and limits').click();
  await expect(page.getByText(/AQI \(CPCB\)/)).toBeVisible();
});

test('switching to Hindi translates the interface', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'हिं' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.getByRole('link', { name: 'मेरा दिन' })).toBeVisible();
});

test('plan items can be accepted and undone', async ({ page }) => {
  await page.goto('/#/day');
  const accept = page.getByRole('button', { name: 'I’ll do this' }).first();
  await accept.click();
  await expect(page.getByRole('button', { name: 'Undo' }).first()).toBeVisible();
});

test('a new user can register and set up a household', async ({ page }) => {
  await page.goto('/#/account');
  await page.getByRole('button', { name: 'Create account' }).first().click();
  await page.getByLabel('Your name').fill('E2E Tester');
  await page.getByLabel('Email').fill(`e2e-${Date.now()}@example.test`);
  await page.getByLabel('Password').fill('a long test password');
  await page.locator('form').getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Set up your household' })).toBeVisible();
  await page.getByLabel('Children at home').check();
  await page.getByRole('region', { name: 'Set up your household' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: /Household:/ })).toBeVisible();
});

test('any Indian city can be found and selected by keyboard', async ({ page }) => {
  await page.goto('/');
  const box = page.getByRole('combobox', { name: 'City' });
  await box.click();
  await expect(page.getByRole('option').first()).toBeVisible();
  await box.fill('Jaipur');
  await expect(page.getByRole('option', { name: /Jaipur.*Rajasthan/ })).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press('Enter');
  await expect(box).toHaveValue('Jaipur');
  await expect(page.getByText('Jaipur, Estimated AQI')).toBeVisible({ timeout: 15_000 });
});
