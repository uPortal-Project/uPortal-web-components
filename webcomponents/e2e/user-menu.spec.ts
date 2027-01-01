import type { Page } from '@playwright/test';
import { gate, idToken, USER_INFO } from './support/portal';
import { axeViolations, expect, test } from './support/test';

const PROFILE = `<header style="background: #001c4d; padding: 1rem; display: flex; justify-content: flex-end">
    <user-profile-menu>
      <div slot="header">User Profile</div>
      <div class="list-group">
        <a href="/uPortal/p/account" class="list-group-item list-group-item-action">Account</a>
        <a href="/uPortal/p/chat" class="list-group-item list-group-item-action">Chat</a>
      </div>
      <a slot="footer" href="/uPortal/Logout">Sign Out</a>
    </user-profile-menu>
  </header>
  <main><a href="/uPortal/p/news">News</a></main>`;
const EYEBROW = `<header style="background: #2a5c1c; padding: 1rem; display: flex; justify-content: flex-end">
    <eyebrow-user-info display-name="Sam Student" picture="/people/sam.png" email="sam@example.edu"
      more-link="/uPortal/p/account" logout-link="/uPortal/Logout"></eyebrow-user-info>
  </header>
  <main><a href="/uPortal/p/news">News</a></main>`;

const trigger = (page: Page) => page.getByRole('button', { name: 'Sam Student' });

test.beforeEach(({ portal }) => {
  portal.on('GET', USER_INFO, {
    body: idToken({ name: 'Sam Student', given_name: 'Sam', family_name: 'Student' }),
  });
});

for (const [name, html, stops] of [
  ['user-profile-menu', PROFILE, ['Account', 'Chat', 'Sign Out']],
  ['eyebrow-user-info', EYEBROW, ['See my account information', 'Sign out']],
] as const) {
  test(`${name} is accessible closed and open`, async ({ page, portal }) => {
    // axe would measure the colors of a menu that is fading in
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await portal.open({ html, bundle: name });
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false');
    expect(await axeViolations(page, name)).toEqual([]);
    await trigger(page).click();
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('link', { name: stops[0] })).toBeVisible();
    expect(await axeViolations(page, name)).toEqual([]);
  });

  test(`${name} moves the focus through its links, and closes behind it`, async ({
    page,
    portal,
    browserName,
  }) => {
    test.skip(browserName === 'webkit', 'Safari skips links by default');
    await portal.open({ html, bundle: name });
    await trigger(page).focus();
    await page.keyboard.press('Enter');
    for (const stop of stops) {
      await page.keyboard.press('Tab');
      await expect(page.getByRole('link', { name: stop })).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'News' })).toBeFocused();
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false');
    await trigger(page).press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger(page)).toBeFocused();
  });

  test(`${name} stays in a narrow right-to-left window`, async ({ page, portal }) => {
    await page.setViewportSize({ width: 320, height: 600 });
    await portal.open({ html: `<div dir="rtl">${html}</div>`, bundle: name });
    await trigger(page).click();
    const box = (await page.locator(name).locator('#menu').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  });
}

test('user-profile-menu works before and without an answer of the portal', async ({
  page,
  portal,
}) => {
  const answer = gate();
  portal.on('GET', USER_INFO, async () => {
    await answer.opened;
    return { status: 401 };
  });
  await portal.open({ html: PROFILE, bundle: 'user-profile-menu' });
  const button = page.getByRole('button', { name: 'User menu' });
  await button.click();
  await expect(page.getByRole('link', { name: 'Sign Out' })).toBeVisible();
  answer.open();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: 'Sign Out' })).toBeVisible();
});

test('user-profile-menu sends the ID token nowhere', async ({ page, portal }) => {
  await portal.open({ html: PROFILE, bundle: 'user-profile-menu' });
  await expect(trigger(page)).toBeVisible();
  const [request] = portal.requestsTo(USER_INFO);
  expect(await request!.headerValue('authorization')).toBeNull();
});
