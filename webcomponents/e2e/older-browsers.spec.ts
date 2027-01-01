import { DASHBOARD, titles, withPortlets } from './support/esco';
import { expect, test } from './support/test';

// Newer than the oldest browsers that README.md names
test('the components work without the newer functions of browsers', async ({ page, portal }) => {
  await page.addInitScript(() => {
    const iterator: object = Object.getPrototypeOf(Object.getPrototypeOf([].values())) as object;
    for (const [owner, name] of [
      [AbortSignal, 'any'],
      [AbortSignal, 'timeout'],
      [URL, 'canParse'],
      [URL, 'parse'],
      [globalThis, 'Sanitizer'],
      [Element.prototype, 'setHTML'],
      [Promise, 'withResolvers'],
      [Promise, 'try'],
      [Object, 'groupBy'],
      [Map, 'groupBy'],
      [Array, 'fromAsync'],
      [Set.prototype, 'union'],
      [iterator, 'map'],
      [iterator, 'filter'],
      [iterator, 'toArray'],
      [Element.prototype, 'checkVisibility'],
    ] as const) {
      Reflect.deleteProperty(owner, name);
    }
  });
  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  withPortlets(portal);
  const files = [
    'waffle-menu',
    'content-carousel',
    'esco',
    'user-profile-menu',
    'eyebrow-user-info',
    'sidebar-nav',
    'content',
  ];
  portal.on('GET', '/links.json', { json: { topics: [{ title: 'Students', links: [] }] } });
  await portal.open({
    html: `<waffle-menu style="display: block; background: #333"></waffle-menu>
      <content-carousel type="portlet" source="/uPortal/api/v4-3/dlm/portletRegistry.json"
        slick-options='{"slidesToShow": 2}'></content-carousel>${DASHBOARD}
      <user-profile-menu style="background: #333"></user-profile-menu>
      <eyebrow-user-info display-name="Kim Teacher"></eyebrow-user-info>
      <sidebar-nav link-data-url="/links.json"></sidebar-nav>
      <content-widget-renderer template="Hello {{config.name}}" config='{"name": "Lee"}'></content-widget-renderer>`,
    bundle: 'esco',
    scripts: files.map((file) => `<script type="module" src="/dist/${file}.js"></script>`).join(''),
  });
  await expect(titles(page)).toHaveCount(4);
  await expect(page.locator('content-carousel').getByRole('link').first()).toBeVisible();
  await page.getByRole('button', { name: 'Waffle Menu' }).click();
  await expect(page.locator('waffle-menu').getByRole('link').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sam Student' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kim Teacher' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Students' })).toBeVisible();
  await expect(page.getByText('Hello Lee')).toBeVisible();
  expect(errors).toEqual([]);
});
