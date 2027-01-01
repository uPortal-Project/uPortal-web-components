import { css, html, LitElement, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import { Dropdown } from '../../lib/dropdown';
import * as icons from '../../lib/icons';
import { Catalog } from '../../lib/messages';
import { focusStyles } from '../../lib/notice';
import { addPageStyles } from '../../lib/page-styles';
import { defaults, flag, restoreDefaults, text } from '../../lib/properties';
import { Slots } from '../../lib/slots';
import { ResourceController } from '../../state/resource-controller';
import { loadUser } from './user-api';

const PROPERTIES = {
  oidcUrl: text('oidc-url', '/uPortal/api/v5-1/userinfo'),
  useInitials: flag('use-initials'),
  useName: flag('use-name', true),
};

const catalog = new Catalog({
  en: { menu: 'User menu' },
  fr: { menu: 'Menu utilisateur' },
  es: { menu: 'Menú de usuario' },
});

/** Outweighs the rules of a page header for its links, which are often white. */
const MENU = 'user-profile-menu:not(#_)';
/** Links that the page puts into the menu as a Bootstrap list. It may have no Bootstrap of its own. */
const ITEM = `${MENU} .list-group-item`;
const PAGE_RULES = `
  ${MENU} a:not(.btn, .list-group-item) {
    color: var(--user-profile-menu-fg-color, #495057);
    text-decoration: none;
  }

  ${MENU} .list-group {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
  }

  ${ITEM} {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    font: inherit;
    text-align: inherit;
    padding: 0.75em 1.25em;
    color: var(--user-profile-dropdown-item-fg-color, #000);
    background-color: var(--user-profile-dropdown-item-bg-color, #fff);
    border: solid rgb(0 0 0 / 12.5%);
    border-width: 0 0 1px;
    border-radius: 0;
  }

  ${ITEM}.d-flex {
    display: flex;
    justify-content: space-between;
  }

  ${ITEM}-action:is(:hover, :focus) {
    color: var(--user-profile-dropdown-item-fg-color-hover, #000);
    background-color: var(--user-profile-dropdown-item-bg-color-hover, #fff);
    text-decoration: underline;
  }
`;

/**
 * `<user-profile-menu>`: a button with the user's picture and name that opens a menu of the page's
 * own content. Slots `header` and `footer` go above and below it.
 */
export class UserProfileMenu extends LitElement {
  static override properties = { ...PROPERTIES, hasBrokenPicture: { state: true } };

  declare oidcUrl: string;
  declare useInitials: boolean;
  declare useName: boolean;
  declare private hasBrokenPicture: boolean;

  readonly #user = new ResourceController(this, loadUser);
  readonly #dropdown = new Dropdown(this);
  readonly #slots = new Slots(this);

  static override styles = [
    focusStyles,
    css`
      /* A skin with a small root font, such as Respondr, sets --up-rem-scale to make up for it */
      :host {
        --user-rem: calc(1rem * var(--up-rem-scale, 1));
      }

      .profile-menu-container {
        position: relative;
        display: flex;
        margin-inline-start: auto;
        color: #fff;
      }

      .profile-trigger {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-inline-start: auto;
        padding: var(--user-profile-trigger-padding, 0);
        font: inherit;
        font-size: calc(1.2 * var(--user-rem));
        color: var(--user-profile-fg-color, #fff);
        background-color: var(--user-profile-trigger-bg-color, transparent);
        border: 0 none;
        cursor: pointer;
      }

      .profile-trigger.active {
        background-color: var(--user-profile-trigger-bg-color-active, transparent);
      }

      .avatar {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: var(--user-profile-avatar-size, 30px);
        height: var(--user-profile-avatar-size, 30px);
        margin: 0 0.2em;
        overflow: hidden;
        font-size: var(--user-profile-avatar-size, 30px);
        color: var(--user-profile-fallback-fg-color, #333);
        background-color: var(--user-profile-fallback-bg-color, #ccc);
        border-radius: 50%;
      }

      .fallback {
        font-size: 0.5em;
        line-height: 1;
      }

      .fallback svg {
        display: block;
        width: 1.2em;
        height: 1.2em;
      }

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .profile-dropdown {
        position: absolute;
        top: var(--user-profile-dropdown-top-position, 125%);
        inset-inline-end: var(--user-profile-dropdown-right-position, 0);
        z-index: var(--user-profile-dropdown-z-position, 1000);
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        width: var(--user-profile-dropdown-width, 220px);
        min-width: 10rem;
        max-width: calc(100vw - 16px);
        margin: var(--user-profile-dropdown-margin, 0.125rem 0 0);
        font-size: var(--user-profile-dropdown-font-size, var(--user-rem));
        color: #212529;
        text-align: start;
        background-color: var(--user-profile-dropdown-background, #fff);
        background-clip: padding-box;
        border: var(--user-profile-dropdown-border, 1px solid rgb(0 0 0 / 5%));
        box-shadow: var(--user-profile-dropdown-shadow, 0 0 4px rgb(0 0 0 / 25%));
      }

      .profile-dropdown-header,
      .profile-dropdown-footer {
        padding: 1em;
        font-size: 1.2em;
        color: var(--user-profile-header-fg-color, #000);
        background-color: var(--user-profile-header-bg-color, #eee);
      }

      .profile-dropdown-content {
        display: flex;
        flex-direction: column;
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES), { hasBrokenPicture: false });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    addPageStyles(this, PAGE_RULES);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    restoreDefaults(this, changed);
    if (changed.has('oidcUrl')) {
      this.hasBrokenPicture = false;
    }
    this.#user.request({ userInfoUrl: this.oidcUrl });
  }

  protected override render(): TemplateResult {
    const { isOpen, toggle } = this.#dropdown;
    // Without a user the menu still works: what is in it comes from the page
    const { data: user } = this.#user;
    const name = user?.name ?? catalog.text('menu');
    const isNameShown = this.useName && user?.name !== undefined;
    return html`<div class="profile-menu-container">
      <button
        type="button"
        class="profile-trigger ${isOpen ? 'active' : ''}"
        aria-expanded=${isOpen ? 'true' : 'false'}
        aria-controls=${isOpen ? 'menu' : nothing}
        @click=${toggle}
      >
        <span class="avatar">${this.#renderAvatar()}</span>
        <span class=${isNameShown ? '' : 'visually-hidden'}>${name}</span>
      </button>
      ${
        isOpen
          ? html`<div id="menu" class="profile-dropdown">
              ${this.#renderBar('header')}
              <div class="profile-dropdown-content"><slot></slot></div>
              ${this.#renderBar('footer')}
            </div>`
          : nothing
      }
    </div>`;
  }

  /** The picture, else the initials, else a person. The name beside it says who it is. */
  #renderAvatar(): TemplateResult {
    const { data: user } = this.#user;
    if (user?.picture !== undefined && !this.useInitials && !this.hasBrokenPicture) {
      return html`<img
        src=${user.picture}
        alt=""
        @error=${() => {
          this.hasBrokenPicture = true;
        }}
      />`;
    }
    return html`<span class="fallback" aria-hidden="true">${user?.initials || icons.user}</span>`;
  }

  /** A bar with the slotted content, left out when the page gives none. */
  #renderBar(name: 'header' | 'footer') {
    return this.#slots.has(name)
      ? html`<div class="profile-dropdown-${name}"><slot name=${name}></slot></div>`
      : nothing;
  }
}

define('user-profile-menu', UserProfileMenu);

declare global {
  interface HTMLElementTagNameMap {
    'user-profile-menu': UserProfileMenu;
  }
}
