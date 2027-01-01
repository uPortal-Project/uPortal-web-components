import type { Page } from '@playwright/test';
import {
  cache,
  DASHBOARD,
  ofPortlet,
  permissions,
  statistics,
  titles,
  withPortlets,
} from './support/esco';
import { FAVORITES, gate, REGISTRY, USER_INFO } from './support/portal';
import { portlet, registry } from './support/registry';
import { axeViolations, expect, test } from './support/test';

const grid = (page: Page) => page.locator('esco-content-grid');
const star = (page: Page, fname: string) => grid(page).locator(`${ofPortlet(fname)} button`);
const MENU = `<esco-content-menu default-org-logo="/logos/default.png" hide-action-mode="never"
    organization-api-url="/organizations" user-info-portlet-url="/uPortal/p/profile"
    switch-org-portlet-url="/uPortal/p/switch"></esco-content-menu>`;

test('esco-content-grid is accessible', async ({ page, portal }) => {
  withPortlets(portal, permissions);
  await portal.open({ html: DASHBOARD, bundle: 'esco' });
  await expect(star(page, 'permissionsadmin')).toHaveAccessibleName('Remove from favorites');
  expect(await axeViolations(page, 'esco-content-grid')).toEqual([]);
});

test('esco-content-grid says that it is loading, and that there is nothing', async ({
  page,
  portal,
}) => {
  const answer = gate();
  withPortlets(portal).on('GET', REGISTRY, async () => {
    await answer.opened;
    return { json: { registry: {} } };
  });
  await portal.open({ html: DASHBOARD, bundle: 'esco' });
  await expect(grid(page).getByText('Loading…')).toBeVisible();
  expect(await axeViolations(page, 'esco-content-grid')).toEqual([]);
  answer.open();
  await expect(grid(page).getByText('There are no services here.')).toBeVisible();
  expect(await axeViolations(page, 'esco-content-grid')).toEqual([]);
});

for (const [name, path, status, text] of [
  ['a failure', REGISTRY, 500, 'This content could not be loaded.'],
  ['signing in again', USER_INFO, 401, 'Sign in to see this content.'],
] as const) {
  test(`esco-content-grid can try again after ${name}`, async ({ page, portal }) => {
    withPortlets(portal).on('GET', path, { status });
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    await expect(grid(page).getByRole('alert')).toContainText(text);
    expect(await axeViolations(page, 'esco-content-grid')).toEqual([]);
    withPortlets(portal);
    await grid(page).getByRole('button', { name: 'Try again' }).click();
    await expect(titles(page)).toHaveCount(4);
  });
}

test('esco-content-grid says when a favorite is not saved', async ({ page, portal }) => {
  withPortlets(portal).on('POST', FAVORITES, { status: 403 });
  await portal.open({ html: DASHBOARD, bundle: 'esco' });
  await star(page, 'cache-manager').click();
  await expect(grid(page).getByRole('alert')).toHaveText('Not saved. Try again.');
  expect(await axeViolations(page, 'esco-content-grid')).toEqual([]);
  portal.on('POST', FAVORITES, { json: {} });
  await star(page, 'cache-manager').click();
  await expect(star(page, 'cache-manager')).toHaveAccessibleName('Remove from favorites');
  await expect(grid(page).getByRole('alert')).toHaveCount(0);
});

test('esco-content-grid saves a favorite once, however often it is clicked', async ({
  page,
  portal,
}) => {
  const answer = gate();
  withPortlets(portal).on('POST', FAVORITES, async () => {
    await answer.opened;
    return { json: {} };
  });
  await portal.open({ html: DASHBOARD, bundle: 'esco' });
  await star(page, 'cache-manager').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  answer.open();
  await expect(star(page, 'cache-manager')).toHaveAccessibleName('Remove from favorites');
  await expect(star(page, 'cache-manager')).toBeFocused();
  expect(portal.requestsTo(FAVORITES)).toHaveLength(1);
});

test('esco-content-grid opens its search from a button when it is narrow', async ({
  page,
  portal,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  withPortlets(portal);
  await portal.open({ html: DASHBOARD, bundle: 'esco' });
  const input = grid(page).getByPlaceholder('Find a service...');
  await expect(input).toBeHidden();
  const toggle = grid(page).getByRole('button', { name: 'Find a service...' });
  await toggle.click();
  await expect(input).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(grid(page).getByRole('combobox')).toBeVisible();
  expect(await axeViolations(page, 'esco-content-grid')).toEqual([]);
  await input.fill('nothing');
  await expect(grid(page).getByText('No service matches.')).toBeVisible();
  await input.fill('cache');
  await expect(titles(page)).toHaveText(['Cache Manager']);
  await toggle.click();
  await expect(input).toBeHidden();
});

test('esco-content-grid shortens a long description and keeps it whole for a screen reader', async ({
  page,
  portal,
}) => {
  const description = 'It does many things, one after the other. '.repeat(12).trim();
  withPortlets(portal).on('GET', REGISTRY, {
    json: registry({ Tools: [portlet('long', 'Long', {}, { description })] }),
  });
  await portal.open({
    html: '<esco-content-grid portlet-card-size="large"></esco-content-grid>',
    bundle: 'esco',
  });
  const shown = grid(page).locator('esco-ellipsis .shown');
  await expect(shown).toHaveText(description);
  await expect
    .poll(() => shown.evaluate((element) => element.scrollHeight - element.clientHeight))
    .toBeGreaterThan(20);
  const card = await grid(page).locator('.portlet-card').boundingBox();
  const text = await shown.boundingBox();
  expect(text!.y + text!.height).toBeLessThanOrEqual(card!.y + card!.height);
});

test('esco-content-grid takes other texts from its messages attribute', async ({
  page,
  portal,
}) => {
  withPortlets(portal);
  const messages = JSON.stringify([
    { locales: ['en', 'en-US'], messages: { message: { favorites: { add: 'Star it' } } } },
  ]);
  await portal.open({
    html: `<esco-content-grid messages='${messages}'></esco-content-grid>`,
    bundle: 'esco',
  });
  await expect(star(page, 'cache-manager')).toHaveAccessibleName('Star it');
  await expect(grid(page).getByText('All services')).toBeVisible();
});

test('esco-portlet-card shows the portlet the page gives it', async ({ page, portal }) => {
  await portal.open({
    html: '<div id="place"></div>',
    bundle: 'esco',
  });
  await page.evaluate(
    async (portletDesc) => {
      await customElements.whenDefined('esco-portlet-card');
      const card = document.createElement('esco-portlet-card');
      Object.assign(card, { portletDesc, size: 'large' });
      document.querySelector('#place')!.append(card);
    },
    portlet('map', 'Campus Map', { iconUrl: '/icons/map.png' }),
  );
  const element = page.locator('esco-portlet-card');
  await expect(element.locator('.portlet-card-title')).toHaveText('Campus Map');
  await expect(element.locator('.portlet-card-description')).toHaveText('Campus Map description');
  await expect(element.locator('img')).toHaveAttribute('src', '/icons/map.png');
  await expect(element.getByRole('button')).toHaveAccessibleName('Add to favorites');
});

test('esco-content-menu is accessible', async ({ page, portal }) => {
  withPortlets(portal, statistics, cache);
  await portal.open({ html: MENU, bundle: 'esco' });
  const menu = page.locator('esco-content-menu');
  await expect(menu.getByText('South School')).toBeVisible();
  await expect(menu.locator('.spinner')).toHaveCount(0);
  await expect(menu.locator('.content-favorites .portlet-card')).toHaveCount(2);
  expect(await axeViolations(page, 'esco-content-menu')).toEqual([]);
});

test('esco-content-menu can try again after a failure', async ({ page, portal }) => {
  withPortlets(portal).on('GET', USER_INFO, { status: 401 });
  await portal.open({ html: MENU, bundle: 'esco' });
  const menu = page.locator('esco-content-menu');
  await expect(menu.getByRole('alert')).toContainText('Sign in to see this content.');
  expect(await axeViolations(page, 'esco-content-menu')).toEqual([]);
  withPortlets(portal, cache);
  await menu.getByRole('button', { name: 'Try again' }).click();
  await expect(menu.getByText('Sam Student')).toBeVisible();
  await expect(menu.locator('.content-favorites .portlet-card')).toHaveCount(1);
  await expect(menu.locator('.flex-grid .portlet-card')).toHaveCount(4);
});

test('esco-content-menu keeps the user when the organizations fail', async ({ page, portal }) => {
  withPortlets(portal).on('GET', '/organizations', { status: 500 });
  await portal.open({ html: MENU, bundle: 'esco' });
  await expect(page.locator('esco-content-menu').getByText('Sam Student')).toBeVisible();
});

test('esco-hamburger-menu is a dialog', async ({ page, portal }) => {
  withPortlets(portal, cache);
  await portal.open({
    html: `<header style="background: #333; width: 60px">${MENU.replaceAll('content-menu', 'hamburger-menu')}</header>
        <main><a href="/news">News</a></main>`,
    bundle: 'esco',
  });
  const hamburger = page.locator('esco-hamburger-menu');
  const toggle = hamburger.locator('.content-menu-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(await axeViolations(page, 'esco-hamburger-menu')).toEqual([]);
  await toggle.focus();
  await page.keyboard.press('Enter');
  const dialog = hamburger.getByRole('dialog', { name: 'Menu' });
  await expect(dialog).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(hamburger.getByRole('button', { name: 'Close menu' })).toBeFocused();
  await expect(dialog.locator('.flex-grid .portlet-card')).toHaveCount(4);
  await expect(dialog.locator('.spinner')).toHaveCount(0);
  await expect(dialog).toHaveCSS('opacity', '1');
  expect(await axeViolations(page, 'esco-hamburger-menu')).toEqual([]);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('esco-hamburger-menu opens the page’s own content', async ({ page, portal }) => {
  await portal.open({
    html: `<esco-hamburger-menu><span slot="menu-icon">Open</span>
        <p slot="menu-content">Our own menu</p></esco-hamburger-menu>`,
    bundle: 'esco',
  });
  const hamburger = page.locator('esco-hamburger-menu');
  await expect(page.getByText('Our own menu')).toBeHidden();
  await hamburger.locator('.content-menu-toggle').click();
  await expect(page.getByText('Our own menu')).toBeVisible();
  await hamburger.getByRole('button', { name: 'Close menu' }).click();
  await expect(page.getByText('Our own menu')).toBeHidden();
  expect(portal.requestsTo(REGISTRY)).toHaveLength(0);
});

test('esco-hamburger-menu can be closed while it loads', async ({ page, portal }) => {
  const answer = gate();
  withPortlets(portal).on('GET', REGISTRY, async () => {
    await answer.opened;
    return { json: registry({}) };
  });
  await portal.open({
    html: '<div style="background: #333; width: 60px"><esco-hamburger-menu></esco-hamburger-menu></div>',
    bundle: 'esco',
  });
  const hamburger = page.locator('esco-hamburger-menu');
  await hamburger.locator('.content-menu-toggle').click();
  await expect(hamburger.locator('.spinner')).toBeVisible();
  await expect(hamburger.getByText('There are no services here.')).toBeHidden();
  await expect(hamburger.getByText('No favorite defined')).toBeHidden();
  await hamburger.getByRole('button', { name: 'Close menu' }).click();
  await expect(hamburger.getByRole('dialog')).toBeHidden();
  answer.open();
});

test('esco-content-grid takes its title from an attribute', async ({ page, portal }) => {
  // As the portal's Web Component portlets place it, which have no content for the slots
  withPortlets(portal);
  await portal.open({
    html: `<esco-content-grid portlet-api-url="${REGISTRY}?category=Administration"
        heading="Administrator Dashboard"></esco-content-grid>`,
    bundle: 'esco',
  });
  await expect(
    grid(page).getByRole('heading', { name: 'Administrator Dashboard', level: 1 }),
  ).toBeVisible();
  await expect(grid(page).getByRole('region', { name: 'Administrator Dashboard' })).toBeVisible();
  await expect(titles(page)).toHaveCount(4);
  expect(await axeViolations(page, 'esco-content-grid')).toEqual([]);
});
