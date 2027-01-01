import { css, html, nothing, type TemplateResult } from 'lit';
import { createRef, ref } from 'lit/directives/ref.js';
import { define } from '../../lib/define';
import { defaults } from '../../lib/properties';
import { Slots } from '../../lib/slots';
import { MENU_PROPERTIES } from './esco-content-menu';
import { EscoElement } from './esco-element';
import type { CardSize } from './sizes';

/**
 * `<esco-hamburger-menu>`: a button that opens an `<esco-content-menu>` over the page. Slot
 * `menu-icon` replaces the icon, and `menu-content` the menu.
 */
export class EscoHamburgerMenu extends EscoElement {
  static override properties = {
    ...EscoElement.properties,
    ...MENU_PROPERTIES,
    open: { state: true },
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
  declare private open: boolean;

  readonly #slots = new Slots(this);
  readonly #dialog = createRef<HTMLDialogElement>();
  /** What the page had as its own overflow, to put back when the menu closes. */
  #pageOverflow = '';

  static override styles = [
    ...EscoElement.styles,
    css`
      .content-menu-toggle {
        padding: 5px 0;
        font: inherit;
        color: #fff;
        background: none;
        border: none;
        cursor: pointer;
      }

      .menu-wrapper {
        display: block;
        margin: 0 10px;
      }

      .hm-line {
        display: block;
        width: 25px;
        height: 2px;
        margin: 5px 0;
        background-color: currentcolor;
      }

      .content-menu-toggle:hover .hm-line {
        opacity: 0.7;
      }

      dialog {
        box-sizing: border-box;
        width: 100%;
        max-width: none;
        height: 100%;
        max-height: none;
        margin: 0;
        padding: 0;
        border: none;
        overflow-y: auto;
      }

      dialog[open] {
        animation: fade 0.3s;
      }

      .bar {
        padding-bottom: 1em;
        background: #333;
      }

      esco-content-menu {
        min-height: 100%;
      }

      @keyframes fade {
        from {
          opacity: 0;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        dialog[open] {
          animation: none;
        }
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(MENU_PROPERTIES), { open: false });
  }

  override disconnectedCallback(): void {
    // Lit forgets the dialog when the element is disconnected
    this.#dialog.value?.close();
    super.disconnectedCallback();
    this.#onClose();
  }

  protected override render(): TemplateResult {
    const label = this.msg('buttons.menuOpen');
    const hasContent = this.#slots.has('menu-content');
    return html`<div class="hamburger-menu">
      <button
        type="button"
        class="content-menu-toggle"
        aria-label=${label}
        title=${label}
        aria-expanded=${this.open ? 'true' : 'false'}
        aria-haspopup="dialog"
        @click=${this.#show}
      >
        <slot name="menu-icon">
          <span class="menu-wrapper">
            <span class="hm-line"></span>
            <span class="hm-line"></span>
            <span class="hm-line"></span>
          </span>
        </slot>
      </button>
      <dialog ${ref(this.#dialog)} aria-label=${label} @close=${this.#onClose}>
        ${
          hasContent
            ? html`<div class="bar">
                  <esco-header-buttons
                    .callOnClose=${this.#hide}
                    .signOutUrl=${this.signOutUrl}
                  ></esco-header-buttons>
                </div>
                <slot name="menu-content"></slot>`
            : this.#renderMenu()
        }
      </dialog>
    </div>`;
  }

  #renderMenu(): TemplateResult {
    return html`<esco-content-menu
      .messages=${this.messages ?? nothing}
      .callOnClose=${this.#hide}
      .isHidden=${!this.open}
      .contextApiUrl=${this.contextApiUrl}
      .favoriteApiUrl=${this.favoriteApiUrl}
      .layoutApiUrl=${this.layoutApiUrl}
      .organizationApiUrl=${this.organizationApiUrl}
      .portletApiUrl=${this.portletApiUrl}
      .userInfoApiUrl=${this.userInfoApiUrl}
      .tokenOrigins=${this.tokenOrigins}
      .debug=${this.debug}
      .signOutUrl=${this.signOutUrl}
      .defaultOrgLogo=${this.defaultOrgLogo}
      .forceOrgLogo=${this.forceOrgLogo}
      .userInfoPortletUrl=${this.userInfoPortletUrl}
      .switchOrgPortletUrl=${this.switchOrgPortletUrl}
      .favoritesPortletCardSize=${this.favoritesPortletCardSize}
      .gridPortletCardSize=${this.gridPortletCardSize}
      .hideActionMode=${this.hideActionMode}
      .userOrgIdAttributeName=${this.userOrgIdAttributeName}
      .userAllOrgsIdAttributeName=${this.userAllOrgsIdAttributeName}
      .orgLogoUrlAttributeName=${this.orgLogoUrlAttributeName}
      .showFavoritesInSlider=${this.showFavoritesInSlider}
      .cardHoverSrc=${this.cardHoverSrc}
    ></esco-content-menu>`;
  }

  readonly #show = async (): Promise<void> => {
    const { style } = document.documentElement;
    this.#pageOverflow = style.overflowY;
    style.overflowY = 'hidden';
    this.open = true;
    this.#dialog.value?.showModal();
    await this.updateComplete;
    // Firefox and Safari look for something to focus in the dialog itself, not in the elements in it
    this.#dialog.value
      ?.querySelector<HTMLElement>('esco-content-menu, esco-header-buttons')
      ?.focus();
  };

  readonly #hide = (): void => {
    this.#dialog.value?.close();
  };

  /** The browser closes the dialog on Escape and gives the focus back to the button. */
  readonly #onClose = (): void => {
    if (this.open) {
      this.open = false;
      document.documentElement.style.overflowY = this.#pageOverflow;
    }
  };
}

define('esco-hamburger-menu', EscoHamburgerMenu);
