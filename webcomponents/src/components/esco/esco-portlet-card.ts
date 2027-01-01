import { css, html, nothing, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import { plainText } from '../../lib/plain-text';
import { choice, data, defaults, flag, text } from '../../lib/properties';
import { parameter, type Portlet, type PortletLink } from '../../lib/registry';
import { safeUrl } from '../../lib/safe-url';
import { styles } from '../../lib/styles';
import { FAVORITES_URL, USER_INFO_URL } from './esco-api';
import { EscoElement } from './esco-element';
import { CARD_SIZES, isSmall, type CardSize } from './sizes';
import type { EscoActionFavorites, FavoriteCallback } from './esco-action-favorites';
import './esco-action-favorites';
import './esco-ellipsis';

const PROPERTIES = {
  portletDesc: data<Portlet | undefined>(undefined),
  link: data<PortletLink | undefined>(undefined),
  size: choice<CardSize>('size', CARD_SIZES, 'medium'),
  isFavorite: flag('is-favorite'),
  hideAction: flag('hide-action'),
  backGroundIsDark: flag('back-ground-is-dark'),
  iconBackgroundColor: text('icon-background-color', 'transparent'),
  cssClass: text('css-class', 'portlet-card'),
  cardHoverSrc: text('card-hover-src', 'none'),
  favoriteApiUrl: text('favorite-api-url', FAVORITES_URL),
  userInfoApiUrl: text('user-info-api-url', USER_INFO_URL),
  tokenOrigins: text('token-origins'),
  debug: flag('debug'),
  callAfterAction: data<FavoriteCallback>(() => undefined),
};

/** A description up to the first run of three spaces, where definitions start other details. */
function summary(portlet: Portlet): string {
  return plainText((portlet.description ?? '').split('   ')[0] ?? '');
}

/**
 * `<esco-portlet-card>`: a portlet's icon, title and description, with a star to make it a favorite.
 * With a `link` the whole card is a link beside the star.
 */
export class EscoPortletCard extends EscoElement {
  static override properties = { ...EscoElement.properties, ...PROPERTIES };

  declare portletDesc: Portlet | undefined;
  declare link: PortletLink | undefined;
  declare size: CardSize;
  declare isFavorite: boolean;
  declare hideAction: boolean;
  declare backGroundIsDark: boolean;
  declare iconBackgroundColor: string;
  declare cssClass: string;
  declare cardHoverSrc: string;
  declare favoriteApiUrl: string;
  declare userInfoApiUrl: string;
  declare tokenOrigins: string;
  declare debug: boolean;
  declare callAfterAction: FavoriteCallback;

  static override styles = [
    ...EscoElement.styles,
    css`
      .portlet-card {
        position: relative;
        display: flex;
        flex-flow: column nowrap;
        box-sizing: content-box;
        width: 255px;
        height: 170px;
        padding: 5px;
        line-height: 20px;
        text-align: center;
        color: rgb(0 0 0 / 80%);
        background-color: white;
        border-radius: 5px;
        box-shadow:
          0 2px 2px 0 rgb(0 0 0 / 14%),
          0 3px 1px -2px rgb(0 0 0 / 12%),
          0 1px 5px 0 rgb(0 0 0 / 20%);
        transition: box-shadow 0.25s;
      }

      .portlet-card:hover {
        box-shadow:
          0 7px 8px -4px rgb(0 0 0 / 20%),
          0 12px 17px 2px rgb(0 0 0 / 14%),
          0 5px 22px 4px rgb(0 0 0 / 12%);
      }

      /* The whole card can be clicked, and the star can be beside the link and not inside it */
      .portlet-card-link::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: 5px;
      }

      .portlet-card-link {
        color: inherit;
        text-decoration: none;
      }

      .portlet-card-link:focus-visible {
        outline: none;
        box-shadow: none;
      }

      .portlet-card-link:focus-visible::after {
        outline: 2px solid #fff;
        box-shadow: 0 0 0 4px #0b57d0;
      }

      /* Without a title there is no text to be the link */
      [data-fname] > .portlet-card-link {
        position: absolute;
        inset: 0;
      }

      .portlet-card-title > span {
        display: -webkit-box;
        overflow: hidden;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
      }

      .portlet-card-action {
        position: absolute;
        top: 0;
        inset-inline-end: 0;
        z-index: 1;
        margin: 5px;
      }

      .portlet-card-icon {
        display: var(--content-gridcard-icon-display, block);
      }

      .img-wrapper {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 83px;
        height: 83px;
        margin-top: -30px;
        border-radius: 10px;
      }

      .img-wrapper img {
        width: auto;
        height: 100%;
        border-radius: 10px;
      }

      .portlet-card-title {
        display: var(--content-gridcard-title-display, block);
        padding-top: 1em;
        overflow-wrap: anywhere;
        font-size: 16px;
        font-weight: bold;
      }

      .portlet-card-description {
        display: var(--content-gridcard-description-display, block);
        flex: 1;
        min-height: 0;
        padding-top: 0.3em;
        font-size: 14px;
      }

      .medium-card,
      .small-card,
      .smaller-card {
        height: 160px;
      }

      :is(.medium-card, .small-card, .smaller-card) .img-wrapper {
        width: 75px;
        height: 75px;
      }

      .medium-card {
        width: 205px;
      }

      .small-card,
      .smaller-card {
        width: 120px;
        height: auto;
        padding: 0;
        background-color: transparent;
        box-shadow: none;
      }

      .smaller-card {
        width: 100px;
      }

      :is(.small-card, .smaller-card):not(.hide-action) {
        margin-top: 22px;
      }

      :is(.small-card, .smaller-card).background-dark {
        color: white;
      }

      :is(.small-card, .smaller-card) .portlet-card-description {
        display: none;
      }

      :is(.small-card, .smaller-card) .img-wrapper {
        margin: 0;
      }

      :is(.small-card, .smaller-card) .portlet-card-title {
        padding-top: 0.8em;
        font-weight: 500;
      }

      /* These cards are as tall as their title */
      :is(.small-card, .smaller-card) .portlet-card-title > span {
        display: block;
      }

      :is(.small-card, .smaller-card) .portlet-card-action {
        top: -22px;
        margin: 0;
      }

      .custom-card {
        width: var(--content-gridcard-size-w, 180px);
        height: var(--content-gridcard-size-h, 180px);
        padding: var(--content-gridcard-padding, 5px);
        border: var(--content-gridcard-border, none);
        border-radius: var(--content-gridcard-border-radius, 5px);
        background-color: var(--content-gridcard-bg-color, white);
        box-shadow: var(--content-gridcard-shadow, none);
      }

      .custom-card:hover {
        box-shadow: var(--content-gridcard-shadow-hover, none);
      }

      .custom-card .img-wrapper {
        width: var(--content-gridcard-icon-size, 75px);
        height: var(--content-gridcard-icon-size, 75px);
        margin-top: 0;
      }

      .custom-card .portlet-card-title {
        font-size: var(--content-gridcard-title-fontsize, 16px);
      }

      .custom-card .portlet-card-description {
        font-size: var(--content-gridcard-description-fontsize, 16px);
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES));
  }

  protected override render(): TemplateResult | typeof nothing {
    const portlet = this.portletDesc;
    if (portlet === undefined) {
      return nothing;
    }
    const icon = parameter(portlet, 'iconUrl');
    const display = getComputedStyle(this).getPropertyValue('--content-gridcard-title-display');
    const hasTitle = display.trim() !== 'none';
    return html`<div
      class=${this.#classes()}
      data-fname=${portlet.fname}
      title=${this.#hoverText(portlet) ?? nothing}
    >
      ${hasTitle ? nothing : this.#renderLink(portlet.title, nothing)}
      <div class="portlet-card-icon">
        <div class="img-wrapper" ${styles({ 'background-color': this.iconBackgroundColor })}>
          ${icon === undefined ? nothing : html`<img src=${icon} alt="" />`}
        </div>
      </div>
      <div class="portlet-card-title">
        <span>${this.#renderLink(undefined, portlet.title)}</span>
      </div>
      <div class="portlet-card-description">
        <esco-ellipsis line-height="20px" .message=${summary(portlet)}></esco-ellipsis>
      </div>
      ${this.hideAction ? nothing : this.#renderAction(portlet)}
    </div>`;
  }

  /** The link around a text, or with a name of its own; the text alone without an address. */
  #renderLink(name: string | undefined, content: string | typeof nothing) {
    const href = safeUrl(this.link?.href);
    return href === undefined
      ? content
      : html`<a
          class="portlet-card-link"
          href=${href}
          target=${this.link?.target ?? nothing}
          rel=${this.link?.rel ?? nothing}
          aria-label=${name ?? nothing}
          >${content}</a
        >`;
  }

  /** Puts the focus on the star, else on the link. */
  override focus(options?: FocusOptions): void {
    const star = this.renderRoot.querySelector<EscoActionFavorites>('esco-action-favorites');
    (star ?? this.renderRoot.querySelector('a'))?.focus(options);
  }

  #renderAction(portlet: Portlet): TemplateResult {
    return html`<div class="portlet-card-action">
      <esco-action-favorites
        .fname=${portlet.fname}
        .chanId=${portlet.id ?? ''}
        .isFavorite=${this.isFavorite}
        .callOnToggleFav=${this.callAfterAction}
        .favoriteApiUrl=${this.favoriteApiUrl}
        .userInfoApiUrl=${this.userInfoApiUrl}
        .tokenOrigins=${this.tokenOrigins}
        .backGroundIsDark=${this.backGroundIsDark && isSmall(this.size)}
        .debug=${this.debug}
      ></esco-action-favorites>
    </div>`;
  }

  #classes(): string {
    return [
      this.cssClass,
      `${this.size}-card`,
      this.backGroundIsDark ? 'background-dark' : '',
      this.hideAction ? 'hide-action' : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  #hoverText(portlet: Portlet): string | undefined {
    switch (this.cardHoverSrc) {
      case 'title':
        return portlet.title;
      case 'desc':
      case 'description':
        return plainText(portlet.description ?? '');
      default:
        return undefined;
    }
  }
}

define('esco-portlet-card', EscoPortletCard);
