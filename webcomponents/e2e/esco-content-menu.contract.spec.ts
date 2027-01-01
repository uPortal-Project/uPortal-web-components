import type { Page } from '@playwright/test';
import {
  cache,
  calendar,
  layoutWith,
  ofPortlet,
  ORGANIZATIONS,
  permissions,
  statistics,
  titles,
  TOKEN_WITH_ORGANIZATIONS,
  withPortlets,
} from './support/esco';
import { FAVORITES, LAYOUT, REGISTRY, USER_INFO } from './support/portal';
import { expect, test } from './support/test';

const ATTRIBUTES = `default-org-logo="/logos/default.png" organization-api-url="${ORGANIZATIONS}"
    user-info-portlet-url="/uPortal/p/profile" switch-org-portlet-url="/uPortal/p/switch"
    hide-action-mode="never"`;
const MENU = `<div id="menu-parent"><esco-content-menu id="menu" ${ATTRIBUTES}></esco-content-menu></div>`;

const menu = (page: Page) => page.locator('esco-content-menu');
const favorites = (page: Page, element = 'esco-content-menu') =>
  page.locator(`${element} .content-favorites .portlet-card-title`);
const services = (page: Page, element = 'esco-content-menu') =>
  page.locator(`${element} .flex-grid .portlet-card-title`);

test.describe('esco-content-menu', () => {
  test('shows the user, their favorites and every service', async ({ page, portal }) => {
    withPortlets(portal, statistics, cache);
    await portal.open({ html: MENU, bundle: 'esco' });

    await expect(menu(page).getByText('Sam Student')).toBeVisible();
    await expect(menu(page).getByText('South School')).toBeVisible();
    await expect(menu(page).locator('img[src="/people/sam.png"]')).toBeVisible();
    // The favorites are in the order of the user's layout, the services in the grid's
    await expect(favorites(page)).toHaveText(['Statistics', 'Cache Manager']);
    await expect(services(page)).toHaveText([
      'Calendar',
      'Cache Manager',
      'Permissions',
      'Statistics',
    ]);
    await expect(menu(page).getByText('My Favorites')).toBeVisible();
    await expect(menu(page).getByText('All services')).toBeVisible();
  });

  test('links to the account, the organizations and sign-out', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({ html: MENU, bundle: 'esco' });
    for (const [title, href] of [
      ['See my account informations', '/uPortal/p/profile'],
      ['Select an other organization', '/uPortal/p/switch'],
      ['Sign out', '/uPortal/Logout'],
    ] as const) {
      await expect(menu(page).getByTitle(title)).toHaveAttribute('href', href);
    }
  });

  test('asks for the organizations of the user', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({ html: MENU, bundle: 'esco' });
    await expect(menu(page).getByText('South School')).toBeVisible();
    const [request] = portal.requestsTo(ORGANIZATIONS);
    expect(new URL(request!.url()).searchParams.get('ids')).toBe('100,200');
    expect(request!.headers()['authorization']).toBe(`Bearer ${TOKEN_WITH_ORGANIZATIONS}`);
  });

  test('adds a service to the favorites', async ({ page, portal }) => {
    withPortlets(portal, statistics);
    await portal.open({ html: MENU, bundle: 'esco' });
    await expect(favorites(page)).toHaveText(['Statistics']);
    const star = menu(page).locator(`.flex-grid ${ofPortlet('calendar')} button`);
    await expect(star).toHaveAccessibleName('Add to favorites');
    await star.click();
    await expect(favorites(page)).toHaveText(['Statistics', 'Calendar']);
    await expect(star).toHaveAccessibleName('Remove from favorites');
    expect(new URL(portal.requestsTo(FAVORITES)[0]!.url()).search).toBe(
      `?action=addFavorite&channelId=${String(calendar['id'])}`,
    );

    await star.click();
    await expect(favorites(page)).toHaveText(['Statistics']);
  });

  test('says when there are no favorites', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({ html: MENU, bundle: 'esco' });
    await expect(services(page)).toHaveCount(4);
    await expect(menu(page).getByText('No favorite defined')).toBeVisible();
  });

  test('moves through favorites that do not fit', async ({ page, portal, isMobile }) => {
    test.skip(isMobile, 'a touch screen scrolls instead');
    withPortlets(portal, statistics, cache, permissions, calendar);
    await page.setViewportSize({ width: 800, height: 700 });
    await portal.open({
      html: MENU.replace('hide-action', 'favorites-portlet-card-size="medium" hide-action'),
      bundle: 'esco',
    });
    const last = favorites(page).last();
    await expect(last).toHaveText('Calendar');
    await expect(last).not.toBeInViewport({ ratio: 1 });
    await expect(async () => {
      await menu(page).locator('.swiper-button-next').click({ timeout: 500 });
      await expect(last).toBeInViewport({ ratio: 1, timeout: 1000 });
    }).toPass();
    await expect(favorites(page).first()).not.toBeInViewport({ ratio: 1 });
    await expect(async () => {
      await menu(page).locator('.swiper-button-prev').click({ timeout: 500 });
      await expect(favorites(page).first()).toBeInViewport({ ratio: 1, timeout: 1000 });
    }).toPass();
  });

  test('can show the favorites as a grid', async ({ page, portal }) => {
    withPortlets(portal, statistics, cache);
    await portal.open({
      html: MENU.replace('hide-action', 'show-favorites-in-slider="false" hide-action'),
      bundle: 'esco',
    });
    await expect(menu(page).locator('.content-favorites .flex-grid .portlet-card')).toHaveCount(2);
    await expect(menu(page).locator('.swiper-button-next')).toHaveCount(0);
  });

  test('its close button hides the menu and tells the page', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({ html: MENU, bundle: 'esco' });
    await expect(services(page)).toHaveCount(4);
    await menu(page).evaluate((element) => {
      Object.assign(element, {
        callOnClose: () => {
          document.title = 'closed';
        },
      });
    });
    await menu(page).locator('.content-menu-close').click();
    await expect(page).toHaveTitle('closed');
    await expect(page.locator('#menu-parent')).toBeHidden();
    await expect(menu(page)).toHaveAttribute('is-hidden', 'true');
  });

  test('takes its own user and buttons from slots', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({
      html: `<esco-content-menu ${ATTRIBUTES}>
                <p slot="content-user">Hello</p>
                <p slot="header-buttons">Nothing to close</p>
            </esco-content-menu>`,
      bundle: 'esco',
    });
    await expect(menu(page).getByText('Hello').last()).toBeVisible();
    await expect(menu(page).getByText('Nothing to close').last()).toBeVisible();
    await expect(menu(page).getByText('Sam Student')).toBeHidden();
    await expect(menu(page).locator('.content-menu-close')).toBeHidden();
  });

  test('speaks French on a French page', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({ html: MENU, bundle: 'esco', lang: 'fr' });
    await expect(menu(page).getByText('Aucun favori défini')).toBeVisible();
    await expect(menu(page).getByTitle('Déconnexion')).toBeVisible();
    await expect(menu(page).getByTitle('Fermer le menu')).toBeVisible();
  });

  test('works without an organization service', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({
      html: '<esco-content-menu default-org-logo="/logos/default.png"></esco-content-menu>',
      bundle: 'esco',
    });
    await expect(menu(page).getByText('Sam Student')).toBeVisible();
    expect(portal.requestsTo(ORGANIZATIONS)).toHaveLength(0);
    await expect(menu(page).getByTitle('Select an other organization')).toHaveCount(0);
    await expect(menu(page).getByTitle('See my account informations')).toHaveCount(0);
  });

  for (const [name, path] of [
    ['the registry fails', REGISTRY],
    ['nobody is signed in', USER_INFO],
  ] as const) {
    test(`keeps its buttons, without services, when ${name}`, async ({ page, portal }) => {
      withPortlets(portal).on('GET', path, { status: name.startsWith('nobody') ? 401 : 500 });
      await portal.open({ html: MENU, bundle: 'esco' });
      await expect.poll(() => portal.requestsTo(path).length).toBeGreaterThan(0);
      await expect(menu(page).getByTitle('Sign out')).toBeVisible();
      await expect(menu(page).getByText('No favorite defined')).toBeVisible();
      await expect(services(page)).toHaveCount(0);
    });
  }
});

test.describe('esco-hamburger-menu', () => {
  const HAMBURGER = `<div style="background: #333; width: 60px">
        <esco-hamburger-menu ${ATTRIBUTES}></esco-hamburger-menu></div>`;
  const hamburger = (page: Page) => page.locator('esco-hamburger-menu');

  test('opens the menu over the page, and closes it', async ({ page, portal }) => {
    withPortlets(portal, statistics);
    await portal.open({ html: HAMBURGER, bundle: 'esco' });
    await expect(hamburger(page).getByText('Sam Student')).toBeHidden();

    await hamburger(page).getByRole('button', { name: 'Menu', exact: true }).click();
    await expect(hamburger(page).getByText('Sam Student')).toBeVisible();
    await expect(services(page, 'esco-hamburger-menu')).toHaveCount(4);
    await expect(favorites(page, 'esco-hamburger-menu')).toHaveText(['Statistics']);
    await expect(page.locator('html')).toHaveCSS('overflow-y', 'hidden');

    await hamburger(page).getByTitle('Close menu').click();
    await expect(hamburger(page).getByText('Sam Student')).toBeHidden();
    await expect(page.locator('html')).not.toHaveCSS('overflow-y', 'hidden');
  });

  test('takes its icon from a slot', async ({ page, portal }) => {
    withPortlets(portal);
    await portal.open({
      html: `<esco-hamburger-menu ${ATTRIBUTES}>
                <span slot="menu-icon" style="background: #333">Applications</span>
            </esco-hamburger-menu>`,
      bundle: 'esco',
    });
    await hamburger(page).getByText('Applications').last().click();
    await expect(hamburger(page).getByText('Sam Student')).toBeVisible();
  });
});

test('esco-header-buttons signs out and closes', async ({ page, portal }) => {
  await portal.open({
    html: `<div style="background: #333">
            <esco-header-buttons sign-out-url="/bye"></esco-header-buttons></div>`,
    bundle: 'esco',
  });
  const buttons = page.locator('esco-header-buttons');
  await buttons.evaluate((element) => {
    Object.assign(element, {
      callOnClose: () => {
        document.title = 'closed';
      },
    });
  });
  await buttons.getByRole('button').click();
  await expect(page).toHaveTitle('closed');
  await buttons.getByTitle('Sign out').click();
  await expect(page).toHaveURL('/bye');
});

test('esco-content-user shows the user the page gives it', async ({ page, portal }) => {
  await portal.open({ html: '<div id="place"></div>', bundle: 'esco' });
  await page.evaluate(async () => {
    await customElements.whenDefined('esco-content-user');
    const user = document.createElement('esco-content-user');
    document.querySelector('#place')!.append(user);
    Object.assign(user, {
      userInfo: { name: 'Ada Admin' },
      orgInfo: { displayName: 'West School' },
      otherOrgs: [{ id: '1' }, { id: '2' }],
      defaultOrgLogo: '/logos/default.png',
      switchOrgPortletUrl: '/switch',
    });
  });
  const user = page.locator('esco-content-user');
  await expect(user.getByText('Ada Admin')).toBeVisible();
  await expect(user.getByText('West School')).toBeVisible();
  await expect(user.locator('img[src="/logos/default.png"]')).toBeVisible();
  await expect(user.getByTitle('Select an other organization')).toHaveAttribute('href', '/switch');
});

test('esco-content-favorites shows the favorites the page gives it', async ({ page, portal }) => {
  await portal.open({
    html: '<div id="place" style="background: #333"></div>',
    bundle: 'esco',
  });
  await page.evaluate(
    async (portlets) => {
      await customElements.whenDefined('esco-content-favorites');
      const element = document.createElement('esco-content-favorites');
      document.querySelector('#place')!.append(element);
      Object.assign(element, { portlets, favorites: ['statistics', 'cache-manager'] });
    },
    [cache, permissions, statistics],
  );
  await expect(titles(page, 'esco-content-favorites')).toHaveText(['Statistics', 'Cache Manager']);
});

test('the layout API is asked once by the menu and its parts', async ({ page, portal }) => {
  withPortlets(portal).on('GET', LAYOUT, { json: layoutWith(cache) });
  await portal.open({ html: MENU, bundle: 'esco' });
  await expect(favorites(page)).toHaveText(['Cache Manager']);
  await expect(services(page)).toHaveCount(4);
  expect(portal.requestsTo(LAYOUT)).toHaveLength(1);
  expect(portal.requestsTo(REGISTRY)).toHaveLength(1);
});
