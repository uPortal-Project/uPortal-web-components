import type { Page } from '@playwright/test';
import {
  cache,
  calendar,
  DASHBOARD,
  layoutWith,
  ofPortlet,
  permissions,
  statistics,
  titles,
  withPortlets,
} from './support/esco';
import { FAVORITES, gate, LAYOUT, REGISTRY, USER_INFO } from './support/portal';
import { registry } from './support/registry';
import { expect, test } from './support/test';

const grid = (page: Page) => page.locator('esco-content-grid');
const card = (page: Page, title: string) => grid(page).getByRole('link', { name: title });
const search = (page: Page) => grid(page).getByPlaceholder('Find a service...');
const star = (page: Page, fname: string) => grid(page).locator(`${ofPortlet(fname)} button`);

/** The window events the elements of a page coordinate with, recorded as [type, detail]. */
const recordEvents = (page: Page, ...types: string[]) =>
  page.addInitScript((names) => {
    const events: [string, unknown][] = [];
    Object.assign(globalThis, { recorded: events });
    for (const name of names) {
      globalThis.addEventListener(name, (event) => {
        events.push([name, (event as CustomEvent).detail]);
      });
    }
  }, types);
const recorded = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { recorded: [string, unknown][] }).recorded);

test.describe('esco-content-grid', () => {
  test('shows a card for each portlet, ordered by escoMenuOrder and title', async ({
    page,
    portal,
  }) => {
    withPortlets(portal);
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    await expect(titles(page)).toHaveText([
      'Calendar',
      'Cache Manager',
      'Permissions',
      'Statistics',
    ]);
    await expect(grid(page).getByText('Administrator Dashboard').last()).toBeVisible();
    await expect(card(page, 'Cache Manager')).toHaveAttribute('href', '/uPortal/p/cache-manager');
    await expect(card(page, 'Cache Manager')).toHaveAttribute('target', '_self');
    await expect(card(page, 'Statistics')).toHaveAttribute(
      'href',
      'https://statistics.example.edu/',
    );
    await expect(card(page, 'Statistics')).toHaveAttribute('target', '_blank');
    await expect(card(page, 'Statistics')).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(grid(page).locator('img[src="/icons/cache.png"]')).toBeVisible();
  });

  test('opens a portlet from anywhere on its card', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    // A person clicks a place, whichever element is there
    const icon = await grid(page).locator('img[src="/icons/permissions.png"]').boundingBox();
    await page.mouse.click(icon!.x + icon!.width / 2, icon!.y + icon!.height / 2);
    await expect(page).toHaveURL('/uPortal/p/permissionsadmin');
  });

  test('asks the registry and the layout as the current user', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    await expect(titles(page)).toHaveCount(4);
    await expect.poll(() => portal.requestsTo(LAYOUT).length).toBe(1);
    const [request] = portal.requestsTo(REGISTRY);
    expect(new URL(request!.url()).search).toBe('?category=Administration');
    for (const sent of [request!, portal.requestsTo(LAYOUT)[0]!]) {
      expect(sent.headers()['authorization']).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    }
  });

  test('takes its addresses from attributes', async ({ page, portal }) => {
    portal
      .on('GET', '/portal/userinfo', { body: 'a.e30.b' })
      .on('GET', '/portal/registry', { json: registry({ Tools: [calendar] }) })
      .on('GET', '/portal/layout', { json: layoutWith() })
      .on('POST', '/portal/favorites', { json: {} });
    await portal.open({
      html: `<esco-content-grid context-api-url="/portal" user-info-api-url="/portal/userinfo"
                portlet-api-url="/portal/registry" layout-api-url="/portal/layout"
                favorite-api-url="/portal/favorites"></esco-content-grid>`,
      bundle: 'esco',
    });
    await expect(card(page, 'Calendar')).toHaveAttribute('href', '/portal/p/calendar');
    await star(page, 'calendar').click();
    await expect.poll(() => portal.requestsTo('/portal/favorites').length).toBe(1);
    expect(portal.requestsTo('/portal/favorites')[0]!.headers()['authorization']).toBe(
      'Bearer a.e30.b',
    );
  });

  test('finds portlets by text', async ({ page, portal, isMobile }) => {
    test.skip(isMobile, 'the search is behind a button on a narrow grid');
    withPortlets(portal);
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    await expect(titles(page)).toHaveCount(4);
    await search(page).fill('cach');
    await expect(titles(page)).toHaveText(['Cache Manager']);
    await search(page).fill('statistics description');
    await expect(titles(page)).toHaveText(['Statistics']);
    await search(page).fill('nothing like this');
    await expect(titles(page)).toHaveCount(0);
    await search(page).fill('');
    await expect(titles(page)).toHaveCount(4);
  });

  test('filters by category', async ({ page, portal, isMobile }) => {
    test.skip(isMobile, 'the filter is behind a button on a narrow grid');
    withPortlets(portal);
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    const categories = grid(page).getByRole('combobox');
    await expect(categories.getByRole('option')).toHaveText([
      'All categories',
      'Administration',
      'Tools',
    ]);
    await categories.selectOption('Tools');
    await expect(titles(page)).toHaveText(['Calendar', 'Cache Manager']);
    await categories.selectOption('All categories');
    await expect(titles(page)).toHaveCount(4);
  });

  test('can show the categories under the grid', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({
      html: '<esco-content-grid hide-title show-footer-categories="true"></esco-content-grid>',
      bundle: 'esco',
    });
    await expect(titles(page)).toHaveCount(4);
    await expect(search(page)).toHaveCount(0);
    await expect(grid(page).getByText('All services')).toHaveCount(0);
    await grid(page).getByRole('combobox').selectOption('Administration');
    await expect(titles(page)).toHaveText(['Cache Manager', 'Permissions', 'Statistics']);
  });

  test('adds and removes favorites', async ({ page, portal }) => {
    withPortlets(portal, permissions);
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    await expect(star(page, 'permissionsadmin')).toHaveAccessibleName('Remove from favorites');
    await expect(star(page, 'cache-manager')).toHaveAccessibleName('Add to favorites');

    await star(page, 'cache-manager').click();
    await expect(star(page, 'cache-manager')).toHaveAccessibleName('Remove from favorites');
    await star(page, 'permissionsadmin').click();
    await expect(star(page, 'permissionsadmin')).toHaveAccessibleName('Add to favorites');
    await expect(page).toHaveURL(/render\.uP$/);

    const sent = portal.requestsTo(FAVORITES);
    expect(sent.map((request) => new URL(request.url()).search)).toEqual([
      `?action=addFavorite&channelId=${String(cache['id'])}`,
      `?action=removeFavorite&channelId=${String(permissions['id'])}`,
    ]);
    expect(sent.every((request) => request.method() === 'POST')).toBe(true);
    expect(sent[0]!.headers()['authorization']).toMatch(/^Bearer /);
  });

  test('leaves a favorite as it is when the portal refuses', async ({ page, portal }) => {
    withPortlets(portal).on('POST', FAVORITES, { status: 500 });
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    await star(page, 'cache-manager').click();
    await expect.poll(() => portal.requestsTo(FAVORITES).length).toBe(1);
    await expect(star(page, 'cache-manager')).toHaveAccessibleName('Add to favorites');
  });

  test('is operated with the keyboard', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    await star(page, 'cache-manager').focus();
    await page.keyboard.press('Enter');
    await expect(star(page, 'cache-manager')).toHaveAccessibleName('Remove from favorites');
    await expect(page).toHaveURL(/render\.uP$/);
    await card(page, 'Permissions').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/uPortal/p/permissionsadmin');
  });

  test('can hide the favorite buttons', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({
      html: '<esco-content-grid hide-action="true"></esco-content-grid>',
      bundle: 'esco',
    });
    await expect(titles(page)).toHaveCount(4);
    await expect(star(page, 'cache-manager')).toHaveCount(0);
  });

  test('shows the title or description on hover', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({
      html: '<esco-content-grid card-hover-src="description"></esco-content-grid>',
      bundle: 'esco',
    });
    await expect(grid(page).locator(`.portlet-card${ofPortlet('cache-manager')}`)).toHaveAttribute(
      'title',
      'Cache Manager description',
    );
  });

  test('fills its slots', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({
      html: `<esco-content-grid>
                <h2 slot="header-left">Tools</h2>
                <p slot="header-right">Ask the help desk</p>
                <p slot="preamble">Pick a tool.</p>
                <p slot="footer">End of the list</p>
            </esco-content-grid>`,
      bundle: 'esco',
    });
    for (const text of ['Ask the help desk', 'Pick a tool.', 'End of the list']) {
      await expect(grid(page).getByText(text).last()).toBeVisible();
    }
    await expect(search(page)).toBeHidden();
  });

  test('sizes custom cards from CSS variables', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({
      html: '<esco-content-grid portlet-card-size="custom"></esco-content-grid>',
      css: ':root { --content-gridcard-size-w: 222px; --content-gridcard-bg-color: rgb(1, 2, 3) }',
      bundle: 'esco',
    });
    const custom = grid(page).locator(`.portlet-card${ofPortlet('cache-manager')}`);
    await expect(custom).toHaveCSS('width', '222px');
    await expect(custom).toHaveCSS('background-color', 'rgb(1, 2, 3)');
  });

  test('speaks French on a French page', async ({ page, portal }) => {
    withPortlets(portal, permissions);
    await portal.open({
      html: '<esco-content-grid show-footer-categories="true"></esco-content-grid>',
      bundle: 'esco',
      lang: 'fr-FR',
    });
    await expect(grid(page).getByText('Tous les services')).toBeVisible();
    await expect(star(page, 'permissionsadmin')).toHaveAccessibleName('Supprimer des favoris');
    await expect(grid(page).getByRole('combobox').last().getByRole('option').first()).toHaveText(
      'Toutes les catégories',
    );
  });

  test('works with a category filter elsewhere on the page', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({
      html: `<esco-content-grid-filter></esco-content-grid-filter>
                <esco-content-grid hide-title></esco-content-grid>`,
      bundle: 'esco',
    });
    const filter = page.locator('esco-content-grid-filter').getByRole('combobox');
    await expect(filter.getByRole('option')).toHaveText([
      'All categories',
      'Administration',
      'Tools',
    ]);
    await filter.selectOption('Tools');
    await expect(titles(page)).toHaveText(['Calendar', 'Cache Manager']);
  });

  test('exchanges window events with the page', async ({ page, portal }) => {
    await recordEvents(page, 'gridCategories', 'gridFavoritesUpdated');
    withPortlets(portal);
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    await expect(titles(page)).toHaveCount(4);

    await page.evaluate(() => globalThis.dispatchEvent(new Event('gridNeedCategories')));
    await expect
      .poll(() => recorded(page))
      .toContainEqual(['gridCategories', ['Administration', 'Tools']]);
    await page.evaluate(() =>
      globalThis.dispatchEvent(new CustomEvent('gridCategoryFilter', { detail: 'Tools' })),
    );
    await expect(titles(page)).toHaveText(['Calendar', 'Cache Manager']);

    await star(page, 'cache-manager').click();
    await expect
      .poll(async () => (await recorded(page)).filter(([type]) => /Favorites/.test(type)))
      .toHaveLength(1);

    // Another element changed the favorites: the grid reads the registry again
    const before = portal.requestsTo(REGISTRY).length;
    await page.evaluate(() =>
      globalThis.dispatchEvent(new CustomEvent('gridFavoritesUpdated', { detail: 'other' })),
    );
    await expect.poll(() => portal.requestsTo(REGISTRY).length).toBe(before + 1);
  });

  test('shows lists the page gives it as properties', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({
      html: `<esco-content-grid></esco-content-grid>`,
      bundle: 'esco',
    });
    await expect(titles(page)).toHaveCount(4);
    await grid(page).evaluate(
      (element, own) => {
        Object.assign(element, {
          portlets: own,
          favorites: ['statistics'],
          callAfterAction: (fname: string) => {
            document.title = `toggled ${fname}`;
          },
        });
      },
      [statistics],
    );
    await expect(titles(page)).toHaveText(['Statistics']);
    await expect(star(page, 'statistics')).toHaveAccessibleName('Remove from favorites');
    await star(page, 'statistics').click();
    await expect(page).toHaveTitle('toggled statistics');
    // The page keeps the list, so the grid does not change it
    await expect(star(page, 'statistics')).toHaveAccessibleName('Remove from favorites');
  });

  test('shows the cards of a slow portal once they arrive', async ({ page, portal }) => {
    const answer = gate();
    withPortlets(portal).on('GET', REGISTRY, async () => {
      await answer.opened;
      return { json: registry({ Tools: [calendar] }) };
    });
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    await expect(grid(page).getByText('Administrator Dashboard').last()).toBeVisible();
    await expect(titles(page)).toHaveCount(0);
    answer.open();
    await expect(titles(page)).toHaveText(['Calendar']);
  });

  for (const [name, path, answer] of [
    ['the registry is empty', REGISTRY, { json: { registry: { categories: [] } } }],
    ['the registry fails', REGISTRY, { status: 500 }],
    ['nobody is signed in', USER_INFO, { status: 401 }],
  ] as const) {
    test(`keeps its heading, without cards, when ${name}`, async ({ page, portal }) => {
      withPortlets(portal).on('GET', path, answer);
      await portal.open({ html: DASHBOARD, bundle: 'esco' });
      await expect.poll(() => portal.requestsTo(path).length).toBeGreaterThan(0);
      await expect(grid(page).getByText('Administrator Dashboard').last()).toBeVisible();
      await expect(titles(page)).toHaveCount(0);
    });
  }

  test('still shows the portlets when the layout fails', async ({ page, portal }) => {
    withPortlets(portal).on('GET', LAYOUT, { status: 500 });
    await portal.open({ html: DASHBOARD, bundle: 'esco' });
    await expect(titles(page)).toHaveCount(4);
    await expect(star(page, 'cache-manager')).toHaveAccessibleName('Add to favorites');
  });
});

test('esco-action-favorites toggles one favorite', async ({ page, portal }) => {
  portal.on('POST', FAVORITES, { json: {} });
  await portal.open({
    html: '<esco-action-favorites chan-id="42" fname="map"></esco-action-favorites>',
    bundle: 'esco',
  });
  const element = page.locator('esco-action-favorites');
  await element.evaluate((node) => {
    node.addEventListener('is-favorite', (event) => {
      document.title = `is-favorite ${JSON.stringify((event as CustomEvent).detail)}`;
    });
  });
  await element.getByRole('button', { name: 'Add to favorites' }).click();
  await expect(page).toHaveTitle('is-favorite [true]');
  expect(new URL(portal.requestsTo(FAVORITES)[0]!.url()).search).toBe(
    '?action=addFavorite&channelId=42',
  );

  await element.evaluate((node) => {
    node.setAttribute('is-favorite', 'true');
  });
  await element.getByRole('button', { name: 'Remove from favorites' }).click();
  await expect(page).toHaveTitle('is-favorite [false]');
});

test('esco-ellipsis shortens a text to the room it has', async ({ page, portal }) => {
  const long = 'A long description of a portlet that does not fit. '.repeat(10).trim();
  await portal.open({
    html: `<div style="width: 200px; height: 44px"><esco-ellipsis style="display: block; height: 100%"
            message="${long}"></esco-ellipsis></div><esco-ellipsis id="short" message="Short"></esco-ellipsis>`,
    bundle: 'esco',
  });
  const box = await page.locator('esco-ellipsis').first().boundingBox();
  expect(box!.height).toBeLessThanOrEqual(45);
  await expect(page.locator('#short')).toContainText('Short');
});
