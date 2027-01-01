import type { Locator } from '@playwright/test';
import { layoutWith, permissions, PORTLETS, TOKEN_WITH_ORGANIZATIONS } from './support/esco';
import { card, layoutOf } from './support/layout';
import { TOKEN, USER_INFO, type Answer, type Portal } from './support/portal';
import { expect, test } from './support/test';

/** A service of the site on another origin than the portal. */
const API = 'https://api.example.edu';
const FEED =
  '<rss version="2.0"><channel><item><title>One</title><link>/one</link></item></channel></rss>';

const forOtherOrigins = (answer: Answer): Answer => ({
  ...answer,
  headers: {
    'access-control-allow-origin': 'http://portal.test',
    'access-control-allow-headers': 'authorization, content-type',
  },
});

/** The Authorization headers that reached a path of the other origin. */
async function authorizations(portal: Portal, path: string): Promise<(string | null)[]> {
  const requests = portal.requestsTo(path).filter((request) => request.method() !== 'OPTIONS');
  expect(requests.length).toBeGreaterThan(0);
  return Promise.all(requests.map((request) => request.headerValue('authorization')));
}

for (const [name, attribute, token] of [
  ['keeps the ID token from another origin', '', null],
  ['sends the ID token to an origin that the page allows', `token-origins="${API}"`, TOKEN],
] as const) {
  const expected = [token && `Bearer ${token}`];

  test(`waffle-menu ${name}`, async ({ page, portal }) => {
    portal.on('GET', '/apps', forOtherOrigins({ json: PORTLETS }));
    await portal.open({
      html: `<waffle-menu url="${API}/apps" ${attribute}></waffle-menu>`,
      bundle: 'waffle-menu',
    });
    await page.getByRole('button', { name: 'Waffle Menu' }).click();
    await expect(page.getByRole('link', { name: 'Permissions' })).toBeVisible();
    expect(await authorizations(portal, '/apps')).toEqual(expected);
  });

  for (const [type, body] of [
    ['authenticated-rss', { body: FEED }],
    ['portlet', { json: PORTLETS }],
  ] as const) {
    test(`content-carousel of type ${type} ${name}`, async ({ page, portal }) => {
      portal.on('GET', '/items', forOtherOrigins(body));
      await portal.open({
        html: `<content-carousel type="${type}" source="${API}/items" ${attribute}></content-carousel>`,
        bundle: 'content-carousel',
      });
      await expect(page.locator('content-carousel').getByRole('link').first()).toBeVisible();
      expect(await authorizations(portal, '/items')).toEqual(expected);
    });
  }

  test(`dashboard-carousel and the portlets in it: ${name}`, async ({ page, portal }) => {
    const layout = layoutOf({
      One: [
        card('news', 'News', { url: `${API}/news.html` }),
        card('widget', 'Widget', {
          widgetTemplate: 'I am {{content.a}}',
          widgetURL: `${API}/a.json`,
        }),
      ],
    });
    const body = '<p>All the news</p><form action="/a"><input name="b"></form>';
    portal
      .on('GET', '/layout', forOtherOrigins({ json: layout }))
      .on('GET', '/a.json', forOtherOrigins({ json: { a: 'a widget' } }))
      .on('GET', '/news.html', forOtherOrigins({ contentType: 'text/html', body }));
    await portal.open({
      html: `<dashboard-carousel layout-api-url="${API}/layout" content-origins="${API}" ${attribute}></dashboard-carousel>`,
      bundle: 'dashboard',
    });
    await expect(page.getByText('All the news')).toBeVisible();
    await expect(page.getByText('I am a widget')).toBeVisible();
    // A form of another origin could ask for a password
    await expect(page.locator('dashboard-carousel form')).toHaveCount(0);
    for (const path of ['/layout', '/news.html', '/a.json']) {
      expect(await authorizations(portal, path)).toEqual(expected);
    }
  });

  test(`esco-hamburger-menu and the cards in it: ${name}`, async ({ page, portal }) => {
    portal
      .on('GET', USER_INFO, { body: TOKEN_WITH_ORGANIZATIONS })
      .on('GET', '/apps', forOtherOrigins({ json: PORTLETS }))
      .on('GET', '/layout', forOtherOrigins({ json: layoutWith(permissions) }))
      .on('GET', '/orgs', forOtherOrigins({ json: {} }))
      .on('POST', '/favorites', forOtherOrigins({ json: {} }));
    await portal.open({
      html: `<esco-hamburger-menu portlet-api-url="${API}/apps" layout-api-url="${API}/layout"
          organization-api-url="${API}/orgs" favorite-api-url="${API}/favorites"
          hide-action-mode="never" ${attribute}></esco-hamburger-menu>`,
      bundle: 'esco',
    });
    await page.locator('esco-hamburger-menu').getByRole('button').first().click();
    const star = (element: string) =>
      page.locator(`${element} [data-fname="permissionsadmin"] button`);
    await saveWith(star('esco-content-favorites'), 1, portal);
    await saveWith(star('esco-content-grid'), 2, portal);
    const sent = [token && `Bearer ${TOKEN_WITH_ORGANIZATIONS}`];
    for (const path of ['/apps', '/layout', '/orgs']) {
      expect([...new Set(await authorizations(portal, path))]).toEqual(sent);
    }
    expect(await authorizations(portal, '/favorites')).toEqual([...sent, ...sent]);
  });
}

async function saveWith(star: Locator, count: number, portal: Portal): Promise<void> {
  await star.first().click();
  await expect
    .poll(
      () => portal.requestsTo('/favorites').filter((request) => request.method() === 'POST').length,
    )
    .toBe(count);
}

test('the favorites without a slider save with the ID token at an allowed origin', async ({
  page,
  portal,
}) => {
  portal
    .on('GET', '/apps', forOtherOrigins({ json: PORTLETS }))
    .on('GET', '/layout', forOtherOrigins({ json: layoutWith(permissions) }))
    .on('POST', '/favorites', forOtherOrigins({ json: {} }));
  await portal.open({
    html: `<esco-content-menu portlet-api-url="${API}/apps" layout-api-url="${API}/layout"
        favorite-api-url="${API}/favorites" hide-action-mode="never"
        show-favorites-in-slider="false" token-origins="${API}"></esco-content-menu>`,
    bundle: 'esco',
  });
  const star = page.locator(
    'esco-content-favorites esco-content-grid [data-fname="permissionsadmin"] button',
  );
  await saveWith(star, 1, portal);
  expect(await authorizations(portal, '/favorites')).toEqual([`Bearer ${TOKEN}`]);
});
