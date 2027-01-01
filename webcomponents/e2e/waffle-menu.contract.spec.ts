import type { Page } from '@playwright/test';
import { gate, REGISTRY, TOKEN, USER_INFO } from './support/portal';
import { portlet, registry } from './support/registry';
import { expect, test } from './support/test';

/** uPortal-start's "waffle-menu" portlet definition. */
const QUICKLINKS = `
    <header style="background: #2a5c1c; padding: 1rem; display: flex; justify-content: flex-end">
        <waffle-menu url="${REGISTRY}?category=Quicklinks"
            style="position: relative; top: 0.25rem;"></waffle-menu>
    </header>
    <main><h1>Welcome</h1></main>`;

const PORTLETS = registry({
  Quicklinks: [
    portlet('courses', 'Courses', { iconUrl: '/icons/courses.png' }),
    portlet('mail', 'Campus Mail', {
      iconUrl: '/icons/mail.png',
      waffleIconUrl: '/icons/waffle-mail.png',
      waffleLabel: 'Mail',
      alternativeMaximizedLink: 'https://mail.example.edu/inbox',
    }),
    portlet('links', 'uPortal Links'),
  ],
});

const trigger = (page: Page) => page.locator('waffle-menu').getByRole('button').first();
const links = (page: Page) => page.locator('waffle-menu').getByRole('link');

test.describe('waffle-menu', () => {
  test('opens and closes from its button', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: PORTLETS });
    await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });

    await expect(trigger(page)).toHaveAccessibleName('Waffle Menu');
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(links(page)).toHaveCount(0);

    await trigger(page).click();
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(links(page)).toHaveText(['Courses', 'Mail', 'uPortal Links']);

    await trigger(page).click();
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(links(page)).toHaveCount(0);
  });

  test('links to each portlet with its icon', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: PORTLETS });
    await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });
    await trigger(page).click();

    const [courses, mail, uportalLinks] = [0, 1, 2].map((index) => links(page).nth(index));
    await expect(courses!).toHaveAttribute('href', '/uPortal/p/courses');
    await expect(courses!).toHaveAttribute('target', '_self');
    await expect(courses!.locator('img')).toHaveAttribute('src', '/icons/courses.png');

    // The waffle's own label and icon win, and an address outside the portal gets a new tab
    await expect(mail!).toHaveAttribute('href', 'https://mail.example.edu/inbox');
    await expect(mail!).toHaveAttribute('target', '_blank');
    await expect(mail!).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(mail!.locator('img')).toHaveAttribute('src', '/icons/waffle-mail.png');

    await expect(uportalLinks!.locator('img')).toHaveAttribute(
      'src',
      '/ResourceServingWebapp/rs/tango/0.8.90/32x32/categories/applications-other.png',
    );
  });

  test('asks the registry as the current user', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: PORTLETS });
    await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });
    await trigger(page).click();
    await expect(links(page)).toHaveCount(3);

    expect(portal.requestsTo(USER_INFO)).toHaveLength(1);
    const [request, ...others] = portal.requestsTo(REGISTRY);
    expect(others).toHaveLength(0);
    expect(new URL(request!.url()).search).toBe('?category=Quicklinks');
    expect(request!.headers()['authorization']).toBe(`Bearer ${TOKEN}`);
  });

  test('sends the cookie of the portal, also to one on another origin', async ({
    page,
    portal,
  }) => {
    await page.addInitScript(() => {
      const sent: unknown[] = [];
      Object.assign(globalThis, { sent });
      const { fetch: original } = globalThis;
      globalThis.fetch = (input, init) => {
        const { pathname, search } = new URL(input as string, document.baseURI);
        sent.push([pathname + search, init?.credentials]);
        return original(input, init);
      };
    });
    portal.on('GET', REGISTRY, { json: PORTLETS });
    await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });
    await expect.poll(() => portal.requestsTo(REGISTRY).length).toBe(1);
    expect(await page.evaluate(() => (globalThis as unknown as { sent: unknown }).sent)).toEqual([
      [USER_INFO, 'include'],
      [`${REGISTRY}?category=Quicklinks`, 'same-origin'],
    ]);
  });

  test('takes its addresses, label and colors from attributes', async ({ page, portal }) => {
    portal
      .on('GET', '/portal/userinfo', { body: 'a.e30.b' })
      .on('GET', '/portal/registry.json', { json: PORTLETS });
    await portal.open({
      html: `<waffle-menu url="/portal/registry.json" oidc-url="/portal/userinfo"
                context-portlet-url="/portal/p/" button-label="Applications" button-color="#336699"
                menu-background-color="#ddeedd" default-icon="/icons/default.png"
                truncate-length="5" style="display: block; width: 300px"></waffle-menu>`,
      bundle: 'waffle-menu',
    });

    await expect(trigger(page)).toHaveAccessibleName('Applications');
    await expect(trigger(page).locator('svg')).toHaveCSS('color', 'rgb(51, 102, 153)');
    await trigger(page).click();
    await expect(links(page)).toHaveText(['Course...', 'Mail', 'uPorta...']);
    await expect(links(page).first()).toHaveAttribute('href', '/portal/p/courses');
    await expect(links(page).last().locator('img')).toHaveAttribute('src', '/icons/default.png');
    await expect(page.locator('waffle-menu').getByRole('list')).toHaveCSS(
      'background-color',
      'rgb(221, 238, 221)',
    );
    expect(portal.requestsTo('/portal/registry.json')[0]!.headers()['authorization']).toBe(
      'Bearer a.e30.b',
    );
  });

  test('does not ask for a token in debug mode', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: PORTLETS });
    await portal.open({
      html: '<waffle-menu debug="true" style="display: block; width: 300px"></waffle-menu>',
      bundle: 'waffle-menu',
    });
    await trigger(page).click();
    await expect(links(page)).toHaveCount(3);
    expect(portal.requestsTo(USER_INFO)).toHaveLength(0);
  });

  test('is operated with the keyboard', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: PORTLETS });
    await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });
    await expect.poll(() => portal.requestsTo(REGISTRY).length).toBe(1);

    await trigger(page).focus();
    await page.keyboard.press('Enter');
    await expect(links(page)).toHaveCount(3);

    await links(page).nth(1).focus();
    await page.keyboard.press('Escape');
    await expect(links(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();

    await page.keyboard.press('Space');
    await expect(links(page)).toHaveCount(3);
    await links(page).first().focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/uPortal/p/courses');
  });

  test('closes on Escape in a header that handles keys itself', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: PORTLETS });
    await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });
    // As a script of uPortal 6 does in the header of its pages
    await page.locator('header').evaluate((header) => {
      header.addEventListener('keydown', (event) => {
        event.preventDefault();
      });
    });
    await trigger(page).click();
    await expect(links(page)).toHaveCount(3);
    await page.keyboard.press('Escape');
    await expect(links(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
  });

  test('closes when the user clicks elsewhere on the page', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: PORTLETS });
    await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });
    await trigger(page).click();
    await expect(links(page)).toHaveCount(3);

    await page.getByRole('heading', { name: 'Welcome' }).click({ position: { x: 5, y: 5 } });
    await expect(links(page)).toHaveCount(0);
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false');
  });

  test('shows the header and footer slots in the menu', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: PORTLETS });
    await portal.open({
      html: `<waffle-menu style="display: block; width: 300px">
                <div slot="header">Applications</div>
                <div slot="footer"><a href="/uPortal/p/all">All applications</a></div>
            </waffle-menu>`,
      css: ':root { --waffle-menu-header-footer-link-color: rgb(1, 2, 3) }',
      bundle: 'waffle-menu',
    });
    const waffle = page.locator('waffle-menu');
    await trigger(page).click();
    await expect(waffle.getByText('Applications', { exact: true }).last()).toBeVisible();
    const footer = waffle.getByText('All applications').last();
    await expect(footer).toBeVisible();
    await expect(footer).toHaveCSS('color', 'rgb(1, 2, 3)');
  });

  test('lists a portlet in several categories once', async ({ page, portal }) => {
    const courses = portlet('courses', 'Courses');
    portal.on('GET', REGISTRY, {
      json: registry({ Academics: [courses], Quicklinks: [courses, portlet('map', 'Map')] }),
    });
    await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });
    await trigger(page).click();
    await expect(links(page)).toHaveText(['Courses', 'Map']);
  });

  test('shows the entries of a slow portal once they arrive', async ({ page, portal }) => {
    const answer = gate();
    portal.on('GET', REGISTRY, async () => {
      await answer.opened;
      return { json: PORTLETS };
    });
    await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });
    await trigger(page).click();
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(links(page)).toHaveCount(0);

    answer.open();
    await expect(links(page)).toHaveText(['Courses', 'Mail', 'uPortal Links']);
  });

  test('has no entries when the registry is empty', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: { registry: { categories: [] } } });
    await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });
    await trigger(page).click();
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(links(page)).toHaveCount(0);
  });

  for (const [name, path, status] of [
    ['the registry fails', REGISTRY, 500],
    ['nobody is signed in', USER_INFO, 401],
  ] as const) {
    test(`still opens and closes, without entries, when ${name}`, async ({ page, portal }) => {
      portal.on('GET', REGISTRY, { json: PORTLETS }).on('GET', path, { status });
      await portal.open({ html: QUICKLINKS, bundle: 'waffle-menu' });
      await trigger(page).click();
      await expect(trigger(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(links(page)).toHaveCount(0);
      await trigger(page).click();
      await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false');
    });
  }
});
