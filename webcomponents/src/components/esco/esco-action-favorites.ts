import { css, html, nothing, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import * as icons from '../../lib/icons';
import { data, defaults, flag, text } from '../../lib/properties';
import { ActorController } from '../../state/actor-controller';
import { FAVORITES_URL, saveFavorite, USER_INFO_URL } from './esco-api';
import { EscoElement } from './esco-element';
import { favoriteMachine } from './favorite.machine';

/**
 * The saves under way, by address and portlet. A card that the user searched away and back is another
 * element, and does not know of the save that the first one started.
 */
const saves = new Map<string, Promise<void>>();

/** Called when the portal has saved a change. */
export type FavoriteCallback = (fname: string, favorite: boolean) => void;

const PROPERTIES = {
  chanId: text('chan-id'),
  fname: text('fname'),
  isFavorite: flag('is-favorite'),
  favoriteApiUrl: text('favorite-api-url', FAVORITES_URL),
  userInfoApiUrl: text('user-info-api-url', USER_INFO_URL),
  tokenOrigins: text('token-origins'),
  backGroundIsDark: flag('back-ground-is-dark'),
  debug: flag('debug'),
  callOnToggleFav: data<FavoriteCallback>(() => undefined),
};

/**
 * `<esco-action-favorites>`: a star that adds a portlet to the user's favorites or removes it. After
 * the portal confirms it dispatches `is-favorite`, with the new value in an array as its detail,
 * and calls `callOnToggleFav`. It keeps showing `is-favorite` until the page changes it.
 */
export class EscoActionFavorites extends EscoElement {
  static override properties = { ...EscoElement.properties, ...PROPERTIES };

  declare chanId: string | number;
  declare fname: string;
  declare isFavorite: boolean;
  declare favoriteApiUrl: string;
  declare userInfoApiUrl: string;
  declare tokenOrigins: string;
  declare backGroundIsDark: boolean;
  declare debug: boolean;
  declare callOnToggleFav: FavoriteCallback;

  readonly #favorite = new ActorController(this, favoriteMachine);

  static override styles = [
    ...EscoElement.styles,
    css`
      .action-favorites {
        position: relative;
      }

      .favorite-button {
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        padding: 0;
        color: var(--action-favorites-normal-icon-color, #6b6b6b);
        background: transparent;
        border: none;
        border-radius: 4px;
        cursor: pointer;
      }

      .background-dark .favorite-button {
        color: var(--action-favorites-dark-background-icon-color, #f2f2f2);
      }

      svg {
        width: 60%;
        height: 60%;
        transition: scale 0.2s ease-in-out;
        /* On a small card the star is over the icon, whatever its color */
        filter: drop-shadow(0 0 1px #fff);
      }

      .background-dark svg {
        filter: drop-shadow(0 0 1px #000);
      }

      .favorite-button:hover svg {
        scale: 1.3;
      }

      .favorite-button[aria-disabled='true'] svg {
        opacity: 0.5;
      }

      .favorite-error {
        position: absolute;
        top: 100%;
        inset-inline-end: 0;
        z-index: 2;
        width: max-content;
        max-width: 90px;
        padding: 4px 6px;
        font-size: 12px;
        line-height: 1.3;
        text-align: start;
        color: #fff;
        background: #9f1c1c;
        border-radius: 4px;
      }

      @media (prefers-reduced-motion: reduce) {
        svg {
          transition: none;
        }
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES));
  }

  protected override render(): TemplateResult {
    const message = this.msg(this.isFavorite ? 'favorites.remove' : 'favorites.add');
    const { snapshot } = this.#favorite;
    return html`<div
      class="action-favorites ${this.backGroundIsDark ? 'background-dark' : ''}"
      data-fname=${this.fname}
    >
      <button
        type="button"
        class="favorite-button"
        aria-label=${message}
        title=${message}
        aria-disabled=${snapshot.matches('saving') ? 'true' : nothing}
        @click=${this.#toggle}
      >
        ${this.isFavorite ? icons.starSolid : icons.starOutline}
      </button>
      ${
        snapshot.matches('failed')
          ? html`<span class="favorite-error" role="alert">${this.msg('favorites.failed')}</span>`
          : nothing
      }
    </div>`;
  }

  readonly #toggle = (event: Event): void => {
    // The star can be inside a link of the page
    event.preventDefault();
    event.stopPropagation();
    if (this.#favorite.snapshot.matches('saving')) {
      return;
    }
    const { fname } = this;
    const favorite = !this.isFavorite;
    const channel = `${this.favoriteApiUrl} ${this.chanId}`;
    const known = saves.get(channel);
    if (known) {
      this.#favorite.send({ type: 'toggle', saving: known });
      return;
    }
    const saving = saveFavorite({
      url: this.favoriteApiUrl,
      userInfoUrl: this.debug ? undefined : this.userInfoApiUrl,
      tokenOrigins: this.tokenOrigins,
      channelId: String(this.chanId),
      favorite,
    });
    saves.set(channel, saving);
    this.#favorite.send({ type: 'toggle', saving });
    saving.then(
      () => {
        saves.delete(channel);
        this.dispatchEvent(new CustomEvent('is-favorite', { detail: [favorite] }));
        this.callOnToggleFav(fname, favorite);
      },
      (error: unknown) => {
        saves.delete(channel);
        console.error(error);
      },
    );
  };

  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector('button')?.focus(options);
  }
}

define('esco-action-favorites', EscoActionFavorites);
