import { html, LitElement, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import * as icons from '../../lib/icons';
import { Catalog } from '../../lib/messages';
import { focusStyles, noticeStyles, problemNotice, statusNotice } from '../../lib/notice';
import { addPageStyles } from '../../lib/page-styles';
import { defaults, flag, number, restoreDefaults, text } from '../../lib/properties';
import { onResize } from '../../lib/resize';
import { safeUrl } from '../../lib/safe-url';
import { Slider, type Direction } from '../../lib/slider';
import { STATUS_TEXTS } from '../../lib/status-texts';
import { styles } from '../../lib/styles';
import { ResourceController } from '../../state/resource-controller';
import { loadItems, type CarouselItem, type SourceType } from './carousel-api';
import { carouselStyles, pageCardRules } from './carousel-styles';
import { isHero, parseOptions, resolveOptions, type SlickOptions } from './slick-options';

const PROPERTIES = {
  type: text('type'),
  source: text('source'),
  tokenOrigins: text('token-origins'),
  slickOptions: { attribute: 'slick-options', fallback: {} },
  carouselHeight: text('carousel-height', 'auto'),
  fitToContainer: flag('fit-to-container'),
  textAlign: text('text-align', 'left'),
  heading: text('heading'),
  headingLevel: number('heading-level', 3),
  emptyText: text('empty-text'),
};

const catalog = new Catalog({
  en: {
    ...STATUS_TEXTS.en,
    empty: 'no results found',
    slides: 'Slides',
    previous: 'Previous',
    next: 'Next',
    slide: 'Slide {0} of {1}',
    pause: 'Pause the slides',
    play: 'Play the slides',
  },
  fr: {
    ...STATUS_TEXTS.fr,
    empty: 'aucun résultat',
    slides: 'Diapositives',
    previous: 'Précédent',
    next: 'Suivant',
    slide: 'Diapositive {0} sur {1}',
    pause: 'Arrêter le défilement',
    play: 'Lancer le défilement',
  },
  es: {
    ...STATUS_TEXTS.es,
    empty: 'no hay resultados',
    slides: 'Diapositivas',
    previous: 'Anterior',
    next: 'Siguiente',
    slide: 'Diapositiva {0} de {1}',
    pause: 'Pausar las diapositivas',
    play: 'Reproducir las diapositivas',
  },
});

const SOURCES: readonly string[] = ['rss', 'authenticated-rss', 'portlet'] satisfies SourceType[];

function isSource(type: string): type is SourceType {
  return SOURCES.includes(type);
}

/**
 * `<content-carousel>`: the portlets of a registry address, the items of an RSS feed or the
 * element's own children, as slides. Slots `header` and `empty`. It dispatches `slide-change` with
 * the number of the slide at the start, counted from 0, when that is another one.
 */
export class ContentCarousel extends LitElement {
  static override properties = {
    ...PROPERTIES,
    paused: { state: true },
    announcement: { state: true },
  };

  declare type: string;
  declare source: string;
  declare tokenOrigins: string;
  declare slickOptions: string | object;
  declare carouselHeight: string;
  declare fitToContainer: boolean;
  declare textAlign: string;
  /** The heading and the text without slides, for a page that cannot fill the slots. */
  declare heading: string;
  declare headingLevel: number;
  declare emptyText: string;
  /** The user stopped the slides that move by themselves. */
  declare private paused: boolean;
  /** Tells a screen reader where a button moved the slides to. */
  declare private announcement: string;

  readonly #items = new ResourceController(this, loadItems);
  readonly #slider = new Slider(
    this,
    () => this.renderRoot.querySelector<HTMLElement>('.slick-list'),
    () => this.#slideElements(),
    { loops: () => this.#options.infinite, draggable: () => this.#options.draggable },
  );
  #settings: Readonly<Record<string, unknown>> = {};
  #options: SlickOptions = resolveOptions({}, 0, 0);
  #shownItems: unknown;
  /** Whether the slides still have to go to `initialSlide`; hidden ones cannot. */
  #isAtStart = false;
  /** How many slides there were at the last try. */
  #triedWith = 0;
  #reported = 0;
  #timer: ReturnType<typeof setInterval> | undefined;
  #timerSpeed: number | undefined;

  static override styles = [noticeStyles, focusStyles, carouselStyles];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES), { paused: false, announcement: '' });
    onResize(this, () => {
      this.requestUpdate();
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('resize', this.#onWindowResize);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('resize', this.#onWindowResize);
    this.#setTimer(undefined);
  }

  readonly #onWindowResize = (): void => {
    this.requestUpdate();
  };

  get #sourceType(): string {
    return this.type.toLowerCase();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    restoreDefaults(this, changed);
    const type = this.#sourceType;
    if (isSource(type)) {
      this.#items.request({ type, source: this.source, tokenOrigins: this.tokenOrigins });
    } else if (changed.has('type') && type !== 'passthrough') {
      console.error(`content-carousel: type "${this.type}" is not recognized`);
    }
    if (changed.has('slickOptions')) {
      this.#settings = parseOptions(this.slickOptions);
    }
    this.#options = resolveOptions(this.#settings, window.innerWidth, this.clientWidth);
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (this.#sourceType === 'passthrough') {
      addPageStyles(this, pageCardRules);
    }
    const items = this.#items.data;
    if (items !== this.#shownItems) {
      this.#shownItems = items;
      this.#isAtStart = false;
      this.#triedWith = 0;
    }
    if (this.#triedWith > 0 && this.#slider.wasMoved) {
      this.#isAtStart = true;
    }
    if (!this.#isAtStart && this.#slider.count !== this.#triedWith) {
      const { initialSlide } = this.#options;
      const isThere = this.#slider.goTo(initialSlide, { instant: true });
      this.#triedWith = isThere ? this.#slider.count : 0;
      // The page's own slides can come one by one, but not after the user has moved them
      const isAll = this.#sourceType !== 'passthrough' || this.#slider.count > initialSlide;
      this.#isAtStart = isThere && isAll;
    }
    const { index } = this.#slider.state;
    if (index !== this.#reported) {
      this.#reported = index;
      this.dispatchEvent(new CustomEvent('slide-change', { detail: index }));
    }
    if (this.announcement && this.#slider.count === 0) {
      this.announcement = '';
    }
    this.#setTimer(
      this.#playsByItself && !this.paused && this.#slider.state.last > 0
        ? this.#options.autoplaySpeed
        : undefined,
    );
  }

  get #playsByItself(): boolean {
    return this.#options.autoplay && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  protected override render(): TemplateResult {
    const { arrows, dots, swipe } = this.#options;
    const arrowColor = getComputedStyle(this).getPropertyValue('--cc-slick-arrow-fg-color');
    const classes = [
      'slick-container',
      arrows || dots ? '' : 'without-buttons',
      swipe ? '' : 'without-swipe',
      arrowColor ? 'own-arrow-color' : '',
      this.fitToContainer ? 'responsive' : '',
      isHero(this.#settings) ? 'hero' : '',
      this.#options.variableWidth ? 'variable-width' : '',
    ];
    return html`<div class="content-carousel">
      <div class=${classes.filter(Boolean).join(' ')} tabindex="-1" data-retry-focus>
        <slot name="header"
          >${
            this.heading
              ? html`<div class="heading" role="heading" aria-level=${this.headingLevel}>
                  ${this.heading}
                </div>`
              : nothing
          }</slot
        >
        ${statusNotice(
          this.#isLoading ? catalog.text('status.loading') : this.announcement,
          this.#isLoading,
        )}
        ${this.#renderContent()}
      </div>
    </div>`;
  }

  get #isLoading(): boolean {
    const { data, problem } = this.#items;
    return isSource(this.#sourceType) && data === undefined && problem === undefined;
  }

  #renderContent(): TemplateResult | typeof nothing {
    const type = this.#sourceType;
    if (type === 'passthrough') {
      return this.#renderSlides(
        html`<div class="slick-track"><slot @slotchange=${this.#onWindowResize}></slot></div>`,
      );
    }
    const { data, problem } = this.#items;
    if (problem !== undefined) {
      return problemNotice(catalog, problem, () => {
        this.#items.reload();
      });
    }
    if (this.#isLoading) {
      return nothing;
    }
    if (data === undefined || data.length === 0) {
      return html`<slot name="empty"><p>${this.emptyText || catalog.text('empty')}</p></slot>`;
    }
    const hero = isHero(this.#settings);
    return this.#renderSlides(
      // Safari drops the list role of a list without markers
      html`<ul class="slick-track" role="list">
        ${data.map(
          (item) =>
            html`<li class="slick-slide">${hero ? this.#renderHero(item) : renderCard(item)}</li>`,
        )}
      </ul>`,
    );
  }

  #renderSlides(track: TemplateResult): TemplateResult {
    const { arrows, dots, slidesToShow } = this.#options;
    const { last } = this.#slider.state;
    const moves = last > 0;
    return html`<div class="slick-inner ${arrows && moves ? 'with-arrows' : ''}">
        ${arrows && moves ? this.#renderArrow('previous') : nothing}
        <div
          class="slick-list"
          role="group"
          aria-label=${catalog.text('slides')}
          tabindex=${moves ? '0' : nothing}
          ${styles({ height: this.carouselHeight, '--slides': `${slidesToShow}` })}
          @keydown=${this.#onKeydown}
        >
          ${track}
        </div>
        ${arrows && moves ? this.#renderArrow('next') : nothing}
      </div>
      <div class="slick-controls">
        ${this.#playsByItself && moves ? this.#renderAutoplay() : nothing}
        ${dots && moves ? this.#renderDots() : nothing}
      </div>`;
  }

  #renderArrow(direction: Direction): TemplateResult {
    const enabled = this.#neighbor(direction) !== undefined;
    return html`<button
      type="button"
      class="slick-arrow ${direction === 'next' ? 'slick-next' : 'slick-prev'}"
      aria-label=${catalog.text(direction)}
      aria-disabled=${enabled ? 'false' : 'true'}
      @click=${() => {
        this.#move(this.#neighbor(direction), direction);
      }}
    ></button>`;
  }

  #renderDots(): TemplateResult {
    const { index, last } = this.#slider.state;
    const step = this.#options.slidesToScroll;
    // A carousel with an end also stops where its last slide is in view
    const count = (this.#slider.loops ? Math.floor(last / step) : Math.ceil(last / step)) + 1;
    const stops = Array.from({ length: count }, (_, dot) => Math.min(dot * step, last));
    const current = stops.findLast((stop) => stop <= index);
    return html`<ul class="slick-dots" role="list">
      ${stops.map(
        (stop) =>
          html`<li>
            <button
              type="button"
              aria-label=${this.#position(stop)}
              aria-current=${stop === current ? 'true' : 'false'}
              @click=${() => {
                this.#move(stop);
              }}
            ></button>
          </li>`,
      )}
    </ul>`;
  }

  #renderAutoplay(): TemplateResult {
    return html`<button
      type="button"
      class="slick-autoplay"
      aria-label=${catalog.text(this.paused ? 'play' : 'pause')}
      @click=${() => {
        this.paused = !this.paused;
      }}
    >
      ${this.paused ? icons.play : icons.pause}
    </button>`;
  }

  #renderHero({ imageUrl, altText, title, destinationUrl }: CarouselItem): TemplateResult {
    const caption = altText || title;
    return html`<div class="slick-hero-container">
      <a href=${safeUrl(destinationUrl) ?? nothing} target="_blank" rel="noopener noreferrer">
        ${
          imageUrl === undefined
            ? html`<span class="slick-hero-title" ${styles({ 'text-align': this.textAlign })}
                >${caption}</span
              >`
            : html`<img src=${imageUrl} alt=${caption} ${styles({ height: this.carouselHeight })} />
                ${
                  altText === ''
                    ? nothing
                    : // The picture's text says the same
                      html`<span
                        class="slick-hero-text"
                        aria-hidden="true"
                        ${styles({ 'text-align': this.textAlign })}
                        >${altText}</span
                      >`
                }`
        }
      </a>
    </div>`;
  }

  #slideElements(): HTMLElement[] {
    const slot = this.renderRoot.querySelector<HTMLSlotElement>('.slick-track > slot');
    return slot
      ? slot.assignedElements().filter((element) => element instanceof HTMLElement)
      : [...this.renderRoot.querySelectorAll<HTMLElement>('.slick-slide')];
  }

  #position(index: number): string {
    const total = this.#slider.count;
    return catalog
      .text('slide')
      .replace('{0}', String(index + 1))
      .replace('{1}', String(total));
  }

  /**
   * Where the arrows lead: `slidesToScroll` on, and around the ends of an infinite carousel. One with
   * too few slides for a loop stops at its last slide first.
   */
  #neighbor(direction: Direction): number | undefined {
    const { index, last } = this.#slider.state;
    const step = this.#options.slidesToScroll;
    const { infinite } = this.#options;
    const { loops } = this.#slider;
    if (direction === 'next') {
      if (index + step <= last) {
        return index + step;
      }
      return !loops && index < last ? last : infinite ? 0 : undefined;
    }
    if (index > 0) {
      return Math.max(index - step, 0);
    }
    return infinite ? (loops ? Math.floor(last / step) * step : last) : undefined;
  }

  /** Moves to a slide, counted from 0. */
  goTo(index: number): void {
    if (Number.isInteger(index) && index >= 0 && index < this.#slider.count) {
      this.#move(index);
    }
  }

  #move(index: number | undefined, direction?: Direction): void {
    if (index !== undefined) {
      this.#isAtStart = true;
      this.#slider.goTo(index, { direction });
      this.announcement = this.#position(index);
    }
  }

  readonly #onKeydown = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    // The page's own slides can have fields and controls that need the arrows themselves
    const { target: origin } = event;
    const slide = origin instanceof Element ? origin.closest('.slick-slide') : null;
    if (origin !== event.currentTarget && slide === null) {
      return;
    }
    const rightToLeft = getComputedStyle(this).direction === 'rtl';
    const forward = rightToLeft ? 'ArrowLeft' : 'ArrowRight';
    const backward = rightToLeft ? 'ArrowRight' : 'ArrowLeft';
    if (event.key === forward || event.key === backward) {
      event.preventDefault();
      const direction = event.key === forward ? 'next' : 'previous';
      const target = this.#neighbor(direction);
      if (slide && target !== undefined) {
        // The focus goes along, else it would stay on a link out of view
        const link =
          this.#slideElements()[target]?.querySelector<HTMLElement>('a[href]:not([tabindex])');
        link?.focus({ preventScroll: true });
      }
      this.#move(target, direction);
    }
  };

  /** Moves the slides every `speed` milliseconds, unless the user is at them or wants no motion. */
  #setTimer(speed: number | undefined): void {
    if (speed === this.#timerSpeed) {
      return;
    }
    this.#timerSpeed = speed;
    clearInterval(this.#timer);
    if (speed !== undefined) {
      this.#timer = setInterval(() => {
        const busy = this.matches(':hover, :focus-within') || document.hidden;
        if (!busy && this.#playsByItself) {
          const next = this.#neighbor('next');
          if (next !== undefined) {
            this.#isAtStart = true;
            this.#slider.goTo(next, { direction: 'next' });
          }
        }
      }, speed);
    }
  }
}

function renderCard(item: CarouselItem): TemplateResult {
  const href = safeUrl(item.destinationUrl) ?? nothing;
  const { imageUrl, title, description, altText } = item;
  const classes = [
    'slick-item',
    imageUrl ? 'has-image' : '',
    title ? 'has-title' : '',
    description ? 'has-description' : '',
  ];
  // The picture and the title lead to the same place: one stop for the keyboard, one name
  const decorative = title !== '';
  return html`<div class=${classes.filter(Boolean).join(' ')}>
    ${
      imageUrl === undefined
        ? nothing
        : html`<a
            href=${href}
            class="slick-link slick-image"
            target="_blank"
            rel="noopener noreferrer"
            tabindex=${decorative ? '-1' : nothing}
            aria-hidden=${decorative ? 'true' : nothing}
            ><img src=${imageUrl} alt=${decorative ? '' : altText}
          /></a>`
    }
    ${
      title === ''
        ? nothing
        : html`<a
            href=${href}
            class="slick-link slick-title"
            target="_blank"
            rel="noopener noreferrer"
            >${title}</a
          >`
    }
    ${description === '' ? nothing : html`<p class="slick-item-description">${description}</p>`}
  </div>`;
}

define('content-carousel', ContentCarousel);

declare global {
  interface HTMLElementTagNameMap {
    'content-carousel': ContentCarousel;
  }
}
