import type { LitElement } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { userEvent } from 'vite-plus/test/browser';
import { axeViolations } from '../../test-support/axe';
import { FetchStub, json, text } from '../../test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../test-support/fixture';
import { layoutOf, registryOf, tokenOf } from '../../test-support/registry-data';
import type { EscoActionFavorites } from './esco-action-favorites';
import type { EscoContentFavorites } from './esco-content-favorites';
import { filterPortlets, type EscoContentGrid } from './esco-content-grid';
import type { EscoContentMenu } from './esco-content-menu';
import type { EscoContentUser } from './esco-content-user';
import type { EscoEllipsis } from './esco-ellipsis';
import type { EscoHamburgerMenu } from './esco-hamburger-menu';
import type { EscoHeaderButtons } from './esco-header-buttons';
import type { EscoPortletCard } from './esco-portlet-card';
import './index';

const REGISTRY = '/uPortal/api/v4-3/dlm/portletRegistry.json';
const LAYOUT = '/uPortal/api/v4-3/dlm/layout.json';
const USER_INFO = '/uPortal/api/v5-1/userinfo';
const FAVORITES = '/uPortal/api/layout';

const mail = { id: 1, fname: 'mail', title: 'Mail', description: 'Read   and more' };
const map = { id: 2, fname: 'map', title: 'Map', parameters: { iconUrl: { value: '/m.png' } } };
let server: FetchStub;

beforeEach(() => {
  server = new FetchStub()
    .on('GET', USER_INFO, text(tokenOf({ name: 'Sam', ESCOSIREN: ['1'] })))
    .on('GET', REGISTRY, json(registryOf(mail, map)))
    .on('GET', LAYOUT, json(layoutOf('map')))
    .on('POST', FAVORITES, json({}));
});
afterEach(cleanupFixtures);

/** Every match in the element, also in the shadow roots of elements inside it. */
function all(element: LitElement, selector: string): HTMLElement[] {
  const found: HTMLElement[] = [];
  const search = (root: ParentNode) => {
    found.push(...root.querySelectorAll<HTMLElement>(selector));
    for (const child of root.querySelectorAll('*')) {
      if (child.shadowRoot) {
        search(child.shadowRoot);
      }
    }
  };
  search(element.renderRoot);
  return found;
}
const find = (element: LitElement, selector: string) => all(element, selector)[0];
const favoriteTitles = (element: LitElement) =>
  texts(find(element, 'esco-content-favorites') as EscoContentFavorites, '.portlet-card-title');
/** Every match in the grid of services inside a menu. */
const inGrid = (element: LitElement, selector: string) =>
  all(find(element, 'esco-content-grid') as EscoContentGrid, selector);
const texts = (element: LitElement, selector: string) =>
  all(element, selector).map(({ textContent }) => textContent.trim());

describe('esco-content-grid', () => {
  const mount = async (attributes = '') => {
    const element = await fixture<EscoContentGrid>(
      `<esco-content-grid ${attributes}></esco-content-grid>`,
    );
    await vi.waitFor(() => {
      expect(all(element, 'esco-portlet-card')).toHaveLength(2);
    });
    return element;
  };

  it('searches and filters', async () => {
    const element = await mount('show-footer-categories style="width: 900px"');
    await vi.waitFor(() => {
      expect(texts(element, '.portlet-card-title')).toEqual(['Mail', 'Map']);
    });
    await userEvent.fill(find(element, 'input')!, 'map');
    expect(texts(element, '.portlet-card-title')).toEqual(['Map']);
    await userEvent.fill(find(element, 'input')!, 'zzz');
    expect(texts(element, '[role=status]')).toEqual(['No service matches.']);
    await userEvent.fill(find(element, 'input')!, '');
    await userEvent.selectOptions(find(element, '.footer-categories')!, 'Tools');
    expect(texts(element, '.portlet-card-title')).toEqual(['Mail', 'Map']);
  });

  it('opens and closes its search when it is narrow', async () => {
    const element = await mount('style="width: 400px"');
    await vi.waitFor(
      () => {
        expect(find(element, '.filter-toggle')).toBeDefined();
      },
      // The size comes with a frame, and the first frames of some browsers take long
      { timeout: 10_000 },
    );
    await userEvent.click(find(element, '.filter-toggle')!);
    await vi.waitFor(() => {
      expect(element.shadowRoot?.activeElement?.tagName).toBe('INPUT');
    });
    await userEvent.click(find(element, '.filter-toggle')!);
    expect(find(element, '.filter')?.className).toBe('filter closed');
  });

  it('reads again when another element changes the favorites', async () => {
    const element = await mount();
    server.on('GET', LAYOUT, json(layoutOf('mail')));
    window.dispatchEvent(new CustomEvent('gridFavoritesUpdated', { detail: 'another' }));
    await vi.waitFor(() => {
      expect(find(element, '[data-fname=mail] button')?.ariaLabel).toBe('Remove from favorites');
      expect(server.requestsTo(REGISTRY)).toHaveLength(2);
    });
  });

  it('answers the filters of the page, unless it is told not to', async () => {
    const element = await mount('use-external-filter="false"');
    const categories = vi.fn();
    window.addEventListener('gridCategories', categories);
    window.dispatchEvent(new Event('gridNeedCategories'));
    window.dispatchEvent(new CustomEvent('gridCategoryFilter', { detail: 'None' }));
    await element.updateComplete;
    expect(categories).not.toHaveBeenCalled();
    expect(texts(element, '.portlet-card-title')).toHaveLength(2);

    element.useExternalFilter = true;
    window.dispatchEvent(new Event('gridNeedCategories'));
    expect(categories).toHaveBeenCalledOnce();
    window.dispatchEvent(new CustomEvent('gridCategoryFilter', { detail: 'None' }));
    await element.updateComplete;
    expect(texts(element, '.portlet-card-title')).toHaveLength(0);
    window.dispatchEvent(new CustomEvent('gridCategoryFilter'));
    await element.updateComplete;
    expect(texts(element, '.portlet-card-title')).toHaveLength(2);
    window.removeEventListener('gridCategories', categories);
  });

  it('tries again after a failure, and keeps the focus', async () => {
    server.on('GET', REGISTRY, text('', 500));
    const element = await fixture<EscoContentGrid>('<esco-content-grid></esco-content-grid>');
    await vi.waitFor(() => {
      expect(find(element, '.retry')).toBeDefined();
    });
    server.on('GET', REGISTRY, json(registryOf(map)));
    await userEvent.click(find(element, '.retry')!);
    expect(find(element, '.content-grid')?.matches(':focus')).toBe(true);
    await vi.waitFor(() => {
      expect(all(element, 'esco-portlet-card')).toHaveLength(1);
    });
  });

  it('leaves lists that the page gives to the page', async () => {
    const element = await mount();
    const toggled = vi.fn();
    Object.assign(element, { portlets: [mail], favorites: [], callAfterAction: toggled });
    await element.updateComplete;
    await vi.waitFor(() => {
      expect(find(element, '[data-fname=mail] button')?.ariaLabel).toBe('Add to favorites');
    });
    await userEvent.click(find(element, '[data-fname=mail] button')!);
    await vi.waitFor(() => {
      expect(toggled).toHaveBeenCalledExactlyOnceWith('mail', true);
    });
    const before = server.requestsTo(REGISTRY).length;
    element.callAfterAction = undefined;
    await element.updateComplete;
    window.dispatchEvent(new CustomEvent('gridFavoritesUpdated'));
    await userEvent.click(find(element, '[data-fname=mail] button')!);
    await vi.waitFor(() => {
      expect(server.requestsTo(FAVORITES)).toHaveLength(2);
    });
    expect(find(element, '[data-fname=mail] button')?.ariaLabel).toBe('Add to favorites');
    expect(server.requestsTo(REGISTRY)).toHaveLength(before);
  });

  it('goes back to a default that a script takes away', async () => {
    const element = await mount('context-api-url="/other"');
    element.contextApiUrl = undefined as unknown as string;
    await element.updateComplete;
    await vi.waitFor(() => {
      expect(find(element, 'a')?.getAttribute('href')).toBe('/uPortal/p/mail');
    });
  });

  it('sorts matches by how well they match', () => {
    const portlets = [
      { fname: 'a', title: 'Old campus map', categories: ['Tools'] },
      { fname: 'b', title: 'Map' },
    ];
    expect(filterPortlets(portlets, '', 'map').map(({ fname }) => fname)).toEqual(['b', 'a']);
    expect(filterPortlets(portlets, 'Tools', '').map(({ fname }) => fname)).toEqual(['a']);
  });

  it('works without the portal in debug mode', async () => {
    const element = await mount('debug');
    await userEvent.click(find(element, '[data-fname=mail] button')!);
    await vi.waitFor(() => {
      expect(find(element, '[data-fname=mail] button')?.ariaLabel).toBe('Remove from favorites');
    });
    expect(server.requestsTo(USER_INFO)).toHaveLength(0);
    expect(server.requestsTo(FAVORITES)).toHaveLength(0);
  });
});

describe('favorites that change while requests are under way', () => {
  const grid = (attributes = '') =>
    fixture<EscoContentGrid>(
      `<esco-content-grid style="width: 900px" ${attributes}></esco-content-grid>`,
    );
  const star = (element: LitElement, fname: string) =>
    find(element, `[data-fname="${fname}"] button`);
  const shown = async (element: LitElement, fname: string, label: string) => {
    await vi.waitFor(() => {
      expect(star(element, fname)?.ariaLabel).toBe(label);
    });
  };

  it('works when the layout cannot be read', async () => {
    server.on('GET', LAYOUT, text('', 500));
    const element = await grid();
    await shown(element, 'mail', 'Add to favorites');
    await userEvent.click(star(element, 'mail')!);
    await shown(element, 'mail', 'Remove from favorites');
  });

  it('saves a star whose card the search has hidden meanwhile', async () => {
    let answer = () => {};
    server.on(
      'POST',
      FAVORITES,
      () =>
        new Promise((resolve) => {
          answer = () => {
            resolve(json({}));
          };
        }),
    );
    const element = await grid();
    await shown(element, 'mail', 'Add to favorites');
    await userEvent.click(star(element, 'mail')!);
    await userEvent.fill(find(element, 'input')!, 'map');
    expect(star(element, 'mail')).toBeUndefined();
    await vi.waitFor(() => {
      expect(server.requestsTo(FAVORITES)).toHaveLength(1);
    });
    // The card that comes back is another one, and does not start a second save
    await userEvent.fill(find(element, 'input')!, '');
    await userEvent.click(star(element, 'mail')!);
    answer();
    await shown(element, 'mail', 'Remove from favorites');
    expect(server.requestsTo(FAVORITES)).toHaveLength(1);
  });

  it('saves once when the element moves meanwhile', async () => {
    const element = await grid();
    await shown(element, 'mail', 'Add to favorites');
    star(element, 'mail')!.click();
    document.body.append(element);
    await shown(element, 'mail', 'Remove from favorites');
    expect(server.requestsTo(FAVORITES)).toHaveLength(1);
    element.remove();
  });

  it('keeps the focus in the favorites when one is removed', async () => {
    server.on('GET', LAYOUT, json(layoutOf('map', 'mail')));
    for (const slider of [true, false]) {
      // oxlint-disable no-await-in-loop -- the user removes one after the other
      const element = await fixture<EscoContentMenu>(
        `<esco-content-menu hide-action-mode="never" show-favorites-in-slider="${slider}"></esco-content-menu>`,
      );
      const favorites = find(element, 'esco-content-favorites') as EscoContentFavorites;
      await vi.waitFor(() => {
        expect(star(favorites, 'map')).toBeDefined();
      });
      star(favorites, 'map')!.focus();
      await userEvent.keyboard('{Enter}');
      await vi.waitFor(() => {
        expect(star(favorites, 'map')).toBeUndefined();
        expect(star(favorites, 'mail')?.matches(':focus')).toBe(true);
      });
      await userEvent.keyboard('{Enter}');
      await vi.waitFor(() => {
        expect(find(favorites, 'h1')?.matches(':focus')).toBe(true);
      });
      // oxlint-enable no-await-in-loop
    }
  });
});

describe('the messages attribute', () => {
  it('replaces texts everywhere, and refuses what is not a list of them', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const other = await fixture<EscoContentGrid>(
      '<esco-content-grid-filter></esco-content-grid-filter>',
    );
    await fixture(
      `<esco-content-grid-filter messages='${JSON.stringify([{ locales: ['en'], messages: { message: { filter: { selectOption: 'Everything' } } } }])}'></esco-content-grid-filter>`,
    );
    await other.updateComplete;
    expect(texts(other, 'option')).toEqual(['Everything']);
    expect(error).not.toHaveBeenCalled();
    for (const messages of ['{', '{}', '[{"locales": ["en"]}]', '[{"messages": {}}]', '[1]']) {
      other.setAttribute('messages', messages);
      // oxlint-disable-next-line no-await-in-loop -- one value after the other
      await other.updateComplete;
    }
    expect(error).toHaveBeenCalledTimes(5);
    other.messages = [
      { locales: ['en'], messages: { message: { filter: { selectOption: 'All categories' } } } },
    ];
    await other.updateComplete;
    expect(texts(other, 'option')).toEqual(['All categories']);
    error.mockRestore();
  });
});

describe('esco-content-grid-filter', () => {
  it('lists the categories of the page and tells the chosen one', async () => {
    const element = await fixture<EscoContentGrid>(
      '<esco-content-grid-filter></esco-content-grid-filter>',
    );
    window.dispatchEvent(new CustomEvent('gridCategories', { detail: ['A', 1, 'B'] }));
    await element.updateComplete;
    expect(texts(element, 'option')).toEqual(['All categories', 'A', 'B']);
    const chosen = new Promise((resolve) => {
      window.addEventListener(
        'gridCategoryFilter',
        (event) => {
          resolve((event as CustomEvent).detail);
        },
        { once: true },
      );
    });
    await userEvent.selectOptions(find(element, 'select')!, 'B');
    expect(await chosen).toBe('B');
    expect(await axeViolations(element)).toEqual([]);
  });
});

describe('esco-portlet-card', () => {
  const mount = async (properties: Partial<EscoPortletCard>) => {
    const element = await fixture<EscoPortletCard>('<esco-portlet-card></esco-portlet-card>');
    expect(element.renderRoot.childElementCount).toBe(0);
    Object.assign(element, properties);
    await element.updateComplete;
    return element;
  };

  it('has a class for each thing a site can style', async () => {
    const element = await mount({
      portletDesc: { ...mail, categories: ['Daily Tools'] },
      size: 'small',
      hideAction: true,
      backGroundIsDark: true,
    });
    expect(find(element, '.portlet-card')?.className).toBe(
      'portlet-card small-card background-dark hide-action',
    );
    expect(find(element, 'esco-action-favorites')).toBeUndefined();
  });

  it('saves a favorite by itself', async () => {
    const element = await mount({ portletDesc: { ...mail, id: undefined } });
    const saved = vi.fn();
    find(element, 'esco-action-favorites')?.addEventListener('is-favorite', saved);
    await userEvent.click(find(element, '.favorite-button')!);
    await vi.waitFor(() => {
      expect(saved).toHaveBeenCalledOnce();
    });
  });

  it.each([
    ['title', 'Mail'],
    ['desc', 'Read and more'],
    ['none', null],
  ])('shows on hover: %s', async (cardHoverSrc, expected) => {
    const element = await mount({ portletDesc: mail, cardHoverSrc });
    expect(find(element, '.portlet-card')?.getAttribute('title')).toBe(expected);
  });

  it('is one link beside the star, also when a site hides the title', async () => {
    const element = await mount({
      portletDesc: { ...mail, title: 'A long title '.repeat(20) },
      link: { href: '/p/mail', target: '_self', rel: undefined },
    });
    expect(find(element, 'a')!.textContent).toContain('A long title');
    expect(find(element, '.portlet-card-title')!.offsetHeight).toBeLessThan(90);
    element.style.setProperty('--content-gridcard-title-display', 'none');
    element.requestUpdate();
    await element.updateComplete;
    const link = find(element, '[data-fname] > a')!;
    expect(link.ariaLabel).toContain('A long title');
    expect(link.offsetHeight).toBeGreaterThan(100);
    element.style.removeProperty('--content-gridcard-title-display');
    element.link = { href: 'data:text/plain,x', target: '_self', rel: undefined };
    await element.updateComplete;
    expect(find(element, 'a')).toBeUndefined();
  });

  it('shows the hover text of a portlet without a description as empty', async () => {
    const element = await mount({ portletDesc: map, cardHoverSrc: 'description' });
    expect(find(element, '.portlet-card')?.title).toBe('');
  });
});

describe('esco-ellipsis', () => {
  const long = 'One two three four five six seven eight nine ten';

  it('cuts a text to its lines, and shows it whole when there is room', async () => {
    const element = await fixture<EscoEllipsis>(
      `<esco-ellipsis style="width: 90px; font: 16px monospace" line-clamp="2" line-height="20px" end-char=", " end-html="<b>more</b>" message="${long}"></esco-ellipsis>`,
    );
    const shown = find(element, '.shown')!;
    await vi.waitFor(() => {
      expect(shown.textContent).toMatch(/^One.* more$/);
    });
    expect(shown.offsetHeight).toBe(40);
    expect(find(element, '.visually-hidden')?.textContent).toBe(long);
    element.style.width = '800px';
    await vi.waitFor(() => {
      expect(shown.textContent).toBe(long);
    });
    expect(shown.hasAttribute('aria-hidden')).toBe(false);
  });

  it('takes the height of its parent, and a line height that is not a number as 22px', async () => {
    const element = await fixture<EscoEllipsis>(
      `<esco-ellipsis style="width: 90px; height: 45px" line-height="normal" message="${long}"></esco-ellipsis>`,
    );
    const shown = find(element, '.shown')!;
    await vi.waitFor(() => {
      expect(shown.offsetHeight).toBe(44);
    });
    // The browser cuts it, so the whole text is there
    expect(shown.textContent).toBe(long);
    expect(find(element, '.visually-hidden')?.textContent).toBe('');
  });
});

describe('esco-content-favorites', () => {
  const mount = async (attributes: string, count: number) => {
    const element = await fixture<EscoContentFavorites>(
      `<esco-content-favorites style="width: 500px; background: #333" ${attributes}></esco-content-favorites>`,
    );
    const portlets = Array.from({ length: count }, (_, index) => ({
      fname: `f${index}`,
      title: `Favorite ${index}`,
    }));
    Object.assign(element, {
      portlets,
      favorites: ['gone', ...portlets.map(({ fname }) => fname)].toReversed(),
    });
    await element.updateComplete;
    return element;
  };

  it('scrolls a row that does not fit, one favorite at a time', async () => {
    const element = await mount('', 8);
    await vi.waitFor(() => {
      expect(find(element, '.swiper-button-prev')?.ariaDisabled).toBe('true');
    });
    expect(texts(element, '.portlet-card-title')[0]).toBe('Favorite 7');
    const row = find(element, '.swiper-container')!;
    await userEvent.click(find(element, '.swiper-button-next')!);
    await vi.waitFor(() => {
      expect(row.scrollLeft).toBeGreaterThan(90);
    });
    await userEvent.click(find(element, '.swiper-button-prev')!);
    await vi.waitFor(() => {
      // The row has a space of 4 pixels before the first favorite
      expect(row.scrollLeft).toBeLessThanOrEqual(4);
      expect(find(element, '.swiper-button-prev')?.ariaDisabled).toBe('true');
    });
    expect(await axeViolations(element)).toEqual([]);
  });

  it('still follows the mouse after it moved in the page', async () => {
    const element = await mount('', 8);
    await vi.waitFor(() => {
      expect(find(element, '.swiper-button-next')).toBeDefined();
    });
    element.parentElement!.append(element);
    await vi.waitFor(() => {
      const row = find(element, '.swiper-container')!;
      row.scrollLeft = 200;
      expect(find(element, '.swiper-button-prev')?.ariaDisabled).toBe('false');
    });
  });

  it('has no buttons for a row that fits, and none as a grid', async () => {
    const row = await mount('portlet-card-size="small"', 2);
    expect(find(row, '.swiper-button-next')).toBeUndefined();
    const grid = await mount('use-swipper="false"', 8);
    await vi.waitFor(() => {
      expect(inGrid(grid, '.portlet-card')).toHaveLength(8);
    });
    expect(server.requests).toHaveLength(0);
  });
});

describe('esco-action-favorites', () => {
  it('works by itself, and once at a time', async () => {
    const element = await fixture<EscoActionFavorites>(
      '<esco-action-favorites chan-id="3" fname="map" is-favorite></esco-action-favorites>',
    );
    const saved = vi.fn();
    element.addEventListener('is-favorite', saved);
    element.focus();
    expect(find(element, 'button')?.matches(':focus')).toBe(true);
    find(element, 'button')!.click();
    find(element, 'button')!.click();
    await vi.waitFor(() => {
      expect(saved).toHaveBeenCalledOnce();
    });
    expect(server.requestsTo(FAVORITES).map(({ url }) => url)).toEqual([
      `${FAVORITES}?action=removeFavorite&channelId=3`,
    ]);
  });
});

describe('esco-header-buttons', () => {
  it('has a button that does nothing by itself, and no link that is not one', async () => {
    const element = await fixture<EscoHeaderButtons>(
      '<esco-header-buttons style="background: #333" sign-out-url="javascript:void 0"></esco-header-buttons>',
    );
    await userEvent.click(find(element, 'button')!);
    expect(find(element, 'a')?.hasAttribute('href')).toBe(false);
    element.signOutUrl = '/bye';
    await element.updateComplete;
    expect(find(element, 'a')?.getAttribute('href')).toBe('/bye');
    expect(await axeViolations(element)).toEqual([]);
  });
});

describe('esco-content-user', () => {
  it('shows what it knows about the user', async () => {
    const element = await fixture<EscoContentUser>(
      '<esco-content-user parent-screen-size="small" force-org-logo="/logo.png" user-info-portlet-url="/me"></esco-content-user>',
    );
    expect(find(element, '.content-user')?.style.backgroundImage).toContain('url("/logo.png")');
    expect(find(element, '.user-avatar a svg')).toBeDefined();
    element.otherOrgs = [{}, {}];
    element.userInfo = { name: 'Sam', picture: '/sam.png' };
    await element.updateComplete;
    expect(find(element, '.user-avatar img')?.getAttribute('src')).toBe('/sam.png');
    expect(find(element, '.other-orgs')?.getAttribute('href')).toBe('/uPortal/p/switchStruct/');
    element.switchOrgPortletUrl = '';
    await element.updateComplete;
    expect(find(element, '.other-orgs')).toBeUndefined();
    expect(await axeViolations(element)).toEqual([]);
  });

  it('has no picture to show without a logo', async () => {
    const element = await fixture<EscoContentUser>('<esco-content-user></esco-content-user>');
    expect(find(element, 'img')).toBeUndefined();
    expect(find(element, '.user-avatar a')).toBeUndefined();
  });
});

describe('esco-content-menu', () => {
  const mount = async (attributes = '') => {
    const element = await fixture<EscoContentMenu>(
      `<esco-content-menu ${attributes}></esco-content-menu>`,
    );
    await vi.waitFor(() => {
      expect(find(element, '.spinner')).toBeUndefined();
    });
    return element;
  };

  it('moves a portlet between the favorites and the services', async () => {
    const element = await mount('hide-action-mode="never" organization-api-url="/none"');
    await vi.waitFor(() => {
      expect(favoriteTitles(element)).toEqual(['Map']);
    });
    const favorites = find(element, 'esco-content-favorites') as EscoContentFavorites;
    await userEvent.click(find(favorites, '[data-fname=map] button')!);
    await vi.waitFor(() => {
      expect(favoriteTitles(element)).toEqual([]);
    });
  });

  it.each([
    ['auto', 400, 0],
    ['auto', 1000, 2],
    ['always', 1000, 0],
  ])('hides the stars in mode %s at %ipx: %i', async (mode, width, stars) => {
    const element = await mount(`hide-action-mode="${mode}" style="width: ${width}px"`);
    await vi.waitFor(() => {
      expect(inGrid(element, '.portlet-card')).toHaveLength(2);
      expect(inGrid(element, '.favorite-button')).toHaveLength(stars);
    });
  });

  it('tries everything again after a failure', async () => {
    server.on('GET', USER_INFO, text('', 401));
    const element = await mount();
    server.on('GET', USER_INFO, text(tokenOf({ name: 'Sam' })));
    await userEvent.click(find(element, '.retry')!);
    await vi.waitFor(() => {
      expect(texts(element, '.user-name')).toEqual(['Sam']);
      expect(inGrid(element, '.portlet-card')).toHaveLength(2);
    });
  });

  it('hides the element around it only when it has an id', async () => {
    const element = await mount('default-org-logo="/logo.png"');
    const closed = vi.fn();
    element.callOnClose = closed;
    await element.updateComplete;
    await userEvent.click(find(element, '.content-menu-close')!);
    expect(closed).toHaveBeenCalledOnce();
    expect(element.parentElement?.style.display).toBe('');
    element.id = 'menu';
    await userEvent.click(find(element, '.content-menu-close')!);
    expect(element.parentElement?.style.display).toBe('none');
    expect(element.isHidden).toBe(true);
  });
});

describe('esco-hamburger-menu', () => {
  it('shows content that came while it was not on the page', async () => {
    const element = await fixture<EscoHamburgerMenu>('<esco-hamburger-menu></esco-hamburger-menu>');
    const { parentElement: parent } = element;
    element.remove();
    element.innerHTML = '<p slot="menu-content">Ours</p>';
    parent!.append(element);
    element.renderRoot.querySelector('button')!.click();
    await vi.waitFor(() => {
      expect(element.querySelector('p')!.getClientRects()).toHaveLength(1);
    });
    expect(element.renderRoot.querySelector('esco-content-menu')).toBeNull();
  });

  it('stops the page from scrolling while it is open', async () => {
    const page = document.documentElement.style;
    page.overflowY = 'scroll';
    const element = await fixture<EscoHamburgerMenu>(
      '<esco-hamburger-menu style="background: #333"></esco-hamburger-menu>',
    );
    await userEvent.click(find(element, '.content-menu-toggle')!);
    expect(page.overflowY).toBe('hidden');
    await userEvent.click(find(element, '.content-menu-close')!);
    await vi.waitFor(() => {
      expect(page.overflowY).toBe('scroll');
    });
    await userEvent.click(find(element, '.content-menu-toggle')!);
    element.remove();
    expect(page.overflowY).toBe('scroll');
    page.overflowY = '';
  });

  it('can be opened again after it moved while it was open', async () => {
    const element = await fixture<EscoHamburgerMenu>('<esco-hamburger-menu></esco-hamburger-menu>');
    await userEvent.click(find(element, '.content-menu-toggle')!);
    element.parentElement!.append(element);
    await element.updateComplete;
    const dialog = find(element, 'dialog')!;
    expect(dialog.hasAttribute('open')).toBe(false);
    await userEvent.click(find(element, '.content-menu-toggle')!);
    expect(dialog.matches(':modal')).toBe(true);
  });

  it('shows content that the page adds while it is open', async () => {
    const element = await fixture<EscoHamburgerMenu>('<esco-hamburger-menu></esco-hamburger-menu>');
    await userEvent.click(find(element, '.content-menu-toggle')!);
    const content = document.createElement('p');
    content.slot = 'menu-content';
    content.textContent = 'Ours';
    element.append(content);
    await vi.waitFor(() => {
      expect(content.offsetHeight).toBeGreaterThan(0);
    });
  });

  it('has a close button around the content of the page', async () => {
    const element = await fixture<EscoHamburgerMenu>(
      '<esco-hamburger-menu><p slot="menu-content">Ours</p></esco-hamburger-menu>',
    );
    await userEvent.click(find(element, '.content-menu-toggle')!);
    expect(find(element, 'dialog')?.hasAttribute('open')).toBe(true);
    await userEvent.click(find(element, '.content-menu-close')!);
    await vi.waitFor(() => {
      expect(find(element, 'dialog')?.hasAttribute('open')).toBe(false);
    });
    expect(server.requests).toHaveLength(0);
  });
});
