import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import { problemNotice } from '../../lib/notice';
import { choice, data, defaults, flag, text } from '../../lib/properties';
import { onResize } from '../../lib/resize';
import { styles } from '../../lib/styles';
import { ResourceController } from '../../state/resource-controller';
import {
  currentOrganization,
  FAVORITES_URL,
  LAYOUT_URL,
  loadFavorites,
  loadPortlets,
  loadUser,
  organizationLogo,
  PORTAL_CONTEXT,
  REGISTRY_URL,
  SIGN_OUT_URL,
  USER_INFO_URL,
  type UserData,
  withFavorite,
} from './esco-api';
import { veiled } from './esco-content-user';
import { EscoElement } from './esco-element';
import { CARD_SIZES, isSmall, screenSize, type CardSize, type ScreenSize } from './sizes';
import { catalog } from './texts';
import './esco-content-favorites';
import './esco-content-grid';
import './esco-header-buttons';

const CARD_CHOICES = ['auto', ...CARD_SIZES] as const;

/** The attributes that `<esco-hamburger-menu>` passes on to its menu. */
export const MENU_PROPERTIES = {
  contextApiUrl: text('context-api-url', PORTAL_CONTEXT),
  favoriteApiUrl: text('favorite-api-url', FAVORITES_URL),
  layoutApiUrl: text('layout-api-url', LAYOUT_URL),
  organizationApiUrl: text('organization-api-url'),
  portletApiUrl: text('portlet-api-url', REGISTRY_URL),
  userInfoApiUrl: text('user-info-api-url', USER_INFO_URL),
  tokenOrigins: text('token-origins'),
  debug: flag('debug'),
  signOutUrl: text('sign-out-url', SIGN_OUT_URL),
  defaultOrgLogo: text('default-org-logo'),
  forceOrgLogo: text('force-org-logo'),
  userInfoPortletUrl: text('user-info-portlet-url'),
  switchOrgPortletUrl: text('switch-org-portlet-url'),
  favoritesPortletCardSize: choice('favorites-portlet-card-size', CARD_CHOICES, 'auto'),
  gridPortletCardSize: choice('grid-portlet-card-size', CARD_CHOICES, 'auto'),
  hideActionMode: choice('hide-action-mode', ['auto', 'always', 'never'] as const, 'auto'),
  userOrgIdAttributeName: text('user-org-id-attribute-name', 'ESCOSIRENCourant[0]'),
  userAllOrgsIdAttributeName: text('user-all-orgs-id-attribute-name', 'ESCOSIREN'),
  orgLogoUrlAttributeName: text(
    'org-logo-url-attribute-name',
    'otherAttributes.ESCOStructureLogo[0]',
  ),
  showFavoritesInSlider: flag('show-favorites-in-slider', true),
  cardHoverSrc: text('card-hover-src', 'none'),
};

const PROPERTIES = {
  ...MENU_PROPERTIES,
  isHidden: flag('is-hidden'),
  callOnClose: data<(event: Event) => void>(() => undefined),
};

const NOBODY: UserData = { user: {}, organizations: [] };

/**
 * `<esco-content-menu>`: the user, their favorites and every service they may open, on one page.
 * Slots `header-buttons` and `content-user` replace those parts.
 */
export class EscoContentMenu extends EscoElement {
  static override properties = {
    ...EscoElement.properties,
    ...PROPERTIES,
    size: { state: true },
  };

  declare contextApiUrl: string;
  declare favoriteApiUrl: string;
  declare layoutApiUrl: string;
  declare organizationApiUrl: string;
  declare portletApiUrl: string;
  declare userInfoApiUrl: string;
  declare tokenOrigins: string;
  declare debug: boolean;
  declare signOutUrl: string;
  declare defaultOrgLogo: string;
  declare forceOrgLogo: string;
  declare userInfoPortletUrl: string;
  declare switchOrgPortletUrl: string;
  declare favoritesPortletCardSize: CardSize | 'auto';
  declare gridPortletCardSize: CardSize | 'auto';
  declare hideActionMode: 'auto' | 'always' | 'never';
  declare userOrgIdAttributeName: string;
  declare userAllOrgsIdAttributeName: string;
  declare orgLogoUrlAttributeName: string;
  declare showFavoritesInSlider: boolean;
  declare cardHoverSrc: string;
  declare isHidden: boolean;
  declare callOnClose: (event: Event) => void;
  declare private size: ScreenSize;

  readonly #portlets = new ResourceController(this, loadPortlets);
  readonly #favorites = new ResourceController(this, loadFavorites);
  readonly #user = new ResourceController(this, loadUser);

  static override styles = [
    ...EscoElement.styles,
    css`
      .content-menu {
        position: relative;
        min-width: 280px;
        min-height: 100%;
        font-family: Roboto, sans-serif;
        background-color: #d0d0d0;
      }

      .header {
        position: relative;
        overflow: hidden;
        background-color: #333;
      }

      .wrapper,
      .buttons {
        position: relative;
        z-index: 1;
      }

      /* Above the spinner, so that the menu can be closed while it loads */
      .buttons {
        z-index: 3;
      }

      .wrapper {
        display: flex;
      }

      esco-content-favorites {
        flex: 1;
        min-width: 0;
      }

      .background {
        position: absolute;
        inset: -5%;
        background-position: center;
        background-repeat: no-repeat;
        background-size: cover;
        filter: blur(7px);
      }

      esco-content-grid,
      .notice {
        padding: 0.5em 1.5em;
      }

      .spinner {
        position: absolute;
        inset: 0;
        z-index: 2;
        display: grid;
        place-items: center;
        color: white;
        background-color: rgb(84 84 84 / 70%);
      }

      .spinner::before {
        content: '';
        width: 32px;
        height: 32px;
        border: 4px solid currentcolor;
        border-inline-end-color: transparent;
        border-radius: 50%;
        animation: spin 1s linear infinite;
      }

      @keyframes spin {
        to {
          rotate: 1turn;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .spinner::before {
          animation: none;
        }
      }

      :is(.small, .smaller) .buttons {
        position: absolute;
        width: 100%;
      }

      :is(.small, .smaller) .wrapper {
        flex-flow: column;
      }

      :is(.small, .smaller) esco-content-grid {
        --grid-background: #f3f3f3;
        --grid-title-background: #fff;

        padding: 0.5em;
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES), { size: 'medium' });
    onResize(this, () => {
      // A hidden menu has no width; it keeps the size it had
      if (this.clientWidth > 0) {
        this.size = screenSize(this.clientWidth);
      }
    });
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    const { tokenOrigins } = this;
    const userInfoUrl = this.debug ? undefined : this.userInfoApiUrl;
    this.#portlets.request({ url: this.portletApiUrl, userInfoUrl, tokenOrigins });
    this.#favorites.request({ url: this.layoutApiUrl, userInfoUrl, tokenOrigins });
    this.#user.request({
      userInfoUrl: this.userInfoApiUrl,
      tokenOrigins,
      organizationsUrl: this.organizationApiUrl,
      allOrganizationsPath: this.userAllOrgsIdAttributeName,
      debug: this.debug,
    });
  }

  /** Puts the focus on the button that closes the menu. */
  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector<HTMLElement>('esco-header-buttons')?.focus(options);
  }

  protected override render(): TemplateResult {
    const user = this.#user.data ?? NOBODY;
    const organization = currentOrganization(user, this.userOrgIdAttributeName);
    const logo =
      this.forceOrgLogo ||
      organizationLogo(organization, this.orgLogoUrlAttributeName) ||
      this.defaultOrgLogo;
    const small = isSmall(this.size);
    const isLoading = this.#portlets.isLoading || this.#favorites.isLoading || this.#user.isLoading;
    return html`<div class="content-menu ${this.size}" aria-busy=${isLoading ? 'true' : 'false'}>
      <div class="header">
        <div class="buttons">
          <slot name="header-buttons">
            <esco-header-buttons
              .callOnClose=${this.#close}
              .signOutUrl=${this.signOutUrl}
            ></esco-header-buttons>
          </slot>
        </div>
        <div class="wrapper">
          <slot name="content-user">
            <esco-content-user
              .orgInfo=${organization}
              .userInfo=${user.user}
              .otherOrgs=${user.organizations}
              .parentScreenSize=${this.size}
              .defaultOrgLogo=${this.defaultOrgLogo}
              .forceOrgLogo=${this.forceOrgLogo}
              .userInfoPortletUrl=${this.userInfoPortletUrl}
              .switchOrgPortletUrl=${this.switchOrgPortletUrl}
              .orgLogoUrlAttributeName=${this.orgLogoUrlAttributeName}
            ></esco-content-user>
          </slot>
          ${this.#renderFavorites(small)}
        </div>
        <div
          class="background"
          ${styles({ 'background-image': logo && !small ? veiled(logo) : undefined })}
        ></div>
      </div>
      ${this.#renderServices(small)}
      ${
        isLoading
          ? html`<div class="spinner" role="status">
              <span class="visually-hidden">${catalog.text('status.loading')}</span>
            </div>`
          : nothing
      }
    </div>`;
  }

  #hidesActions(small: boolean): boolean {
    return this.hideActionMode === 'always' || (this.hideActionMode === 'auto' && small);
  }

  #renderFavorites(small: boolean): TemplateResult {
    return html`<esco-content-favorites
      .portlets=${this.#portlets.data ?? []}
      .favorites=${this.#favorites.data ?? []}
      .isLoading=${this.#portlets.isLoading || this.#favorites.isLoading}
      .callAfterAction=${this.#toggleFavorite}
      .parentScreenSize=${this.size}
      .portletCardSize=${this.favoritesPortletCardSize}
      .hideAction=${this.#hidesActions(small)}
      .favoriteApiUrl=${this.favoriteApiUrl}
      .isHidden=${this.isHidden}
      .userInfoApiUrl=${this.userInfoApiUrl}
      .tokenOrigins=${this.tokenOrigins}
      .contextApiUrl=${this.contextApiUrl}
      .debug=${this.debug}
      .useSwipper=${this.showFavoritesInSlider}
    ></esco-content-favorites>`;
  }

  #renderServices(small: boolean): TemplateResult {
    const { data: portlets, problem } = this.#portlets;
    if (problem !== undefined) {
      return problemNotice(catalog, problem, () => {
        this.#portlets.reload();
        this.#favorites.reload();
        this.#user.reload();
      });
    }
    // Without portlets the grid would read the registry itself
    return html`<esco-content-grid
      .portlets=${portlets ?? []}
      .isLoading=${portlets === undefined}
      .favorites=${this.#favorites.data ?? []}
      .callAfterAction=${this.#toggleFavorite}
      .parentScreenSize=${this.size}
      .portletCardSize=${this.gridPortletCardSize}
      .hideAction=${this.#hidesActions(small)}
      .favoriteApiUrl=${this.favoriteApiUrl}
      .userInfoApiUrl=${this.userInfoApiUrl}
      .tokenOrigins=${this.tokenOrigins}
      .contextApiUrl=${this.contextApiUrl}
      .debug=${this.debug}
      .cardHoverSrc=${this.cardHoverSrc}
    ></esco-content-grid>`;
  }

  readonly #toggleFavorite = (fname: string, favorite: boolean): void => {
    this.#favorites.change((favorites) => withFavorite(favorites, fname, favorite));
  };

  /** A menu with an id hides the element around it, as a page that opens it by hand expects. */
  readonly #close = (event: Event): void => {
    if (this.id && this.parentElement) {
      this.parentElement.style.display = 'none';
      this.setAttribute('is-hidden', 'true');
    }
    this.callOnClose(event);
  };
}

define('esco-content-menu', EscoContentMenu);
