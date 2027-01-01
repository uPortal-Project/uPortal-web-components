import type { Page } from '@playwright/test';
import { idToken, USER_INFO } from './support/portal';
import { expect, test } from './support/test';

const MENU = `<header style="background: #001c4d; padding: 1rem; display: flex">
    <user-profile-menu>
      <div slot="header">User Profile</div>
      <div class="list-group list-group-flush">
        <a href="/uPortal/p/account" class="list-group-item list-group-item-action">Manage Account</a>
        <a href="/uPortal/p/chat" class="list-group-item list-group-item-action">Chat</a>
      </div>
      <div slot="footer"><a href="/uPortal/Logout">Sign Out</a></div>
    </user-profile-menu>
  </header>
  <main style="padding-top: 320px"><p>Welcome</p></main>`;
const CLAIMS = { name: 'Sam Student', given_name: 'Sam', family_name: 'Student' };

const menu = (page: Page) => page.locator('user-profile-menu');
const trigger = (page: Page) => menu(page).getByRole('button');
const link = (page: Page, name: string) => menu(page).getByRole('link', { name });

test.describe('user-profile-menu', () => {
  test.beforeEach(({ portal }) => {
    portal.on('GET', USER_INFO, { body: idToken(CLAIMS) });
  });

  test('shows the name and initials of the user in the ID token', async ({ page, portal }) => {
    await portal.open({ html: MENU, bundle: 'user-profile-menu' });
    await expect(trigger(page)).toHaveAccessibleName(/Sam Student/);
    await expect(trigger(page).getByText('SS', { exact: true })).toBeVisible();
    await expect(trigger(page).locator('img')).toHaveCount(0);
    expect(portal.requestsTo(USER_INFO)).toHaveLength(1);
  });

  test('opens the slotted menu, and follows a link in it', async ({ page, portal }) => {
    await portal.open({ html: MENU, bundle: 'user-profile-menu' });
    await expect(trigger(page)).toHaveAccessibleName(/Sam Student/);
    await expect(link(page, 'Chat')).toBeHidden();
    await trigger(page).click();
    await expect(menu(page).getByText('User Profile').filter({ visible: true })).toBeVisible();
    await expect(link(page, 'Manage Account')).toBeVisible();
    await expect(link(page, 'Sign Out')).toHaveAttribute('href', '/uPortal/Logout');
    await trigger(page).click();
    await expect(link(page, 'Chat')).toBeHidden();
    await trigger(page).click();
    await link(page, 'Chat').click();
    await expect(page).toHaveURL('/uPortal/p/chat');
  });

  test('closes on a click elsewhere, and stays open on one inside', async ({ page, portal }) => {
    await portal.open({ html: MENU, bundle: 'user-profile-menu' });
    await expect(trigger(page)).toHaveAccessibleName(/Sam Student/);
    await trigger(page).click();
    await menu(page).getByText('User Profile').filter({ visible: true }).click();
    await expect(link(page, 'Chat')).toBeVisible();
    await page.getByText('Welcome').click();
    await expect(link(page, 'Chat')).toBeHidden();
  });

  test('shows the picture of the user, unless the page wants initials', async ({
    page,
    portal,
  }) => {
    portal.on('GET', USER_INFO, { body: idToken({ ...CLAIMS, image: '/people/sam.png' }) });
    await portal.open({
      html: `${MENU}<user-profile-menu id="initials" use-initials="true"></user-profile-menu>`,
      bundle: 'user-profile-menu',
    });
    await expect(menu(page).first().locator('img')).toHaveAttribute('src', '/people/sam.png');
    await expect(menu(page).last().getByText('SS', { exact: true })).toBeAttached();
    await expect(menu(page).last().locator('img')).toHaveCount(0);
  });

  test('can hide the name, but not from a screen reader', async ({ page, portal }) => {
    portal.on('GET', '/portal/userinfo', { body: idToken({ ...CLAIMS, name: 'Kim Teacher' }) });
    await portal.open({
      html: `<user-profile-menu use-name="false" oidc-url="/portal/userinfo"></user-profile-menu>`,
      bundle: 'user-profile-menu',
    });
    await expect(trigger(page)).toHaveAccessibleName(/Kim Teacher/);
    const box = await trigger(page).getByText('Kim Teacher').boundingBox();
    expect(box?.width).toBeLessThanOrEqual(1);
    expect(portal.requestsTo(USER_INFO)).toHaveLength(0);
  });

  test('takes its colors and sizes from CSS variables', async ({ page, portal }) => {
    await portal.open({
      html: MENU,
      bundle: 'user-profile-menu',
      css: `:root {
        --user-profile-fg-color: rgb(1, 2, 3);
        --user-profile-avatar-size: 40px;
        --user-profile-dropdown-width: 300px;
        --user-profile-dropdown-background: rgb(4, 5, 6);
        --user-profile-header-bg-color: rgb(7, 8, 9);
        --user-profile-header-fg-color: rgb(250, 251, 252);
        --user-profile-dropdown-item-bg-color: rgb(10, 11, 12);
        --user-profile-dropdown-item-fg-color: rgb(240, 241, 242);
      }`,
    });
    await expect(trigger(page)).toHaveCSS('color', 'rgb(1, 2, 3)');
    const avatar = await menu(page).locator('.avatar').boundingBox();
    expect([avatar?.width, avatar?.height]).toEqual([40, 40]);
    await trigger(page).click();
    const dropdown = menu(page).locator('.profile-dropdown');
    await expect(dropdown).toHaveCSS('width', '300px');
    await expect(dropdown).toHaveCSS('background-color', 'rgb(4, 5, 6)');
    const header = menu(page).locator('.profile-dropdown-header');
    await expect(header).toHaveCSS('background-color', 'rgb(7, 8, 9)');
    await expect(header).toHaveCSS('color', 'rgb(250, 251, 252)');
    await expect(link(page, 'Chat')).toHaveCSS('background-color', 'rgb(10, 11, 12)');
    await expect(link(page, 'Chat')).toHaveCSS('color', 'rgb(240, 241, 242)');
  });
});
