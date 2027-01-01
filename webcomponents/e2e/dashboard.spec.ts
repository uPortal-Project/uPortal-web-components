import type { Page } from '@playwright/test';
import { news, weather, withDashboard } from './support/dashboard';
import { card, layoutOf } from './support/layout';
import { gate, LAYOUT } from './support/portal';
import { axeViolations, expect, test } from './support/test';

const page900 = (html: string) => `<div style="max-width: 900px">${html}</div>`;
const CAROUSEL = page900('<dashboard-carousel></dashboard-carousel>');
const heading = (page: Page, name: string) => page.getByRole('heading', { name });

for (const name of ['dashboard-carousel', 'dashboard-content-grid']) {
  test(`${name} is accessible while it loads, and with its portlets`, async ({ page, portal }) => {
    const down = card('grades', 'Grades', { lifecycleState: 'MAINTENANCE' });
    const answer = gate();
    const folders = { 'My Classes': [weather, down], 'My Campus': [news] };
    withDashboard(portal, folders).on('GET', LAYOUT, async () => {
      await answer.opened;
      return { json: layoutOf(folders) };
    });
    await portal.open({ html: page900(`<${name}></${name}>`), bundle: 'dashboard' });
    await expect(page.getByText('Loading…').first()).toBeVisible();
    expect(await axeViolations(page, name)).toEqual([]);
    answer.open();
    await expect(heading(page, 'Weather portlet')).toBeVisible();
    await expect(page.getByText('Out of Service')).toBeVisible();
    expect(await axeViolations(page, name)).toEqual([]);
  });

  test(`${name} fits a narrow window`, async ({ page, portal }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    withDashboard(portal);
    await portal.open({ html: `<${name}></${name}>`, bundle: 'dashboard' });
    await expect(heading(page, 'Weather portlet')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });
}

test('dashboard-carousel moves with the keyboard, and its buttons follow', async ({
  page,
  portal,
}) => {
  withDashboard(portal);
  await portal.open({ html: CAROUSEL, bundle: 'dashboard' });
  const buttons = page.getByRole('button', { name: /^My / });
  await expect(buttons.first()).toHaveAttribute('aria-current', 'true');
  await page.getByRole('group', { name: 'Slides' }).press('ArrowRight');
  await expect(buttons.last()).toHaveAttribute('aria-current', 'true');
  await expect(heading(page, 'News portlet')).toBeInViewport({ ratio: 0.99 });
  await buttons.first().press('Enter');
  await expect(heading(page, 'Weather portlet')).toBeInViewport({ ratio: 0.99 });
});

test('dashboard-carousel shows the markup of a portlet cleaned, or raw when the page says so', async ({
  page,
  portal,
}) => {
  withDashboard(portal, { 'My Campus': [news] }).on('GET', news['url'] as string, {
    contentType: 'text/html',
    body: `<style>h2 { color: rgb(1, 2, 3) }</style><h2>News</h2><svg class="map"></svg>
      <form action="/uPortal/search"><input name="q" aria-label="Search"></form>`,
  });
  await portal.open({
    html: `<dashboard-carousel></dashboard-carousel>
      <dashboard-carousel raw-markup="true"></dashboard-carousel>`,
    bundle: 'dashboard',
  });
  await expect(heading(page, 'News')).toHaveCount(2);
  // Both have the style of the portlet, and only one its drawing
  await expect(heading(page, 'News').first()).toHaveCSS('color', 'rgb(1, 2, 3)');
  await expect(heading(page, 'News').last()).toHaveCSS('color', 'rgb(1, 2, 3)');
  await expect(page.locator('dashboard-carousel').first().locator('svg.map')).toHaveCount(0);
  await expect(page.locator('dashboard-carousel').last().locator('svg.map')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Search' }).first().fill('map');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/uPortal/search?q=map');
});
