import { matchSorter } from 'match-sorter';
import { css, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { detailOf, fieldValue } from '../../lib/guards';
import { define } from '../../lib/define';
import * as icons from '../../lib/icons';
import { problemNotice, statusNotice } from '../../lib/notice';
import { choice, data, defaults, flag, text } from '../../lib/properties';
import { onResize } from '../../lib/resize';
import { portletLink, type Portlet } from '../../lib/registry';
import { styles } from '../../lib/styles';
import { ResourceController } from '../../state/resource-controller';
import {
  byMenuOrder,
  FAVORITES_URL,
  LAYOUT_URL,
  loadFavorites,
  loadPortlets,
  PORTAL_CONTEXT,
  REGISTRY_URL,
  USER_INFO_URL,
  withFavorite,
} from './esco-api';
import { keepCardFocus } from './card-focus';
import type { FavoriteCallback } from './esco-action-favorites';
import { EscoElement } from './esco-element';
import { categorySelect, selectArrow, selectStyles } from './select';
import {
  CARD_SIZES,
  isSmall,
  SCREEN_SIZES,
  screenSize,
  type CardSize,
  type ScreenSize,
} from './sizes';
import { catalog } from './texts';
import './esco-portlet-card';

const PROPERTIES = {
  hideTitle: flag('hide-title'),
  heading: text('heading'),
  backgroundColor: text('background-color', 'transparent'),
  contextApiUrl: text('context-api-url', PORTAL_CONTEXT),
  favoriteApiUrl: text('favorite-api-url', FAVORITES_URL),
  layoutApiUrl: text('layout-api-url', LAYOUT_URL),
  portletApiUrl: text('portlet-api-url', REGISTRY_URL),
  userInfoApiUrl: text('user-info-api-url', USER_INFO_URL),
  tokenOrigins: text('token-origins'),
  debug: flag('debug'),
  parentScreenSize: choice<ScreenSize>('parent-screen-size', SCREEN_SIZES, 'medium'),
  portletCardSize: choice<CardSize | 'auto'>('portlet-card-size', ['auto', ...CARD_SIZES], 'auto'),
  hideAction: flag('hide-action'),
  showFooterCategories: flag('show-footer-categories'),
  useExternalFilter: flag('use-external-filter', true),
  portletBackgroundIsDark: flag('portlet-background-is-dark'),
  cardHoverSrc: text('card-hover-src', 'none'),
  portlets: data<readonly Portlet[] | undefined>(undefined),
  favorites: data<readonly string[] | undefined>(undefined),
  isLoading: data(false),
  callAfterAction: data<FavoriteCallback | undefined>(undefined),
};

const NO_PORTLETS: readonly Portlet[] = [];
let grids = 0;

/** The portlets of a category that match a text, best match first. */
export function filterPortlets(
  portlets: readonly Portlet[],
  category: string,
  search: string,
): Portlet[] {
  const listed = portlets
    .filter(({ categories }) => category === '' || categories?.includes(category))
    .toSorted(byMenuOrder);
  return search === ''
    ? listed
    : matchSorter(listed, search, {
        keys: ['title', 'name', 'description'],
        threshold: matchSorter.rankings.ACRONYM,
      });
}

/**
 * `<esco-content-grid>`: cards for the portlets of a registry address, which the user can search,
 * filter by category and mark as favorites. A page can give it `portlets` and `favorites` instead.
 * Slots `header-left`, `header-right`, `preamble` and `footer`.
 */
export class EscoContentGrid extends EscoElement {
  static override properties = {
    ...EscoElement.properties,
    ...PROPERTIES,
    search: { state: true },
    category: { state: true },
    searchOpen: { state: true },
    width: { state: true },
  };

  declare hideTitle: boolean;
  /** The title, for a page that cannot fill the slot `header-left`. */
  declare heading: string;
  declare backgroundColor: string;
  declare contextApiUrl: string;
  declare favoriteApiUrl: string;
  declare layoutApiUrl: string;
  declare portletApiUrl: string;
  declare userInfoApiUrl: string;
  declare tokenOrigins: string;
  declare debug: boolean;
  declare parentScreenSize: ScreenSize;
  declare portletCardSize: CardSize | 'auto';
  declare hideAction: boolean;
  declare showFooterCategories: boolean;
  declare useExternalFilter: boolean;
  declare portletBackgroundIsDark: boolean;
  declare cardHoverSrc: string;
  declare portlets: readonly Portlet[] | undefined;
  declare favorites: readonly string[] | undefined;
  /** The page has not got the `portlets` yet, so there is no reason to say that there are none. */
  declare isLoading: boolean;
  declare callAfterAction: FavoriteCallback | undefined;
  declare private search: string;
  declare private category: string;
  /** On a narrow grid the search opens over the title. */
  declare private searchOpen: boolean;
  declare private width: number | undefined;

  readonly #portlets = new ResourceController(this, loadPortlets);
  readonly #favorites = new ResourceController(this, loadFavorites);
  readonly #id = `esco-content-grid-${++grids}`;
  #sentCategories = '[]';

  static override styles = [
    ...EscoElement.styles,
    selectStyles,
    css`
      select {
        background-image: ${unsafeCSS(selectArrow)};
      }

      :host {
        min-width: 250px;
      }

      .content > .title {
        position: relative;
        display: flex;
        flex-flow: row wrap;
        justify-content: space-between;
        padding: 0 20px;
        margin-bottom: 15px;
        text-transform: uppercase;
        border-radius: 5px;
        background-color: var(--grid-title-background, transparent);
      }

      .content {
        color: #000;
        border-radius: 5px;
        background-color: var(--grid-background, transparent);
      }

      h1,
      ::slotted(h1) {
        margin: 15px 0;
        font-size: 24px;
        font-weight: normal;
      }

      .filter {
        display: flex;
        flex-flow: row nowrap;
        width: 100%;
        max-width: 400px;
        height: 32px;
        margin: auto 0;
        font-size: 14px;
      }

      .filter input,
      .filter select {
        box-sizing: border-box;
        height: 100%;
        margin: 0;
        border: 1px solid #767676;
        box-shadow: 0 1px 4px 0 rgb(0 0 0 / 25%);
      }

      .filter input {
        width: 60%;
        padding: 0;
        padding-inline: 12px 4px;
        font: inherit;
        font-size: 16px;
        color: #212529;
        background: #fff;
        border-start-start-radius: 48px;
        border-end-start-radius: 48px;
      }

      .filter input::placeholder {
        font-style: italic;
        color: #666;
        opacity: 1;
      }

      .filter select {
        width: 40%;
        padding-block: 5px;
        padding-inline: 5px 24px;
        border-inline-start: none;
        border-start-end-radius: 48px;
        border-end-end-radius: 48px;
      }

      .filter :focus-visible {
        position: relative;
        z-index: 1;
      }

      .filter-toggle {
        display: none;
        flex: none;
        place-items: center;
        width: 36px;
        height: 36px;
        padding: 4px;
        color: #333;
        background: none;
        border: none;
        cursor: pointer;
      }

      .preamble {
        display: flex;
        flex-flow: row wrap;
        padding: 0 20px;
      }

      .flex-grid {
        display: flex;
        flex-flow: row wrap;
        justify-content: var(--content-grid-flex-grid-justify, center);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .flex-item {
        margin: var(--content-griditem-margin, 20px auto);
        padding: 0 2.5px;
      }

      :is(.small, .smaller) .filter {
        position: absolute;
        inset-block: 0;
        inset-inline-end: 15px;
        align-items: center;
        width: auto;
        max-width: none;
        height: auto;
      }

      :is(.small, .smaller) .filter-toggle {
        display: grid;
      }

      :is(.small, .smaller) .filter.opened {
        inset-inline-start: 15px;
        background: var(--grid-title-background, #fff);
      }

      :is(.small, .smaller) .filter.closed :is(input, select) {
        display: none;
      }

      :is(.small, .smaller) .filter :is(input, select) {
        height: 36px;
      }

      /* Room for the search button beside the title */
      :is(.small, .smaller) .title {
        padding-inline-end: 60px;
      }

      .smaller .title.searching {
        min-height: 80px;
      }

      .smaller .filter.opened {
        flex-flow: row wrap;
      }

      .smaller .filter.opened :is(input, select) {
        width: calc(100% - 40px);
        border: 1px solid #767676;
        border-radius: 4px;
      }

      .smaller .filter.opened .filter-toggle {
        order: 1;
      }

      .smaller .filter.opened select {
        order: 2;
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES), { search: '', category: '', searchOpen: false });
    keepCardFocus(this);
    onResize(this, () => {
      this.width = this.clientWidth;
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('gridNeedCategories', this.#onNeedCategories);
    window.addEventListener('gridCategoryFilter', this.#onCategoryFilter);
    window.addEventListener('gridFavoritesUpdated', this.#onFavoritesUpdated);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('gridNeedCategories', this.#onNeedCategories);
    window.removeEventListener('gridCategoryFilter', this.#onCategoryFilter);
    window.removeEventListener('gridFavoritesUpdated', this.#onFavoritesUpdated);
  }

  get #size(): ScreenSize {
    return this.width === undefined ? this.parentScreenSize : screenSize(this.width);
  }

  get #categories(): string[] {
    const portlets = this.portlets ?? this.#portlets.data ?? NO_PORTLETS;
    return [...new Set(portlets.flatMap(({ categories }) => categories ?? []))].toSorted((a, b) =>
      a.localeCompare(b),
    );
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    const { tokenOrigins } = this;
    const userInfoUrl = this.debug ? undefined : this.userInfoApiUrl;
    if (this.portlets === undefined) {
      this.#portlets.request({ url: this.portletApiUrl, userInfoUrl, tokenOrigins });
    }
    if (this.favorites === undefined && !this.hideAction) {
      this.#favorites.request({ url: this.layoutApiUrl, userInfoUrl, tokenOrigins });
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (JSON.stringify(this.#categories) !== this.#sentCategories) {
      this.#sendCategories();
    }
  }

  protected override render(): TemplateResult {
    const size = this.#size;
    const hasTitle = [...this.children].some((child) => child.slot === 'header-left');
    return html`<section
      class="content-grid parent-${this.parentScreenSize} ${size}"
      aria-label=${this.hideTitle || hasTitle ? nothing : this.heading || this.msg('services.title')}
      tabindex="-1"
      data-retry-focus
      ${styles({ 'background-color': this.backgroundColor })}
    >
      <div class="content">
        ${this.hideTitle ? nothing : this.#renderTitle(size)}
        <div class="preamble"><slot name="preamble"></slot></div>
        ${this.#renderCards(this.portletCardSize === 'auto' ? size : this.portletCardSize)}
        <slot name="footer">
          ${this.showFooterCategories ? this.#renderCategories('footer-categories') : nothing}
        </slot>
      </div>
    </section>`;
  }

  #renderTitle(size: ScreenSize): TemplateResult {
    const label = this.msg('services.filter');
    return html`<div class="title ${this.searchOpen ? 'searching' : ''}">
      <slot name="header-left"><h1>${this.heading || this.msg('services.title')}</h1></slot>
      <slot name="header-right">
        <div class="filter ${this.searchOpen ? 'opened' : 'closed'}">
          <input
            type="text"
            aria-label=${label}
            placeholder=${label}
            .value=${this.search}
            @input=${(event: Event) => {
              this.search = fieldValue(event);
            }}
          />
          ${this.#renderCategories('filter-categories')}
          ${
            isSmall(size)
              ? html`<button
                  type="button"
                  class="filter-toggle"
                  aria-label=${label}
                  aria-expanded=${this.searchOpen ? 'true' : 'false'}
                  @click=${this.#toggleSearch}
                >
                  ${this.searchOpen ? icons.close : icons.search}
                </button>`
              : nothing
          }
        </div>
      </slot>
    </div>`;
  }

  #renderCategories(className: string): TemplateResult {
    return categorySelect(className, this.#categories, this.category, (category) => {
      this.category = category;
    });
  }

  #renderCards(cardSize: CardSize): TemplateResult {
    const portlets = this.portlets ?? this.#portlets.data ?? NO_PORTLETS;
    const { problem } = this.#portlets;
    const isLoading =
      this.portlets === undefined && this.#portlets.data === undefined && problem === undefined;
    const shown = filterPortlets(portlets, this.category, this.search.trim());
    const favorites = this.favorites ?? this.#favorites.data ?? [];
    let status = '';
    if (isLoading) {
      status = catalog.text('status.loading');
    } else if (shown.length === 0 && problem === undefined && !this.isLoading) {
      status = this.msg(portlets.length === 0 ? 'services.empty' : 'services.noMatch');
    }
    return html`${statusNotice(status)}
      ${
        problem !== undefined && this.portlets === undefined
          ? problemNotice(catalog, problem, () => {
              this.#portlets.reload();
              this.#favorites.reload();
            })
          : nothing
      }
      <ul class="flex-grid" role="list">
        ${repeat(
          shown,
          ({ fname }) => fname,
          (portlet) =>
            html`<li class="flex-item portlet-card-${cardSize}">
              <esco-portlet-card
                .portletDesc=${portlet}
                .link=${portletLink(portlet, `${this.contextApiUrl}/p/`)}
                .size=${cardSize}
                .isFavorite=${favorites.includes(portlet.fname)}
                .hideAction=${this.hideAction}
                .callAfterAction=${this.#onFavoriteSaved}
                .favoriteApiUrl=${this.favoriteApiUrl}
                .userInfoApiUrl=${this.userInfoApiUrl}
                .tokenOrigins=${this.tokenOrigins}
                .backGroundIsDark=${this.portletBackgroundIsDark}
                .cardHoverSrc=${this.cardHoverSrc}
                .debug=${this.debug}
              ></esco-portlet-card>
            </li>`,
        )}
      </ul>`;
  }

  readonly #toggleSearch = async (): Promise<void> => {
    this.searchOpen = !this.searchOpen;
    await this.updateComplete;
    if (this.searchOpen) {
      this.renderRoot.querySelector<HTMLElement>('.filter input')?.focus();
    } else {
      // A filter that nobody sees would only seem to lose cards
      this.search = '';
      this.category = '';
    }
  };

  readonly #onFavoriteSaved = (fname: string, favorite: boolean): void => {
    window.dispatchEvent(
      new CustomEvent('gridFavoritesUpdated', { bubbles: true, detail: this.#id }),
    );
    if (this.callAfterAction) {
      this.callAfterAction(fname, favorite);
    } else if (this.favorites === undefined) {
      this.#favorites.change((favorites) => withFavorite(favorites, fname, favorite));
    }
  };

  /** Another element of the page changed the favorites. */
  readonly #onFavoritesUpdated = (event: Event): void => {
    if (detailOf(event) === this.#id) {
      return;
    }
    if (this.portlets === undefined) {
      this.#portlets.reload();
    }
    if (this.favorites === undefined) {
      this.#favorites.reload();
    }
  };

  readonly #onCategoryFilter = (event: Event): void => {
    const detail = detailOf(event);
    if (this.useExternalFilter) {
      this.category = typeof detail === 'string' ? detail : '';
    }
  };

  readonly #onNeedCategories = (): void => {
    this.#sendCategories();
  };

  /** Tells an `<esco-content-grid-filter>` on the page which categories there are. */
  #sendCategories(): void {
    const categories = this.#categories;
    this.#sentCategories = JSON.stringify(categories);
    if (this.useExternalFilter && categories.length > 0) {
      window.dispatchEvent(new CustomEvent('gridCategories', { detail: categories }));
    }
  }
}

define('esco-content-grid', EscoContentGrid);
