import type { Page } from '@playwright/test';
import { gate, REGISTRY, USER_INFO } from './support/portal';
import { portlet, registry } from './support/registry';
import { axeViolations, expect, test } from './support/test';

const PAGE = `<header style="background: #2a5c1c; padding: 1rem; display: flex; justify-content: flex-end">
        <waffle-menu></waffle-menu>
    </header>
    <main><h1>Welcome</h1><a href="/uPortal/p/news">News</a></main>`;
const PORTLETS = registry({
  Quicklinks: [
    portlet('courses', 'Courses', { iconUrl: '/icons/courses.png' }),
    portlet('mail', 'Mail', { iconUrl: '/icons/mail.png' }),
  ],
});

const waffle = (page: Page) => page.locator('waffle-menu');
const trigger = (page: Page) => waffle(page).getByRole('button', { name: 'Waffle Menu' });
const links = (page: Page) => waffle(page).getByRole('link');

test('waffle-menu is accessible closed and open', async ({ page, portal }) => {
  portal.on('GET', REGISTRY, { json: PORTLETS });
  await portal.open({
    html: PAGE.replace(
      '></waffle-menu>',
      '><p slot="header">Applications</p><a slot="footer" href="/all">All applications</a></waffle-menu>',
    ),
    bundle: 'waffle-menu',
  });
  await expect(trigger(page)).toBeVisible();
  expect(await axeViolations(page, 'waffle-menu')).toEqual([]);
  await trigger(page).click();
  await expect(links(page).first()).toBeVisible();
  expect(await axeViolations(page, 'waffle-menu')).toEqual([]);
});

test('waffle-menu says that it is loading, and that there is nothing', async ({ page, portal }) => {
  const answer = gate();
  portal.on('GET', REGISTRY, async () => {
    await answer.opened;
    return { json: { registry: { categories: [] } } };
  });
  await portal.open({ html: PAGE, bundle: 'waffle-menu' });
  await trigger(page).click();
  await expect(waffle(page).getByRole('status')).toHaveText('Loading…');
  expect(await axeViolations(page, 'waffle-menu')).toEqual([]);
  answer.open();
  await expect(waffle(page).getByRole('status')).toHaveText('There are no applications here.');
  expect(await axeViolations(page, 'waffle-menu')).toEqual([]);
});

test('waffle-menu can try again after a failure', async ({ page, portal }) => {
  portal.on('GET', REGISTRY, { status: 503 });
  await portal.open({ html: PAGE, bundle: 'waffle-menu' });
  await trigger(page).click();
  await expect(waffle(page).getByRole('alert')).toContainText('This content could not be loaded.');
  expect(await axeViolations(page, 'waffle-menu')).toEqual([]);

  portal.on('GET', REGISTRY, { json: PORTLETS });
  await waffle(page).getByRole('button', { name: 'Try again' }).click();
  await expect(links(page)).toHaveText(['Courses', 'Mail']);
  await expect(trigger(page)).toBeFocused();
});

test('waffle-menu asks a guest to sign in, in the language of the page', async ({
  page,
  portal,
}) => {
  portal.on('GET', USER_INFO, { status: 401 });
  await portal.open({ html: PAGE, bundle: 'waffle-menu', lang: 'fr-CA' });
  await waffle(page).getByRole('button', { name: 'Menu des applications' }).click();
  await expect(waffle(page).getByRole('alert')).toContainText(
    'Connectez-vous pour voir ce contenu.',
  );
});

test('waffle-menu moves the focus through its entries, and closes behind it', async ({
  page,
  portal,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'Safari leaves links out of the tab order by default');
  portal.on('GET', REGISTRY, { json: PORTLETS });
  await portal.open({ html: PAGE, bundle: 'waffle-menu' });
  await page.keyboard.press('Tab');
  await expect(trigger(page)).toBeFocused();
  await expect(trigger(page)).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(links(page)).toHaveCount(2);
  await page.keyboard.press('Tab');
  await expect(links(page).first()).toBeFocused();
  await expect(links(page).first()).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Tab');
  await expect(links(page).last()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'News' })).toBeFocused();
  await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false');
});

test('waffle-menu opens toward the page in a right-to-left language', async ({ page, portal }) => {
  portal.on('GET', REGISTRY, { json: PORTLETS });
  await portal.open({
    html: `<div dir="rtl">${PAGE}</div>`,
    bundle: 'waffle-menu',
    lang: 'ar',
  });
  await trigger(page).click();
  const menu = await waffle(page).getByRole('list').boundingBox();
  const button = await trigger(page).boundingBox();
  expect(menu!.x).toBeGreaterThanOrEqual(0);
  expect(Math.abs(menu!.x - button!.x)).toBeLessThanOrEqual(2);
});

test('waffle-menu follows an address that the page changes', async ({ page, portal }) => {
  portal
    .on('GET', REGISTRY, { json: PORTLETS })
    .on('GET', '/other.json', { json: registry({ Q: [portlet('map', 'Map')] }) });
  await portal.open({ html: PAGE, bundle: 'waffle-menu' });
  await trigger(page).click();
  await expect(links(page)).toHaveCount(2);
  await waffle(page).evaluate((element) => {
    element.setAttribute('url', '/other.json');
  });
  await expect(links(page)).toHaveText(['Map']);
});

for (const [name, scripts] of [
  [
    'the script tags of a page written for the old build',
    '<script src="/dist/waffle-menu.js" defer></script>',
  ],
  ['two script tags for the file', '<script src="/dist/waffle-menu.js" defer></script>'.repeat(2)],
  [
    'two script tags for one module',
    '<script type="module" src="/dist/waffle-menu.js"></script>'.repeat(2),
  ],
  [
    'the other components on the page',
    ['waffle-menu', 'content-carousel', 'esco']
      .map((bundle) => `<script type="module" src="/dist/${bundle}.js"></script>`)
      .join(''),
  ],
] as const) {
  test(`waffle-menu works with ${name}`, async ({ page, portal }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    portal.on('GET', REGISTRY, { json: PORTLETS });
    await portal.open({ html: PAGE + PAGE, bundle: 'waffle-menu', scripts });
    await waffle(page).last().getByRole('button').click();
    await expect(waffle(page).last().getByRole('link')).toHaveCount(2);
    expect(errors).toEqual([]);
  });
}

test('waffle-menu stays open while the user clicks in it, and closes on Escape after', async ({
  page,
  portal,
}) => {
  portal.on('GET', REGISTRY, { json: PORTLETS });
  await portal.open({
    html: `<main tabindex="-1"><waffle-menu style="width: 300px"></waffle-menu><h1>Hi</h1></main>`,
    bundle: 'waffle-menu',
  });
  await trigger(page).click();
  await waffle(page).evaluate((element) => {
    element.innerHTML = '<p slot="header">Applications</p>';
  });
  await page.getByText('Applications').click();
  await expect(links(page)).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(links(page)).toHaveCount(0);
  await expect(trigger(page)).toBeFocused();
});

test('waffle-menu stays in a narrow window, and grows with large text', async ({
  page,
  portal,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  portal.on('GET', REGISTRY, { json: PORTLETS });
  await portal.open({
    html: PAGE.replace('</waffle-menu>', '</waffle-menu><span style="width: 120px"></span>'),
    css: 'html { font-size: 28px }',
    bundle: 'waffle-menu',
  });
  await trigger(page).click();
  const box = await waffle(page).locator('#menu').boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(8);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  expect(box!.width).toBeCloseTo(280, 0);
});

test('waffle-menu keeps its colors under a strict content security policy', async ({
  page,
  portal,
}) => {
  portal.on('GET', REGISTRY, { json: PORTLETS });
  await portal.open({
    html: '<waffle-menu menu-background-color="#ddeedd"></waffle-menu>',
    head: `<meta http-equiv="Content-Security-Policy" content="style-src 'self'">`,
    css: 'h1 { color: red }',
    bundle: 'waffle-menu',
  });
  // The policy is at work: the page's own style is refused
  expect(await page.evaluate(() => document.styleSheets.length)).toBe(0);
  await trigger(page).click();
  await expect(waffle(page).locator('#menu')).toHaveCSS('background-color', 'rgb(221, 238, 221)');
});

test('waffle-menu goes back to a default that a script takes away', async ({ page, portal }) => {
  portal.on('GET', REGISTRY, { json: PORTLETS }).on('GET', '/other.json', { json: {} });
  await portal.open({
    html: '<waffle-menu url="/other.json" style="width: 300px"></waffle-menu>',
    bundle: 'waffle-menu',
  });
  await waffle(page).evaluate((element) => {
    Object.assign(element, { url: undefined });
  });
  await trigger(page).click();
  await expect(links(page)).toHaveCount(2);
});

test('waffle-menu has text of a normal size on a skin with a small root font', async ({
  page,
  portal,
}) => {
  portal.on('GET', REGISTRY, { json: PORTLETS });
  await portal.open({
    html: PAGE,
    css: ':root { font-size: 10px; --up-rem-scale: 1.4 }',
    bundle: 'waffle-menu',
  });
  await trigger(page).click();
  await expect(links(page).first().locator('span')).toHaveCSS('font-size', '11.2px');
});

test('waffle-menu stays open when the element around its shadow root gets the focus', async ({
  page,
  portal,
}) => {
  portal.on('GET', REGISTRY, { json: PORTLETS });
  await portal.open({
    html: `<main tabindex="-1"><my-header></my-header></main>
      <script>customElements.define('my-header', class extends HTMLElement {
        connectedCallback() {
          this.attachShadow({ mode: 'open' }).innerHTML =
            '<waffle-menu style="width: 300px"><p slot="header">Applications</p></waffle-menu>';
        }
      });</script>`,
    bundle: 'waffle-menu',
  });
  await trigger(page).click();
  await page.getByText('Applications').click();
  await expect(links(page)).toHaveCount(2);
});
