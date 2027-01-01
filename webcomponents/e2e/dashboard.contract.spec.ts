import type { Page } from '@playwright/test';
import { FOLDERS, grades, news, weather, withDashboard } from './support/dashboard';
import { card, layoutOf } from './support/layout';
import { LAYOUT, TOKEN, USER_INFO } from './support/portal';
import { expect, test } from './support/test';

const LAYOUT_DOC = '/uPortal/api/layoutDoc';
const OPTIONS = `slick-options='{"arrows": false, "infinite": false}'`;

for (const name of ['dashboard-carousel', 'dashboard-content-grid']) {
  const element = (attributes = '') =>
    `<div style="width: 900px"><${name} ${name === 'dashboard-carousel' ? OPTIONS : ''} ${attributes}></${name}></div>`;
  const dashboard = (page: Page) => page.locator(name);
  const heading = (page: Page, text: string) =>
    dashboard(page).getByRole('heading', { name: text });

  test.describe(name, () => {
    test('shows the portlets of the region, read as the current user', async ({ page, portal }) => {
      withDashboard(portal);
      await portal.open({ html: element(), bundle: 'dashboard' });
      await expect(heading(page, 'Weather portlet')).toBeVisible();
      await expect(heading(page, 'Grades portlet')).toBeVisible();
      await expect(dashboard(page).getByText('All about weather.')).toBeVisible();
      for (const path of [LAYOUT, weather['url'] as string]) {
        const [request] = portal.requestsTo(path);
        expect(request!.headers()['authorization']).toBe(`Bearer ${TOKEN}`);
      }
      await dashboard(page).getByRole('link', { name: 'Open weather' }).click();
      await expect(page).toHaveURL('/uPortal/p/weather');
    });

    test('takes its addresses and region from attributes', async ({ page, portal }) => {
      withDashboard(portal).on('GET', '/layout.json', { json: layoutOf(FOLDERS, 'campus') });
      await portal.open({
        html: element('layout-api-url="/layout.json" region-name="campus"'),
        bundle: 'dashboard',
      });
      await expect(heading(page, 'Weather portlet')).toBeVisible();
      expect(portal.requestsTo(LAYOUT)).toHaveLength(0);
    });

    test('sends no ID token in debug mode', async ({ page, portal }) => {
      withDashboard(portal);
      await portal.open({ html: element('debug="true"'), bundle: 'dashboard' });
      await expect(heading(page, 'Weather portlet')).toBeVisible();
      expect(portal.requestsTo(USER_INFO)).toHaveLength(0);
      expect(portal.requestsTo(LAYOUT)[0]!.headers()['authorization']).toBeUndefined();
    });

    test('adds what the layout documents say of a portlet', async ({ page, portal }) => {
      withDashboard(portal)
        .on('GET', LAYOUT_DOC, {
          json: { layout: [{ fname: 'grades', url: '/other/grades.html' }] },
        })
        .on('GET', '/other/grades.html', {
          contentType: 'text/html',
          body: '<h2>Other grades</h2>',
        });
      await portal.open({ html: element('use-layout-doc-data="true"'), bundle: 'dashboard' });
      await expect(heading(page, 'Other grades')).toBeVisible();
      await expect(heading(page, 'Weather portlet')).toBeVisible();
      expect(portal.requestsTo(grades['url'] as string)).toHaveLength(0);
    });

    test('shows its empty slot without portlets', async ({ page, portal }) => {
      withDashboard(portal, {});
      await portal.open({
        html: `<${name}></${name}><${name}><p slot="empty">Nothing yet</p></${name}>`,
        bundle: 'dashboard',
      });
      await expect(dashboard(page).first().getByText('no results found')).toBeVisible();
      await expect(
        dashboard(page).last().getByText('Nothing yet').filter({ visible: true }),
      ).toBeVisible();
    });
  });
}

test.describe('dashboard-carousel', () => {
  const carousel = (page: Page) => page.locator('dashboard-carousel');

  test('has a slide and a button for each folder', async ({ page, portal }) => {
    withDashboard(portal);
    await portal.open({
      html: `<div style="width: 900px"><dashboard-carousel ${OPTIONS}></dashboard-carousel></div>`,
      bundle: 'dashboard',
    });
    const buttons = carousel(page).getByRole('button', { name: /^My / });
    await expect(buttons).toHaveText(['My Classes', 'My Campus']);
    const newsHeading = carousel(page).getByRole('heading', { name: 'News portlet' });
    await expect(newsHeading).not.toBeInViewport();
    await buttons.last().click();
    await expect(newsHeading).toBeInViewport({ ratio: 0.99 });
    await expect(buttons.last()).toHaveClass(/active/);
    await expect(buttons.first()).not.toHaveClass(/active/);
  });

  test('has no buttons for a single folder', async ({ page, portal }) => {
    withDashboard(portal, { 'My Campus': [news] });
    await portal.open({ html: '<dashboard-carousel></dashboard-carousel>', bundle: 'dashboard' });
    await expect(carousel(page).getByRole('heading', { name: 'News portlet' })).toBeVisible();
    await expect(carousel(page).getByRole('button', { name: 'My Campus' })).toHaveCount(0);
  });

  test('says that a portlet is out of service, and does not ask for it', async ({
    page,
    portal,
  }) => {
    const down = card('grades', 'Grades', {
      lifecycleState: 'MAINTENANCE',
      parameters: { customMaintenanceMessage: 'Back at noon' },
    });
    withDashboard(portal, { 'My Classes': [weather, down] });
    await portal.open({
      html: `<dashboard-carousel ${OPTIONS}></dashboard-carousel>`,
      bundle: 'dashboard',
    });
    await expect(carousel(page).getByText('Out of Service')).toBeVisible();
    await expect(carousel(page).locator('[title="Back at noon"]')).toBeVisible();
    await expect(carousel(page).getByRole('heading', { name: 'Weather portlet' })).toBeVisible();
    expect(portal.requestsTo(down['url'] as string)).toHaveLength(0);
  });

  test('takes the colors of its buttons and cards from CSS variables', async ({ page, portal }) => {
    withDashboard(portal);
    await portal.open({
      html: `<dashboard-carousel ${OPTIONS}></dashboard-carousel>`,
      bundle: 'dashboard',
      css: `:root {
        --dash-carousel-btn-bg-color: rgb(1, 2, 3);
        --dash-carousel-btn-fg-color: rgb(250, 251, 252);
        --dash-carousel-btn-bg-active-color: rgb(4, 5, 6);
        --dash-carousel-btn-fg-active-color: rgb(240, 241, 242);
      }`,
    });
    const buttons = carousel(page).getByRole('button', { name: /^My / });
    await expect(buttons.first()).toHaveCSS('background-color', 'rgb(4, 5, 6)');
    await expect(buttons.first()).toHaveCSS('color', 'rgb(240, 241, 242)');
    await expect(buttons.last()).toHaveCSS('background-color', 'rgb(1, 2, 3)');
    await expect(buttons.last()).toHaveCSS('color', 'rgb(250, 251, 252)');
  });
});

test('dashboard-content-grid takes the look of its cards from CSS variables', async ({
  page,
  portal,
}) => {
  withDashboard(portal);
  await portal.open({
    html: '<div style="width: 900px"><dashboard-content-grid></dashboard-content-grid></div>',
    bundle: 'dashboard',
    css: ':root { --dcg-card-bg-color: rgb(1, 2, 3); --dcg-card-body-padding: 7px; }',
  });
  const first = page.locator('dashboard-content-grid .card').first();
  await expect(first).toHaveCSS('background-color', 'rgb(1, 2, 3)');
  await expect(page.locator('dashboard-content-grid .card-body').first()).toHaveCSS(
    'padding',
    '7px',
  );
});
