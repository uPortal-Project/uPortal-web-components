import { css, html, LitElement, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import { Dropdown } from '../../lib/dropdown';
import * as icons from '../../lib/icons';
import { Catalog } from '../../lib/messages';
import { focusStyles } from '../../lib/notice';
import { defaults, flag, restoreDefaults, text } from '../../lib/properties';
import { safeUrl } from '../../lib/safe-url';
import { styles } from '../../lib/styles';

const PROPERTIES = {
  displayName: text('display-name'),
  email: text('email'),
  picture: text('picture'),
  moreLink: text('more-link'),
  logoutLink: text('logout-link'),
  menuIsDark: flag('menu-is-dark', true),
  avatarSize: text('avatar-size', '28px'),
};

const catalog = new Catalog({
  en: { menu: 'User menu', account: 'See my account information', signOut: 'Sign out' },
  fr: {
    menu: 'Menu utilisateur',
    account: 'Voir les informations de mon compte',
    signOut: 'Déconnexion',
  },
  es: { menu: 'Menú de usuario', account: 'Ver los datos de mi cuenta', signOut: 'Cerrar sesión' },
});

/**
 * `<eyebrow-user-info>`: the user's name and picture, which the page gives as attributes. A click
 * shows the email address and the links to the account and out of the portal.
 */
export class EyebrowUserInfo extends LitElement {
  static override properties = { ...PROPERTIES, brokenPicture: { state: true } };

  declare displayName: string;
  declare email: string;
  declare picture: string;
  declare moreLink: string;
  declare logoutLink: string;
  declare menuIsDark: boolean;
  declare avatarSize: string;
  /** An address without a picture, so that another one is tried again. */
  declare private brokenPicture: string;

  readonly #dropdown = new Dropdown(this);

  static override styles = [
    focusStyles,
    css`
      .user-info {
        position: relative;
      }

      .trigger {
        display: flex;
        gap: 5px;
        align-items: center;
        width: 100%;
        height: 100%;
        padding: 0;
        font: inherit;
        color: #000;
        background: none;
        border: none;
        cursor: pointer;
      }

      .trigger.lighter {
        color: #fff;
      }

      .avatar {
        display: flex;
        flex: none;
        overflow: hidden;
        color: #555;
        background-color: #d0d0d0;
        border-radius: 50%;
      }

      :is(img, .avatar svg) {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .avatar svg {
        box-sizing: border-box;
        padding: 15%;
      }

      .dropdown {
        position: absolute;
        inset-inline-end: 0;
        z-index: 15;
        box-sizing: border-box;
        min-width: min(280px, 100vw - 16px);
        max-width: calc(100vw - 16px);
        color: #000;
        text-align: start;
        background-color: #fff;
        box-shadow:
          0 5px 5px -3px #888,
          5px 5px 5px -4px #888;
        animation: fade 300ms;
      }

      .details {
        display: flex;
        gap: 15px;
        align-items: center;
        padding: 25px;
        font-size: 14px;
      }

      .details .avatar {
        width: 68px;
        height: 68px;
      }

      .about {
        min-width: 0;
        overflow-wrap: anywhere;
      }

      .sign-out {
        display: flex;
        gap: 5px;
        align-items: center;
        justify-content: flex-end;
        padding-inline: 15px;
        line-height: 32px;
        color: inherit;
        text-decoration: none;
        text-transform: uppercase;
        background-color: #d0d0d0;
      }

      .sign-out:hover {
        background-color: #b7b7b7;
      }

      .sign-out svg {
        width: 1em;
        height: 1em;
      }

      .sign-out svg:dir(rtl) {
        scale: -1 1;
      }

      @keyframes fade {
        from {
          opacity: 0;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .dropdown {
          animation: none;
        }
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES), { brokenPicture: '' });
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    restoreDefaults(this, changed);
  }

  protected override render(): TemplateResult {
    const { isOpen, toggle } = this.#dropdown;
    const { avatarSize } = this;
    return html`<div class="user-info">
      <button
        type="button"
        class="trigger ${this.menuIsDark ? 'lighter' : ''}"
        aria-label=${this.displayName ? nothing : catalog.text('menu')}
        aria-expanded=${isOpen ? 'true' : 'false'}
        aria-controls=${isOpen ? 'menu' : nothing}
        @click=${toggle}
      >
        <span>${this.displayName}</span>
        <span class="avatar" ${styles({ width: avatarSize, height: avatarSize })}
          >${this.#renderPicture()}</span
        >
      </button>
      ${isOpen ? this.#renderDropdown() : nothing}
    </div>`;
  }

  #renderDropdown(): TemplateResult {
    const account = safeUrl(this.moreLink);
    const signOut = safeUrl(this.logoutLink);
    const label = catalog.text('account');
    return html`<div id="menu" class="dropdown">
      <div class="details">
        ${
          account === undefined
            ? html`<span class="avatar">${this.#renderPicture()}</span>`
            : html`<a class="avatar" href=${account} title=${label} aria-label=${label}
                >${this.#renderPicture()}</a
              >`
        }
        <div class="about">
          <div>${this.displayName}</div>
          <div>${this.email}</div>
        </div>
      </div>
      ${
        signOut === undefined
          ? nothing
          : html`<a class="sign-out" href=${signOut}
              >${catalog.text('signOut')} ${icons.signOut}</a
            >`
      }
    </div>`;
  }

  /** The picture, else a person. The name beside it says who it is. */
  #renderPicture() {
    const { picture } = this;
    return picture === '' || picture === this.brokenPicture
      ? icons.user
      : html`<img
          src=${picture}
          alt=""
          @error=${() => {
            this.brokenPicture = picture;
          }}
        />`;
  }
}

define('eyebrow-user-info', EyebrowUserInfo);

declare global {
  interface HTMLElementTagNameMap {
    'eyebrow-user-info': EyebrowUserInfo;
  }
}
