import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { createRef, ref } from 'lit/directives/ref.js';
import { define } from '../../lib/define';
import { detailOf } from '../../lib/guards';
import '../content-carousel/content-carousel';
import type { ContentCarousel } from '../content-carousel/content-carousel';
import { parseOptions } from '../content-carousel/slick-options';
import type { Folder } from './dashboard-api';
import { DashboardElement } from './dashboard-element';

/**
 * `<dashboard-carousel>`: the portlets of a region of the user's layout, with a slide for each
 * folder and a button for each slide.
 */
export class DashboardCarousel extends DashboardElement {
  static override properties = {
    ...DashboardElement.properties,
    slickOptions: { attribute: 'slick-options', fallback: {} },
    current: { state: true },
  };

  declare slickOptions: string | object;
  /** The number of the slide in view. */
  declare private current: number;

  readonly #carousel = createRef<ContentCarousel>();
  #folders: readonly Folder[] | undefined;
  #settings: Readonly<Record<string, unknown>> = {};

  static override styles = [
    ...DashboardElement.styles,
    css`
      .slide {
        display: flex;
        align-items: stretch;
        justify-content: space-evenly;
        box-sizing: border-box;
        height: var(--dash-carousel-slick-item-height, auto);
      }

      .slide > div {
        display: flex;
        flex: 1 1 0;
        flex-direction: column;
        box-sizing: border-box;
        min-width: 0;
        max-width: 33%;
        margin: 0 10px;
        padding: 10px;
        background-color: #fff;
        border: var(--dash-carousel-item-border, 1px solid #ccc);
        border-radius: var(--dash-carousel-item-border-radius, 0);
      }

      .slide > div > * {
        flex: 1 1 auto;
      }

      .buttons {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        margin: 1em 0;
        padding: 0;
        list-style: none;
      }

      .buttons li {
        min-width: 125px;
        margin: 0 10px;
      }

      .btn {
        display: block;
        width: 100%;
        padding: var(--dash-carousel-btn-padding, 0.375rem 0.75rem);
        font: inherit;
        font-size: var(--dash-carousel-btn-font-size, 1rem);
        line-height: 1.5;
        color: var(--dash-carousel-btn-fg-color, #fff);
        background-color: var(--dash-carousel-btn-bg-color, #0062cc);
        border: 1px solid var(--dash-carousel-btn-bg-color, #0062cc);
        border-radius: 0.25rem;
        cursor: pointer;
      }

      .btn:hover {
        color: var(
          --dash-carousel-btn-fg-hover-color,
          var(--dash-carousel-btn-fg-active-color, #000)
        );
        background-color: var(
          --dash-carousel-btn-bg-hover-color,
          var(--dash-carousel-btn-bg-active-color, #fff)
        );
      }

      .btn.active {
        color: var(--dash-carousel-btn-fg-active-color, #000);
        background-color: var(--dash-carousel-btn-bg-active-color, #fff);
      }

      @media (max-width: 767.98px) {
        .slide {
          flex-direction: column;
        }

        .slide > div {
          max-width: none;
          margin-bottom: 10px;
        }

        .buttons {
          flex-direction: column;
        }

        .buttons li {
          margin-top: 10px;
        }
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, { slickOptions: {}, current: 0 });
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (changed.has('slickOptions')) {
      this.#settings = parseOptions(this.slickOptions);
    }
  }

  protected override renderFolders(folders: readonly Folder[]): TemplateResult {
    if (folders !== this.#folders) {
      // Other folders get another carousel, which starts at the first
      this.#folders = folders;
      this.current = 0;
    }
    const hasButtons = this.#settings['dots'] !== true && folders.length > 1;
    return html`${keyed(
      folders,
      html`<content-carousel
        ${ref(this.#carousel)}
        type="passthrough"
        .slickOptions=${this.#settings}
        @slide-change=${this.#onSlideChange}
      >
        ${folders.map(
          ({ name, cards }) =>
            html`<div class="slide" role="group" aria-label=${name || nothing}>
              ${cards.map((card) => html`<div>${this.renderCard(card)}</div>`)}
            </div>`,
        )}
      </content-carousel>`,
    )}
    ${
      hasButtons
        ? html`<ul class="buttons" role="list">
            ${folders.map(({ name }, index) => this.#renderButton(name, index))}
          </ul>`
        : nothing
    }`;
  }

  #renderButton(name: string, index: number): TemplateResult {
    const isCurrent = index === this.current;
    return html`<li>
      <button
        type="button"
        class="btn ${isCurrent ? 'active' : ''}"
        aria-current=${isCurrent ? 'true' : 'false'}
        @click=${() => {
          this.#carousel.value?.goTo(index);
        }}
      >
        ${name}
      </button>
    </li>`;
  }

  readonly #onSlideChange = (event: Event): void => {
    this.current = Number(detailOf(event));
  };
}

define('dashboard-carousel', DashboardCarousel);

declare global {
  interface HTMLElementTagNameMap {
    'dashboard-carousel': DashboardCarousel;
  }
}
