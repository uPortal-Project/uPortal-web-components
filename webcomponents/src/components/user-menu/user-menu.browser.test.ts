import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { userEvent } from 'vite-plus/test/browser';
import { axeViolations } from '../../test-support/axe';
import { FetchStub, text } from '../../test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../test-support/fixture';
import type { EyebrowUserInfo } from './eyebrow-user-info';
import './eyebrow-user-info';
import type { UserProfileMenu } from './user-profile-menu';
import './user-profile-menu';

const USER_INFO = '/uPortal/api/v5-1/userinfo';
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')}`;
const token = (claims: object) => {
  const bytes = new TextEncoder().encode(JSON.stringify(claims));
  return `h.${btoa(String.fromCharCode(...bytes))}.s`;
};
const answer = (claims: object) => new FetchStub().on('GET', USER_INFO, text(token(claims)));
const button = (element: Element) => element.shadowRoot!.querySelector('button')!;
const inside = (element: Element, selector: string) =>
  element.shadowRoot!.querySelector<HTMLElement>(selector);

afterEach(async () => {
  cleanupFixtures();
  // Elements share a request for the token that is under way
  await new Promise((resolve) => {
    setTimeout(resolve);
  });
});

describe('user-profile-menu', () => {
  const mount = (attributes = '', content = '<a href="/account">Account</a>') =>
    fixture<UserProfileMenu>(
      `<user-profile-menu style="background: #001c4d" ${attributes}>${content}</user-profile-menu>`,
    );

  it.each([
    [{ name: 'Zoë Lee', given_name: 'Zoë', family_name: 'Lee' }, 'Zoë Lee', 'ZL'],
    [{ name: 'Sam', given_name: ' 𝒮am' }, 'Sam', '𝒮'],
    [{ name: 'Guest' }, 'Guest', ''],
    [{ sub: 'guest' }, 'User menu', ''],
  ])('names the user of the token %j', async (claims, name, initials) => {
    answer(claims);
    const element = await mount();
    await vi.waitFor(() => {
      expect(button(element).innerText).toContain(name);
      expect(inside(element, '.fallback')!.textContent.trim()).toBe(initials);
    });
    expect(inside(element, '.fallback svg') === null).toBe(initials !== '');
  });

  it('opens its menu without a user, as when nobody is signed in', async () => {
    new FetchStub().on('GET', USER_INFO, text('', 401));
    const element = await mount();
    expect(button(element).textContent).toContain('User menu');
    button(element).click();
    await element.updateComplete;
    expect(element.querySelector('a')!.getClientRects()).toHaveLength(1);
    expect(await axeViolations(element)).toEqual([]);
  });

  it.each(['image', 'picture'])(
    'shows the %s of the token, or initials when it is broken',
    async (claim) => {
      answer({ name: 'Sam', given_name: 'Sam', [claim]: PICTURE });
      const element = await mount();
      await vi.waitFor(() => {
        expect(inside(element, 'img')?.getAttribute('src')).toBe(PICTURE);
      });
      inside(element, 'img')!.dispatchEvent(new Event('error'));
      await element.updateComplete;
      expect(inside(element, '.fallback')!.textContent).toBe('S');
      // Another user has another picture
      new FetchStub().on('GET', '/other', text(token({ name: 'Kim', picture: PICTURE })));
      element.oidcUrl = '/other';
      await vi.waitFor(() => {
        expect(inside(element, 'img')).not.toBeNull();
        expect(button(element).textContent).toContain('Kim');
      });
    },
  );

  it('has bars for the slots that the page fills, also later', async () => {
    answer({ name: 'Sam' });
    const element = await mount();
    button(element).click();
    await element.updateComplete;
    expect(inside(element, '.profile-dropdown-header')).toBeNull();
    element.insertAdjacentHTML('beforeend', '<p slot="header">Sam</p><p slot="footer">Out</p>');
    await vi.waitFor(() => {
      expect(inside(element, '.profile-dropdown-header')).not.toBeNull();
      expect(inside(element, '.profile-dropdown-footer')).not.toBeNull();
    });
  });
});

describe('user-profile-menu in a page', () => {
  const mount = async (css: string, claims: object = { name: 'Sam' }) => {
    answer(claims);
    const container = document.createElement('header');
    container.className = 'portal header';
    container.innerHTML = `<style>.portal.header a:not(.x) { color: #fff; text-decoration: underline }
      ${css}</style><user-profile-menu>
        <a href="/a" id="plain">Account</a>
        <button class="list-group-item list-group-item-action" id="item">Chat</button>
        <p slot="footer"><a href="/out" id="out">Out</a></p></user-profile-menu>`;
    document.body.append(container);
    const element = container.querySelector('user-profile-menu')!;
    await element.updateComplete;
    button(element).click();
    await element.updateComplete;
    const styleOf = (selector: string) => getComputedStyle(container.querySelector(selector)!);
    return { container, element, styleOf };
  };

  it('has links in its own colors in a header with white ones', async () => {
    const { container, element, styleOf } = await mount('');
    for (const id of ['#plain', '#out']) {
      expect(styleOf(id).color).toBe('rgb(73, 80, 87)');
      expect(styleOf(id).textDecorationLine).toBe('none');
    }
    expect(styleOf('#item').textAlign).toBe('start');
    expect(styleOf('#item').fontSize).toBe(getComputedStyle(inside(element, '#menu')!).fontSize);
    container.remove();
  });

  it('follows the CSS variables of the site', async () => {
    const { container, element, styleOf } = await mount(`.portal {
      --up-rem-scale: 2;
      --user-profile-menu-fg-color: rgb(1, 2, 3);
      --user-profile-trigger-bg-color-active: rgb(4, 5, 6);
      --user-profile-dropdown-right-position: 11px;
      --user-profile-dropdown-z-position: 77;
    }`);
    expect(styleOf('#plain').color).toBe('rgb(1, 2, 3)');
    expect(getComputedStyle(button(element)).backgroundColor).toBe('rgb(4, 5, 6)');
    const menu = getComputedStyle(inside(element, '#menu')!);
    expect([menu.right, menu.zIndex, menu.fontSize]).toEqual(['11px', '77', '32px']);
    container.remove();
  });

  it('prefers the picture of the claim image', async () => {
    const claims = { name: 'Sam', image: `${PICTURE}#1`, picture: `${PICTURE}#2` };
    const { container, element } = await mount('', claims);
    await vi.waitFor(() => {
      expect(inside(element, 'img')?.getAttribute('src')).toBe(`${PICTURE}#1`);
    });
    container.remove();
  });

  it('notices a slot that changes, also after it was away', async () => {
    const { container, element } = await mount('');
    element.remove();
    element.querySelector('p')!.slot = 'header';
    container.append(element);
    await vi.waitFor(() => {
      expect(inside(element, '.profile-dropdown-header')).not.toBeNull();
    });
    element.querySelector('p')!.slot = 'footer';
    await vi.waitFor(() => {
      expect(inside(element, '.profile-dropdown-header')).toBeNull();
      expect(inside(element, '.profile-dropdown-footer')).not.toBeNull();
    });
    container.remove();
  });
});

describe('eyebrow-user-info', () => {
  const mount = (attributes: string) =>
    fixture<EyebrowUserInfo>(
      `<eyebrow-user-info style="background: #2a5c1c" ${attributes}></eyebrow-user-info>`,
    );

  it('has a name without a user, and a person in place of a picture', async () => {
    const element = await mount('');
    expect(button(element).ariaLabel).toBe('User menu');
    expect(inside(element, '.avatar svg')).not.toBeNull();
    expect(await axeViolations(element)).toEqual([]);
  });

  it('shows a person for a broken picture, and tries another one', async () => {
    const element = await mount(`display-name="Sam" picture="${PICTURE}"`);
    inside(element, 'img')!.dispatchEvent(new Event('error'));
    await element.updateComplete;
    expect(inside(element, 'img')).toBeNull();
    element.picture = `${PICTURE}#2`;
    await element.updateComplete;
    expect(inside(element, 'img')).not.toBeNull();
  });

  it('leaves out links that are none', async () => {
    const script = 'javascript:alert(1)';
    const element = await mount(`display-name="Sam" more-link="${script}" logout-link="${script}"`);
    button(element).click();
    await element.updateComplete;
    expect(inside(element, '#menu')).not.toBeNull();
    expect(inside(element, 'a')).toBeNull();
  });

  it('closes on Escape and gives the focus back', async () => {
    const element = await mount('display-name="Sam" logout-link="/out" more-link="/me"');
    button(element).focus();
    await userEvent.keyboard('{Enter}{Tab}{Tab}');
    expect(element.shadowRoot!.activeElement!.textContent).toContain('Sign out');
    expect(await axeViolations(element)).toEqual([]);
    await userEvent.keyboard('{Escape}');
    expect(inside(element, '#menu')).toBeNull();
    expect(element.shadowRoot!.activeElement).toBe(button(element));
    // A closed menu leaves the focus alone
    const field = document.createElement('input');
    element.after(field);
    field.focus();
    await userEvent.keyboard('{Escape}');
    expect(document.activeElement).toBe(field);
  });

  it('stays open when what is around it gets the focus, and closes for the rest', async () => {
    const host = document.createElement('div');
    host.tabIndex = -1;
    document.body.append(host);
    const element = document.createElement('eyebrow-user-info');
    host.attachShadow({ mode: 'open' }).append(element);
    await element.updateComplete;
    const leaveTo = async (relatedTarget: EventTarget | null) => {
      element.dispatchEvent(new FocusEvent('focusout', { relatedTarget }));
      await element.updateComplete;
      return inside(element, '#menu') !== null;
    };
    button(element).click();
    await element.updateComplete;
    expect([await leaveTo(host), await leaveTo(null), await leaveTo(element)]).toEqual([
      true,
      true,
      true,
    ]);
    const other = document.createElement('a');
    host.after(other);
    expect(await leaveTo(other)).toBe(false);
    host.remove();
    other.remove();
  });

  it.each(['left', 'right'])('stays in the window at its %s edge', async (side) => {
    const element = await mount('display-name="Sam"');
    element.style.cssText = `position: fixed; top: 0; ${side}: -20px; width: 60px`;
    button(element).click();
    await element.updateComplete;
    const menu = () => inside(element, '#menu')!.getBoundingClientRect();
    expect(Math.round(side === 'left' ? menu().left : innerWidth - menu().right)).toBe(8);
    element.style[side === 'left' ? 'left' : 'right'] = '-200px';
    window.dispatchEvent(new Event('resize'));
    expect(Math.round(side === 'left' ? menu().left : innerWidth - menu().right)).toBe(8);
  });
});
