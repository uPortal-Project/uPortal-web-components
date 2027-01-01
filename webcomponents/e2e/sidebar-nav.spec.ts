import { gate } from './support/portal';
import { axeViolations, expect, test } from './support/test';

const NAV = '<sidebar-nav link-data-url="/links.json"></sidebar-nav>';
const LINKS = {
  topics: [
    { title: 'Students', links: [{ title: 'Grades', url: '/uPortal/p/grades' }] },
    { title: 'Staff', links: [{ title: 'Payroll', url: '/uPortal/p/payroll' }] },
  ],
};

test('sidebar-nav is accessible while it loads, closed and open', async ({ page, portal }) => {
  const answer = gate();
  portal.on('GET', '/links.json', async () => {
    await answer.opened;
    return { json: LINKS };
  });
  await portal.open({ html: NAV, bundle: 'sidebar-nav' });
  await expect(page.getByRole('status')).toHaveText('Loading…');
  expect(await axeViolations(page, 'sidebar-nav')).toEqual([]);
  answer.open();
  const students = page.getByRole('navigation', { name: 'Links' }).getByRole('button', {
    name: 'Students',
  });
  await expect(students).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('link')).toHaveCount(0);
  expect(await axeViolations(page, 'sidebar-nav')).toEqual([]);
  await students.press('Enter');
  await expect(page.getByRole('link')).toHaveText(['Grades']);
  await page.waitForTimeout(400);
  expect(await axeViolations(page, 'sidebar-nav')).toEqual([]);
  await students.press('Space');
  await expect(page.getByRole('link')).toHaveCount(0);
});

test('sidebar-nav does not animate when the user wants less motion', async ({ page, portal }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  portal.on('GET', '/links.json', { json: LINKS });
  await portal.open({ html: NAV, bundle: 'sidebar-nav' });
  await page.getByRole('button', { name: 'Students' }).click();
  const running = await page
    .locator('sidebar-nav')
    .evaluate((element) => element.shadowRoot!.getAnimations().length);
  expect(running).toBe(0);
  await expect(page.getByRole('link', { name: 'Grades' })).toBeInViewport({ ratio: 1 });
});

test('sidebar-nav can try again after a failure', async ({ page, portal }) => {
  portal.on('GET', '/links.json', { status: 500 });
  await portal.open({ html: NAV, bundle: 'sidebar-nav' });
  await expect(page.getByRole('alert')).toContainText('This content could not be loaded.');
  expect(await axeViolations(page, 'sidebar-nav')).toEqual([]);
  portal.on('GET', '/links.json', { json: LINKS });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Students' })).toBeVisible();
});
