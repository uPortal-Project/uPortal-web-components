import type { Page } from '@playwright/test';
import { USER_INFO } from './support/portal';
import { expect, test } from './support/test';

const LINKS = {
  topics: [
    {
      title: 'Students',
      links: [
        { title: 'Grades', url: '/uPortal/p/grades' },
        { title: 'Library', url: 'https://library.example.edu/' },
      ],
    },
    { title: 'Staff', links: [{ title: 'Payroll', url: '/uPortal/p/payroll' }] },
  ],
};
const NAV = '<sidebar-nav link-data-url="/links.json"></sidebar-nav>';

const nav = (page: Page) => page.locator('sidebar-nav');
const topic = (page: Page, name: string) => nav(page).getByText(name, { exact: true });
const list = (page: Page, index: number) => nav(page).locator('ul').nth(index);
/** A closed topic can have its links in the page, in a list without a height. */
const height = async (page: Page, index: number) =>
  (await list(page, index).boundingBox())?.height ?? 0;

test.describe('sidebar-nav', () => {
  test('lists its topics closed, and opens each by itself', async ({ page, portal }) => {
    portal.on('GET', '/links.json', { json: LINKS });
    await portal.open({ html: NAV, bundle: 'sidebar-nav' });
    await expect(topic(page, 'Students')).toBeVisible();
    await expect(topic(page, 'Staff')).toBeVisible();
    expect(await height(page, 0)).toBe(0);
    await topic(page, 'Students').click();
    await expect.poll(() => height(page, 0)).toBeGreaterThan(40);
    expect(await height(page, 1)).toBe(0);
    await topic(page, 'Staff').click();
    await expect.poll(() => height(page, 1)).toBeGreaterThan(20);
    expect(await height(page, 0)).toBeGreaterThan(40);
    await topic(page, 'Students').click();
    await expect.poll(() => height(page, 0)).toBe(0);
  });

  test('links to where the data says, and sends no ID token', async ({ page, portal }) => {
    portal.on('GET', '/links.json', { json: LINKS });
    await portal.open({ html: NAV, bundle: 'sidebar-nav' });
    await topic(page, 'Students').click();
    const links = list(page, 0).getByRole('link');
    await expect(links).toHaveText(['Grades', 'Library']);
    await expect(links.last()).toHaveAttribute('href', 'https://library.example.edu/');
    await links.first().click();
    await expect(page).toHaveURL('/uPortal/p/grades');
    expect(portal.requestsTo(USER_INFO)).toHaveLength(0);
    expect(portal.requestsTo('/links.json')[0]!.headers()['authorization']).toBeUndefined();
  });

  test('shows no topics when the data cannot be read', async ({ page, portal }) => {
    portal.on('GET', '/links.json', { status: 500 });
    await portal.open({ html: NAV, bundle: 'sidebar-nav' });
    await expect.poll(() => portal.requestsTo('/links.json').length).toBe(1);
    await expect(nav(page).locator('ul')).toHaveCount(0);
  });
});
