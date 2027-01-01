import { css, html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { define } from '../../lib/define';
import * as icons from '../../lib/icons';
import { choice, data, defaults, flag, text } from '../../lib/properties';
import { onResize } from '../../lib/resize';
import { portletLink, type Portlet } from '../../lib/registry';
import { Slider } from '../../lib/slider';
import { styles } from '../../lib/styles';
import { FAVORITES_URL, PORTAL_CONTEXT, USER_INFO_URL } from './esco-api';
import { EscoElement } from './esco-element';
import { CARD_SIZES, favoritesSize, SCREEN_SIZES, type CardSize, type ScreenSize } from './sizes';
import { keepCardFocus } from './card-focus';
import type { FavoriteCallback } from './esco-action-favorites';
import './esco-content-grid';
import './esco-portlet-card';

const PROPERTIES = {
  backgroundColor: text('background-color', 'transparent'),
  isHidden: flag('is-hidden'),
  favoriteApiUrl: text('favorite-api-url', FAVORITES_URL),
  userInfoApiUrl: text('user-info-api-url', USER_INFO_URL),
  tokenOrigins: text('token-origins'),
  contextApiUrl: text('context-api-url', PORTAL_CONTEXT),
  debug: flag('debug'),
  parentScreenSize: choice<ScreenSize>('parent-screen-size', SCREEN_SIZES, 'medium'),
  portletCardSize: choice<CardSize | 'auto'>('portlet-card-size', ['auto', ...CARD_SIZES], 'auto'),
  hideAction: flag('hide-action'),
  useSwipper: flag('use-swipper', true),
  portlets: data<readonly Portlet[]>([]),
  favorites: data<readonly string[]>([]),
  isLoading: data(false),
  callAfterAction: data<FavoriteCallback>(() => undefined),
};

/**
 * `<esco-content-favorites>`: the user's favorites among `portlets`, in the order of `favorites`, as
 * a row that scrolls or, with `use-swipper="false"`, as a grid.
 */
export class EscoContentFavorites extends EscoElement {
  static override properties = {
    ...EscoElement.properties,
    ...PROPERTIES,
    width: { state: true },
  };

  declare backgroundColor: string;
  declare isHidden: boolean;
  declare favoriteApiUrl: string;
  declare userInfoApiUrl: string;
  declare tokenOrigins: string;
  declare contextApiUrl: string;
  declare debug: boolean;
  declare parentScreenSize: ScreenSize;
  declare portletCardSize: CardSize | 'auto';
  declare hideAction: boolean;
  declare useSwipper: boolean;
  declare portlets: readonly Portlet[];
  declare favorites: readonly string[];
  /** The favorites are not there yet, so there is no reason to say that there are none. */
  declare isLoading: boolean;
  declare callAfterAction: FavoriteCallback;
  declare private width: number;

  readonly #slider = new Slider(
    this,
    () => this.renderRoot.querySelector<HTMLElement>('.swiper-container'),
    () => [...this.renderRoot.querySelectorAll<HTMLElement>('.swiper-slide')],
  );

  static override styles = [
    ...EscoElement.styles,
    css`
      .content-favorites {
        display: flex;
        flex-flow: column;
        justify-content: center;
        box-sizing: border-box;
        height: 100%;
        padding-bottom: 1.5em;
        text-align: start;
        color: #fff;
      }

      h1 {
        margin: 10px 0 10px 42px;
        margin-inline: 42px 0;
        font-size: 24px;
        font-weight: normal;
        text-transform: uppercase;
      }

      :is(.parent-small, .parent-smaller) h1 {
        font-size: 16px;
        font-weight: bold;
      }

      .favorites {
        position: relative;
        padding: 0 40px;
      }

      .swiper-container {
        overflow: auto hidden;
        scroll-snap-type: x proximity;
        scrollbar-width: none;
      }

      .swiper-container::-webkit-scrollbar {
        display: none;
      }

      .swiper-wrapper {
        display: flex;
        gap: 5px;
        margin: 0;
        padding: 4px;
        list-style: none;
      }

      .swiper-slide {
        flex: none;
        scroll-snap-align: start;
        scroll-margin-inline: 4px;
      }

      /* The icon of a larger card stands out above it */
      :is(.medium, .large) .swiper-wrapper {
        gap: 32px;
        padding-block: 32px 12px;
      }

      .swiper-button-prev,
      .swiper-button-next {
        position: absolute;
        top: 50%;
        display: grid;
        place-items: center;
        width: 32px;
        height: 32px;
        padding: 0;
        translate: 0 -50%;
        color: white;
        background: none;
        border: none;
        border-radius: 4px;
        cursor: pointer;
      }

      .swiper-button-prev {
        inset-inline-start: 4px;
      }

      .swiper-button-next {
        inset-inline-end: 4px;
      }

      [aria-disabled='true'] {
        opacity: 0.35;
        cursor: default;
      }

      :is(.swiper-button-prev, .swiper-button-next) svg {
        width: 28px;
        height: 28px;
      }

      :is(.swiper-button-prev, .swiper-button-next):dir(rtl) svg {
        scale: -1 1;
      }

      esco-content-grid {
        --content-grid-flex-grid-justify: flex-start;
        --content-griditem-margin: 0;
      }

      .empty-favorites {
        padding: 0 42px;
      }

      @media (hover: none) and (pointer: coarse) {
        .swiper-button-prev,
        .swiper-button-next {
          display: none;
        }

        .favorites {
          padding: 0 12px;
        }
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES), { width: 0 });
    keepCardFocus(this, () => this.renderRoot.querySelector('h1'));
    onResize(this, () => {
      this.width = this.clientWidth;
    });
  }

  get #size(): CardSize {
    return this.portletCardSize === 'auto'
      ? favoritesSize(this.parentScreenSize, this.width)
      : this.portletCardSize;
  }

  protected override render(): TemplateResult {
    const favorites = [...new Set(this.favorites)].flatMap(
      (fname) => this.portlets.find((portlet) => portlet.fname === fname) ?? [],
    );
    return html`<section
      class="content-favorites parent-${this.parentScreenSize} ${this.#size}"
      ${styles({ 'background-color': this.backgroundColor })}
    >
      <h1 tabindex="-1">${this.msg('favorites.title')}</h1>
      ${
        favorites.length === 0
          ? html`<div class="empty-favorites">
              ${this.isLoading ? '' : this.msg('favorites.empty')}
            </div>`
          : html`<div class="favorites">
              ${this.useSwipper ? this.#renderRow(favorites) : this.#renderGrid(favorites)}
            </div>`
      }
    </section>`;
  }

  #renderRow(favorites: readonly Portlet[]): TemplateResult {
    const { index, last } = this.#slider.state;
    return html`${last > 0 ? this.#renderButton('previous', index > 0, index - 1) : nothing}
      <div class="swiper-container">
        <ul class="swiper-wrapper" role="list">
          ${repeat(
            favorites,
            ({ fname }) => fname,
            (portlet) =>
              html`<li class="swiper-slide">
                <esco-portlet-card
                  .portletDesc=${portlet}
                  .link=${portletLink(portlet, `${this.contextApiUrl}/p/`)}
                  .size=${this.#size}
                  .isFavorite=${true}
                  .hideAction=${this.hideAction}
                  .callAfterAction=${this.callAfterAction}
                  .favoriteApiUrl=${this.favoriteApiUrl}
                  .userInfoApiUrl=${this.userInfoApiUrl}
                  .tokenOrigins=${this.tokenOrigins}
                  .backGroundIsDark=${true}
                  .debug=${this.debug}
                ></esco-portlet-card>
              </li>`,
          )}
        </ul>
      </div>
      ${last > 0 ? this.#renderButton('next', index < last, index + 1) : nothing}`;
  }

  #renderButton(direction: 'previous' | 'next', enabled: boolean, target: number): TemplateResult {
    const next = direction === 'next';
    return html`<button
      type="button"
      class=${next ? 'swiper-button-next' : 'swiper-button-prev'}
      aria-label=${this.msg(`favorites.${direction}`)}
      aria-disabled=${enabled ? 'false' : 'true'}
      @click=${() => {
        this.#slider.goTo(target);
      }}
    >
      ${next ? icons.chevronEnd : icons.chevronStart}
    </button>`;
  }

  #renderGrid(favorites: readonly Portlet[]): TemplateResult {
    return html`<esco-content-grid
      hide-title
      use-external-filter="false"
      portlet-background-is-dark
      .portlets=${favorites}
      .favorites=${this.favorites}
      .callAfterAction=${this.callAfterAction}
      .portletCardSize=${this.#size}
      .parentScreenSize=${this.parentScreenSize}
      .hideAction=${this.hideAction}
      .contextApiUrl=${this.contextApiUrl}
      .favoriteApiUrl=${this.favoriteApiUrl}
      .userInfoApiUrl=${this.userInfoApiUrl}
      .tokenOrigins=${this.tokenOrigins}
      .debug=${this.debug}
    ></esco-content-grid>`;
  }
}

define('esco-content-favorites', EscoContentFavorites);
