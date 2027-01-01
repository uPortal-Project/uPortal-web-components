import { css, html, LitElement, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import { Dropdown } from '../../lib/dropdown';
import * as icons from '../../lib/icons';
import { Catalog } from '../../lib/messages';
import { focusStyles, noticeStyles, problemNotice, statusNotice } from '../../lib/notice';
import { addPageStyles } from '../../lib/page-styles';
import { defaults, flag, number, restoreDefaults, text } from '../../lib/properties';
import { Slots } from '../../lib/slots';
import { styles } from '../../lib/styles';
import { STATUS_TEXTS } from '../../lib/status-texts';
import { ResourceController } from '../../state/resource-controller';
import { loadEntries, truncate, type WaffleEntry } from './waffle-api';

const PROPERTIES = {
  url: text('url', '/uPortal/api/v4-3/dlm/portletRegistry.json'),
  oidcUrl: text('oidc-url', '/uPortal/api/v5-1/userinfo'),
  tokenOrigins: text('token-origins'),
  contextPortletUrl: text('context-portlet-url', '/uPortal/p/'),
  buttonColor: text('button-color', '#fff'),
  buttonLabel: text('button-label'),
  menuBackgroundColor: text('menu-background-color', '#fff'),
  debug: flag('debug'),
  defaultIcon: text(
    'default-icon',
    '/ResourceServingWebapp/rs/tango/0.8.90/32x32/categories/applications-other.png',
  ),
  truncateLength: number('truncate-length', 50),
};

const catalog = new Catalog({
  en: { ...STATUS_TEXTS.en, label: 'Waffle Menu', empty: 'There are no applications here.' },
  fr: {
    ...STATUS_TEXTS.fr,
    label: 'Menu des applications',
    empty: 'Il n’y a pas d’application ici.',
  },
  es: { ...STATUS_TEXTS.es, label: 'Menú de aplicaciones', empty: 'No hay aplicaciones aquí.' },
});

/** Links that the page puts into the header or footer, in the menu's colors. */
// Outweighs the rules of a page header for its links, which are often white
const SLOTTED_LINKS = 'waffle-menu:not(#_) :is(a[slot], [slot] a):not(.btn)';
const PAGE_RULES = `
  ${SLOTTED_LINKS} {
    display: block;
    text-decoration: none;
    color: var(--waffle-menu-header-footer-link-color, #000);
  }

  ${SLOTTED_LINKS}:hover {
    color: var(--waffle-menu-header-footer-link-hover-color, #555);
    text-decoration: underline;
  }
`;

/**
 * `<waffle-menu>`: a button that opens a menu of applications, the portlets of a registry address.
 * Slots `header` and `footer` go above and below them.
 */
export class WaffleMenu extends LitElement {
  static override properties = PROPERTIES;

  declare url: string;
  declare oidcUrl: string;
  declare tokenOrigins: string;
  declare contextPortletUrl: string;
  declare buttonColor: string;
  declare buttonLabel: string;
  declare menuBackgroundColor: string;
  declare debug: boolean;
  declare defaultIcon: string;
  declare truncateLength: number;

  readonly #entries = new ResourceController(this, loadEntries);
  readonly #dropdown = new Dropdown(this);

  readonly #slots = new Slots(this);

  static override styles = [
    noticeStyles,
    focusStyles,
    css`
      /* A skin with a small root font, such as Respondr, sets --up-rem-scale to make up for it */
      :host {
        --waffle-rem: calc(1rem * var(--up-rem-scale, 1));
      }

      .waffle-menu-container {
        display: flex;
        margin-inline-start: auto;
        position: relative;
        line-height: 0;
      }

      .waffle-trigger {
        width: 25px;
        height: 25px;
        padding: 0;
        margin-inline-start: auto;
        background: transparent;
        border: 0 none;
        cursor: pointer;
      }

      .waffle-dropdown {
        position: absolute;
        top: 150%;
        inset-inline-end: 0;
        z-index: 1000;
        box-sizing: border-box;
        width: max(222px, 10 * var(--waffle-rem));
        max-width: calc(100vw - 16px);
        margin-top: 2px;
        font-size: var(--waffle-rem);
        line-height: 1.2;
        color: #212529;
        text-align: start;
        background-clip: padding-box;
        border: 1px solid rgb(0 0 0 / 5%);
        box-shadow: 0 0 4px rgb(0 0 0 / 25%);
      }

      ul {
        display: flex;
        flex-flow: row wrap;
        margin: 0;
        padding: 0;
        list-style: none;
        background-color: inherit;
      }

      .waffle-menu-item {
        flex: 0 0 46%;
        margin: 2%;
        padding: 4px 0;
        overflow-wrap: anywhere;
      }

      .waffle-menu-item:hover {
        box-shadow: 0 0 2px rgb(0 0 0 / 25%);
      }

      .waffle-menu-item a {
        display: block;
        padding: 5px;
        text-decoration: none;
      }

      .waffle-menu-item img {
        width: 60%;
        margin: 0 auto;
        display: block;
      }

      .waffle-menu-item span {
        display: block;
        color: #333;
        text-align: center;
        font-size: 80%;
        padding: 3px 0;
      }

      .waffle-dropdown-header,
      .waffle-dropdown-footer {
        padding: 1em;
        font-size: 1.2em;
        background-color: var(--waffle-menu-header-footer-bg-color, #eee);
      }

      .waffle-dropdown-header {
        border-bottom: 1px solid rgb(0 0 0 / 10%);
      }

      .waffle-dropdown-footer {
        border-top: 1px solid rgb(0 0 0 / 10%);
      }

      .waffle-triangle {
        position: absolute;
        top: 32px;
        inset-inline-end: 20px;
        z-index: 1001;
        border: 8.5px solid transparent;
        border-top-width: 0;
        filter: drop-shadow(0 -1px 0 rgb(0 0 0 / 25%));
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES));
  }

  override connectedCallback(): void {
    super.connectedCallback();
    addPageStyles(this, PAGE_RULES);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    restoreDefaults(this, changed);
    this.#entries.request({
      url: this.url,
      userInfoUrl: this.debug ? undefined : this.oidcUrl,
      tokenOrigins: this.tokenOrigins,
    });
  }

  protected override render(): TemplateResult {
    const { isOpen, toggle } = this.#dropdown;
    return html`<div class="waffle-menu-container">
      <button
        type="button"
        class="waffle-trigger"
        data-retry-focus
        aria-label=${this.buttonLabel || catalog.text('label')}
        aria-expanded=${isOpen ? 'true' : 'false'}
        aria-controls=${isOpen ? 'menu' : nothing}
        ${styles({ color: this.buttonColor })}
        @click=${toggle}
      >
        ${icons.grid}
      </button>
      ${isOpen ? this.#renderMenu() : nothing}
    </div>`;
  }

  #renderMenu(): TemplateResult {
    return html`<div
        class="waffle-triangle"
        ${styles({ 'border-bottom-color': this.menuBackgroundColor })}
      ></div>
      <div
        id="menu"
        class="waffle-dropdown"
        ${styles({ 'background-color': this.menuBackgroundColor })}
      >
        ${this.#renderSlot('header')} ${this.#renderEntries()} ${this.#renderSlot('footer')}
      </div>`;
  }

  /** A bar with the slotted content, left out when the page gives none. */
  #renderSlot(name: 'header' | 'footer') {
    return this.#slots.has(name)
      ? html`<div class="waffle-dropdown-${name}"><slot name=${name}></slot></div>`
      : nothing;
  }

  #renderEntries(): TemplateResult {
    const { data, problem } = this.#entries;
    const isEmpty = data?.length === 0;
    const isLoading = data === undefined && problem === undefined;
    return html`${statusNotice(
      isLoading ? catalog.text('status.loading') : isEmpty ? catalog.text('empty') : '',
    )}
    ${
      problem === undefined
        ? nothing
        : problemNotice(catalog, problem, () => {
            this.#entries.reload();
          })
    }
    ${
      data === undefined || isEmpty
        ? nothing
        : // Safari drops the list role of a list without markers
          html`<ul role="list">
            ${data.map((entry) => this.#renderEntry(entry))}
          </ul>`
    }`;
  }

  #renderEntry({ label, icon, link }: WaffleEntry): TemplateResult {
    const { href, target, rel } = link(this.contextPortletUrl);
    const shown = truncate(label, this.truncateLength);
    return html`<li class="waffle-menu-item">
      <a
        href=${href ?? nothing}
        target=${target}
        rel=${rel ?? nothing}
        title=${shown === label ? nothing : label}
      >
        <img src=${icon ?? this.defaultIcon} alt="" />
        <span>${shown}</span>
      </a>
    </li>`;
  }
}

define('waffle-menu', WaffleMenu);

declare global {
  interface HTMLElementTagNameMap {
    'waffle-menu': WaffleMenu;
  }
}
