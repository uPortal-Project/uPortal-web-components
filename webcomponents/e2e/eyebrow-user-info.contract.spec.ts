import type { Page } from '@playwright/test';
import { expect, test } from './support/test';

const eyebrow = (attributes = '') => `
  <header style="background: #2a5c1c; padding: 1rem; display: flex; justify-content: flex-end">
    <eyebrow-user-info display-name="Sam Student" picture="/people/sam.png"
      email="sam@example.edu" ${attributes}></eyebrow-user-info>
  </header>
  <main style="padding-top: 320px"><p>Welcome</p></main>`;

const info = (page: Page) => page.locator('eyebrow-user-info');
const name = (page: Page) => info(page).getByText('Sam Student').first();
const email = (page: Page) => info(page).getByText('sam@example.edu');

test.describe('eyebrow-user-info', () => {
  test('shows the user, and more of them on a click', async ({ page, portal }) => {
    await portal.open({ html: eyebrow(), bundle: 'eyebrow-user-info' });
    await expect(name(page)).toBeVisible();
    await expect(info(page).locator('img').first()).toHaveAttribute('src', '/people/sam.png');
    await expect(email(page)).toBeHidden();
    await name(page).click();
    await expect(email(page)).toBeVisible();
    await expect(info(page).locator('img')).toHaveCount(2);
    await expect(info(page).getByRole('link')).toHaveCount(0);
    await name(page).click();
    await expect(email(page)).toBeHidden();
  });

  test('closes on a click elsewhere, and stays open on one inside', async ({ page, portal }) => {
    await portal.open({ html: eyebrow(), bundle: 'eyebrow-user-info' });
    await name(page).click();
    await email(page).click();
    await expect(email(page)).toBeVisible();
    await page.getByText('Welcome').click();
    await expect(email(page)).toBeHidden();
  });

  test('links to the account and out of the portal', async ({ page, portal }) => {
    await portal.open({
      html: eyebrow('more-link="/uPortal/p/account" logout-link="/uPortal/Logout"'),
      bundle: 'eyebrow-user-info',
    });
    await name(page).click();
    await expect(info(page).getByTitle('See my account information')).toHaveAttribute(
      'href',
      '/uPortal/p/account',
    );
    await info(page).getByRole('link', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/uPortal/Logout');
  });

  test('takes its text color and the size of the picture from attributes', async ({
    page,
    portal,
  }) => {
    await portal.open({ html: eyebrow('avatar-size="48px"'), bundle: 'eyebrow-user-info' });
    await expect(name(page)).toHaveCSS('color', 'rgb(255, 255, 255)');
    const box = await info(page).locator('img').first().boundingBox();
    expect([box?.width, box?.height]).toEqual([48, 48]);
    await portal.open({ html: eyebrow('menu-is-dark="false"'), bundle: 'eyebrow-user-info' });
    await expect(name(page)).toHaveCSS('color', 'rgb(0, 0, 0)');
    const small = await info(page).locator('img').first().boundingBox();
    expect(small?.width).toBe(28);
  });

  test.describe('in French', () => {
    test.use({ locale: 'fr-FR' });

    test('has French texts', async ({ page, portal }) => {
      await portal.open({
        html: eyebrow('logout-link="/uPortal/Logout"'),
        bundle: 'eyebrow-user-info',
        lang: 'fr',
      });
      await name(page).click();
      await expect(info(page).getByRole('link', { name: 'Déconnexion' })).toBeVisible();
    });
  });

  test('follows attributes that the page changes', async ({ page, portal }) => {
    await portal.open({ html: eyebrow(), bundle: 'eyebrow-user-info' });
    await expect(name(page)).toBeVisible();
    await info(page).evaluate((element) => {
      element.setAttribute('display-name', 'Kim Teacher');
    });
    await expect(info(page).getByText('Kim Teacher').first()).toBeVisible();
  });
});
