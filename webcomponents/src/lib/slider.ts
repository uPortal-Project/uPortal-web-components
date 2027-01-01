import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { dragToScroll } from './drag-to-scroll';

/** Where a slider can go, measured from its layout. */
export interface SliderState {
  /** The slide at the start of the list. */
  readonly index: number;
  /** The last slide that can be at the start; 0 when every slide fits. */
  readonly last: number;
}

export interface SliderOptions {
  /** Whether the first slide follows the last one. */
  readonly loops?: () => boolean;
  /** Whether a mouse can drag the row. */
  readonly draggable?: () => boolean;
}

export type Direction = 'next' | 'previous';

/** A slide's place in the row, in pixels along the reading direction, with its margins. */
interface Place {
  readonly slide: HTMLElement;
  readonly start: number;
  readonly size: number;
}

/** Layout is measured in fractions of a pixel; less than this is not a distance. */
const TOLERANCE = 2;
/** How long after the last scroll event a row stands still, in browsers without `scrollend`. */
const STILL = 150;
/** How often to look whether a row that is scaled to nothing has appeared. */
const APPEARANCE = 200;
const INTERRUPTIONS = ['wheel', 'touchstart', 'pointerdown', 'focusin'] as const;

/**
 * Moves a row of slides that scrolls sideways. The browser scrolls it, so touch, wheel, focus and
 * right-to-left pages work without code; this controller measures where the row is, scrolls it to a
 * slide and lets a mouse drag it. The host renders again when {@link state} changes.
 *
 * A row that loops has no copies of its slides, which would be there twice for a screen reader. The
 * list can scroll four rows far, which `.loops::after` in its style sheet makes room for (`--loop` is
 * the length of one), and each slide is moved by whole rows
 * to where it is closest to the view. When the row stands still it goes back to the second of the
 * four, which looks the same. Such a
 * row does not use CSS scroll snapping, which would follow the slides that move; it aligns itself when
 * it stands still.
 */
export class Slider implements ReactiveController {
  readonly #host: ReactiveControllerHost;
  readonly #list: () => HTMLElement | null;
  readonly #slides: () => readonly HTMLElement[];
  readonly #options: SliderOptions;
  /** How far each slide of a loop is moved, and the styles of the page that this replaced. */
  readonly #shifts = new Map<
    HTMLElement,
    { shift: number; translate: string; transition: string }
  >();
  #observed: HTMLElement | undefined;
  #listening = new AbortController();
  #state: SliderState = { index: 0, last: 0 };
  #places: readonly Place[] = [];
  /** The length of a row that loops, else 0. */
  #loop = 0;
  /** Where a scroll under way will end, so that another click counts from there. */
  #target: number | undefined;
  /** The list's width when its places were measured; with another one they are out of date. */
  #width = 0;
  #wasMoved = false;
  #isDragging = false;
  #isTouched = false;
  /** The user or the focus cut a scroll short, and the browser may not tell when the row stands still. */
  #isCutShort = false;
  #still: ReturnType<typeof setTimeout> | undefined;
  #frame = 0;
  #appearance: ReturnType<typeof setTimeout> | undefined;
  readonly #resizes = new ResizeObserver(() => {
    // In the next frame, so that a change does not happen while the browser reports sizes
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(() => {
      this.#measure();
    });
  });

  constructor(
    host: ReactiveControllerHost,
    list: () => HTMLElement | null,
    slides: () => readonly HTMLElement[],
    options: SliderOptions = {},
  ) {
    this.#host = host;
    this.#list = list;
    this.#slides = slides;
    this.#options = options;
    host.addController(this);
  }

  get state(): SliderState {
    return this.#target === undefined
      ? this.#state
      : { index: Math.min(this.#target, this.#state.last), last: this.#state.last };
  }

  /** Whether the user has moved the row, with a finger, the wheel, a mouse or the focus. */
  get wasMoved(): boolean {
    return this.#wasMoved;
  }

  /** Whether the first slide follows the last one: the option, when there are slides enough. */
  get loops(): boolean {
    return this.#loop > 0;
  }

  /** How many slides are displayed. */
  get count(): number {
    return this.#slides().filter((slide) => slide.getClientRects().length > 0).length;
  }

  hostConnected(): void {
    // Listens again after the element moved in the page
    this.#host.requestUpdate();
  }

  hostUpdated(): void {
    const list = this.#list() ?? undefined;
    if (list !== this.#observed) {
      this.hostDisconnected();
      this.#observed = list;
      if (list) {
        this.#listen(list);
      }
    }
    // Observing an element again reports its size once more, which measures the row again
    this.#resizes.disconnect();
    for (const element of [list, ...this.#slides()]) {
      if (element) {
        this.#resizes.observe(element);
      }
    }
  }

  hostDisconnected(): void {
    this.#resizes.disconnect();
    clearTimeout(this.#appearance);
    cancelAnimationFrame(this.#frame);
    clearTimeout(this.#still);
    this.#listening.abort();
    this.#observed = undefined;
    this.#target = undefined;
    this.#isDragging = false;
    this.#isTouched = false;
    this.#isCutShort = false;
    this.#width = 0;
    this.#putSlidesBack();
  }

  #listen(list: HTMLElement): void {
    this.#listening = new AbortController();
    const { signal } = this.#listening;
    list.addEventListener('scroll', this.#onScroll, { passive: true, signal });
    list.addEventListener('scrollend', this.#onStill, { signal });
    for (const type of INTERRUPTIONS) {
      list.addEventListener(type, this.#onInterrupted, { passive: true, signal });
    }
    for (const type of ['touchend', 'touchcancel'] as const) {
      list.addEventListener(type, this.#onReleased, { passive: true, signal });
    }
    dragToScroll(list, {
      signal,
      isEnabled: () => this.#state.last > 0 && (this.#options.draggable?.() ?? true),
      onStart: () => {
        this.#wasMoved = true;
        this.#isDragging = true;
        this.#target = undefined;
        this.#snap(list, false);
      },
      onMove: () => {
        this.#recenter(list);
      },
      onEnd: (forward) => {
        this.#isDragging = false;
        this.#goToNearest(list, forward);
      },
    });
  }

  /**
   * Scrolls a slide to the start of the list, at once when the user wants less motion. A row that
   * loops goes there in the `direction`, if given. False when there is no such slide or the list is
   * not displayed.
   */
  goTo(
    index: number,
    { instant = false, direction }: { instant?: boolean; direction?: Direction | undefined } = {},
  ): boolean {
    this.#measure();
    const list = this.#list();
    const target = Math.max(0, Math.min(index, this.#state.last));
    const place = this.#places[target];
    if (!list || list.clientWidth === 0 || place === undefined) {
      return false;
    }
    this.#recenter(list);
    let distance = place.start - this.#scrolled(list);
    if (this.#loop > 0) {
      // From the slide in the same row as the view, one row on or back for the direction
      distance += this.#loop;
      if (this.#isUnderWay && Math.abs(distance) < TOLERANCE) {
        // Back before the row has moved: not all the way around
        distance = 0;
      } else if (direction === 'next' && distance < TOLERANCE) {
        distance += this.#loop;
      } else if (direction === 'previous' && distance > -TOLERANCE) {
        distance -= this.#loop;
      }
    }
    this.#scroll(list, target, distance, instant);
    return true;
  }

  #scroll(list: HTMLElement, target: number, distance: number, instant = false): void {
    const { index } = this.state;
    const isUnderWay = this.#isUnderWay;
    this.#target = target;
    this.#snap(list, false);
    const isStill = instant || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (Math.abs(distance) >= 1) {
      list.scrollBy({
        left: this.#isRightToLeft(list) ? -distance : distance,
        behavior: isStill ? 'instant' : 'smooth',
      });
    } else if (isUnderWay) {
      this.#halt(list);
    }
    if (!isStill && isUnderWay && Math.abs(distance) < 1) {
      // The row can have moved a little that the script does not see yet
      this.#waitUntilStill();
    } else if (isStill || Math.abs(distance) < 1) {
      this.#onStill();
    }
    if (this.state.index !== index) {
      this.#host.requestUpdate();
    }
  }

  /** Whether a scroll goes on, also one that the focus or the user cut short. */
  get #isUnderWay(): boolean {
    return this.#target !== undefined || this.#isCutShort;
  }

  /** Ends a smooth scroll where the row is. Firefox goes on unless the place changes. */
  #halt(list: HTMLElement): void {
    const { scrollLeft } = list;
    list.scrollLeft = scrollLeft + 1;
    if (list.scrollLeft === scrollLeft) {
      list.scrollLeft = scrollLeft - 1;
    }
    list.scrollLeft = scrollLeft;
  }

  /** After a drag: to the next slide in its direction, or back when it was hardly one. */
  #goToNearest(list: HTMLElement, forward: boolean | undefined): void {
    const scrolled = this.#scrolled(list);
    const { last } = this.#state;
    const distances = this.#places
      .slice(0, last + 1)
      .map((place) => this.#shifted(place, list).start - scrolled);
    const wanted = distances.map((distance) => {
      const isBehind = forward === true ? distance < 0 : forward === false && distance > 0;
      return isBehind ? Infinity : Math.abs(distance);
    });
    const nearest = wanted.indexOf(Math.min(...wanted));
    // Past the last stop of a row with an end there is nothing in the direction
    const target = wanted[nearest] === Infinity ? (forward ? last : 0) : nearest;
    this.#scroll(list, target, distances[target] ?? 0);
  }

  #isRightToLeft(list: HTMLElement): boolean {
    return getComputedStyle(list).direction === 'rtl';
  }

  #scrolled(list: HTMLElement): number {
    // Right to left it counts down from 0
    return Math.abs(list.scrollLeft);
  }

  /** The slides' places without the rows that a loop moves them by. */
  #layOut(list: HTMLElement): Place[] {
    const box = list.getBoundingClientRect();
    // Boxes are as large as they are shown, scrolling is not: they differ when the page is scaled
    const scale = box.width / (Number.parseFloat(getComputedStyle(list).width) || box.width);
    const rightToLeft = this.#isRightToLeft(list);
    const scrolled = this.#scrolled(list);
    return this.#slides()
      .filter((slide) => slide.getClientRects().length > 0)
      .map((slide) => {
        const { left, right, width } = slide.getBoundingClientRect();
        const { marginInlineStart, marginInlineEnd } = getComputedStyle(slide);
        const before = Number.parseFloat(marginInlineStart) || 0;
        const after = Number.parseFloat(marginInlineEnd) || 0;
        return {
          slide,
          start:
            (rightToLeft ? box.right - right : left - box.left) / scale +
            scrolled -
            before -
            (this.#shifts.get(slide)?.shift ?? 0),
          size: width / scale + before + after,
        };
      });
  }

  /** A place moved by whole rows to where it is closest to the middle of the view. */
  #shifted({ slide, start, size }: Place, list: HTMLElement): Place & { shift: number } {
    if (this.#loop === 0) {
      return { slide, start, size, shift: 0 };
    }
    const middle = this.#scrolled(list) + list.clientWidth / 2;
    const shift = Math.round((middle - start - size / 2) / this.#loop) * this.#loop;
    return { slide, start: start + shift, size, shift };
  }

  #moveSlides(list: HTMLElement): void {
    const sign = this.#isRightToLeft(list) ? -1 : 1;
    for (const place of this.#places) {
      const { slide, shift } = this.#shifted(place, list);
      const { translate, transition } = this.#shifts.get(slide) ?? slide.style;
      if (
        !this.#shifts.has(slide) &&
        /\b(all|translate)\b/.test(getComputedStyle(slide).transitionProperty)
      ) {
        // The slide would travel across the whole row
        slide.style.transition = 'none';
      }
      slide.style.translate = `${sign * shift}px`;
      this.#shifts.set(slide, { shift, translate, transition });
    }
  }

  /** Undoes what a loop did to the slides, except to those that stay in it. */
  #putSlidesBack(staying: readonly HTMLElement[] = []): void {
    for (const [slide, { translate, transition }] of this.#shifts) {
      if (!staying.includes(slide)) {
        slide.style.translate = translate;
        slide.style.transition = transition;
        this.#shifts.delete(slide);
      }
    }
  }

  /** Goes back to the second row of a loop, which looks the same. */
  #recenter(list: HTMLElement): void {
    if (this.#loop === 0) {
      return;
    }
    const scrolled = this.#scrolled(list);
    const centered = (scrolled % this.#loop) + this.#loop;
    if (Math.abs(centered - scrolled) > TOLERANCE) {
      list.scrollLeft = this.#isRightToLeft(list) ? -centered : centered;
    }
    this.#moveSlides(list);
  }

  readonly #onScroll = (): void => {
    const list = this.#list();
    if (!list || list.clientWidth !== this.#width) {
      return;
    }
    if (this.#loop > 0) {
      this.#moveSlides(list);
    }
    this.#findIndex(list);
    clearTimeout(this.#still);
    if (this.#isCutShort || !('onscrollend' in list)) {
      this.#waitUntilStill();
    }
  };

  /** Counts the row as still when no scroll event comes for a moment. */
  #waitUntilStill(): void {
    clearTimeout(this.#still);
    this.#still = setTimeout(this.#onStill, STILL);
  }

  /** How far the row still is from a slide, or from its end when the slide is past that. */
  #distanceTo(list: HTMLElement, index: number): number {
    const place = this.#places[index];
    if (!place) {
      return 0;
    }
    const { start } = this.#shifted(place, list);
    const furthest = list.scrollWidth - list.clientWidth;
    return Math.min(start, furthest) - this.#scrolled(list);
  }

  readonly #onStill = (event?: Event): void => {
    const list = this.#list();
    if (!list || this.#isDragging || this.#isTouched || list.clientWidth !== this.#width) {
      return;
    }
    if (this.#target !== undefined) {
      const distance = this.#distanceTo(list, this.#target);
      if (Math.abs(distance) > TOLERANCE) {
        if (event) {
          // The end of an earlier scroll, which this one replaced: wait whether it goes on
          this.#waitUntilStill();
          return;
        }
        list.scrollBy({
          left: this.#isRightToLeft(list) ? -distance : distance,
          behavior: 'instant',
        });
      }
    }
    const wasCutShort = this.#isCutShort;
    this.#isCutShort = false;
    this.#recenter(list);
    const wasMoving = this.#target !== undefined;
    this.#target = undefined;
    this.#findIndex(list);
    this.#snap(list, true);
    if ((this.#loop > 0 || wasCutShort) && !wasMoving) {
      // The user or the focus moved it, and nothing snaps it to a slide
      const distance = this.#distanceTo(list, this.#state.index);
      if (Math.abs(distance) > TOLERANCE) {
        this.#scroll(list, this.#state.index, distance);
      }
    }
  };

  /** Lets the browser stop the row at a slide, but not while a script moves it, nor in a loop. */
  #snap(list: HTMLElement, snaps: boolean): void {
    list.style.scrollSnapType = snaps && this.#loop === 0 ? '' : 'none';
  }

  readonly #onReleased = (): void => {
    this.#isTouched = false;
    this.#waitUntilStill();
  };

  readonly #onInterrupted = (event: Event): void => {
    // A mouse that presses may start to drag; it does not move the row by itself
    if (event instanceof PointerEvent && event.pointerType === 'mouse') {
      return;
    }
    this.#wasMoved = true;
    this.#isTouched ||= event.type === 'touchstart';
    if (this.#target !== undefined || event.type === 'focusin') {
      this.#isCutShort = true;
      this.#waitUntilStill();
    }
    this.#target = undefined;
    const list = this.#list();
    if (list) {
      this.#snap(list, true);
      this.#findIndex(list);
    }
  };

  /** Reads the layout again, as after a slide was added or the list got another size. */
  #measure(): void {
    const list = this.#list();
    if (!list || list.clientWidth === 0) {
      // Not displayed: it keeps the place it had
      return;
    }
    clearTimeout(this.#appearance);
    if (list.getBoundingClientRect().width === 0) {
      // Scaled to nothing, as in a dialog that grows. The browser does not tell when that changes
      this.#appearance = setTimeout(() => {
        this.#measure();
      }, APPEARANCE);
      return;
    }
    const { index } = this.state;
    this.#putSlidesBack(this.#slides());
    this.#places = this.#layOut(list);
    const end = this.#places.reduce(
      (longest, { start, size }) => Math.max(longest, start + size),
      0,
    );
    const largest = Math.max(0, ...this.#places.map(({ size }) => size));
    // A shorter row would leave a gap where the slides go from one end to the other
    const isLong = end >= list.clientWidth + largest - TOLERANCE;
    const loop = isLong && end > list.clientWidth + TOLERANCE && this.#options.loops?.() ? end : 0;
    const isOther = Math.abs(loop - this.#loop) > TOLERANCE || (loop === 0) !== (this.#loop === 0);
    // Also true when the element comes back to the page, where the browser starts it at 0
    const isResized = this.#width !== list.clientWidth;
    this.#width = list.clientWidth;
    if (isResized && !this.#isDragging) {
      // A scroll under way ends at once, where it was going
      this.#target = undefined;
    }
    if ((loop === 0) !== (this.#loop === 0)) {
      this.#host.requestUpdate();
    }
    this.#loop = loop;
    if (loop === 0) {
      this.#putSlidesBack();
    }
    this.#snap(list, this.#target === undefined && !this.#isDragging);
    list.classList.toggle('loops', loop > 0);
    list.style.setProperty('--loop', `${loop}px`);
    const isMoving = this.#target !== undefined || this.#isDragging;
    if ((isResized || isOther) && !isMoving) {
      const start = (this.#places[index]?.start ?? 0) + loop;
      list.scrollLeft = this.#isRightToLeft(list) ? -start : start;
    }
    if (loop > 0) {
      this.#moveSlides(list);
    }
    this.#findIndex(list);
    if (this.#target !== undefined) {
      // A scroll ends without an event when the list is hidden meanwhile
      this.#waitUntilStill();
    }
  }

  #findIndex(list: HTMLElement): void {
    if (this.#places.length === 0) {
      this.#target = undefined;
      this.#setState({ index: 0, last: 0 });
      return;
    }
    const scrolled = this.#scrolled(list);
    const distances = this.#places.map((place) =>
      Math.abs(this.#shifted(place, list).start - scrolled),
    );
    const nearest = distances.indexOf(Math.min(...distances));
    if (this.#loop > 0) {
      this.#setState({ index: nearest, last: this.#places.length - 1 });
      return;
    }
    const furthest = list.scrollWidth - list.clientWidth;
    const reachable = this.#places.findIndex(({ start }) => start >= furthest - TOLERANCE);
    const last = reachable === -1 ? this.#places.length - 1 : reachable;
    // At the end the row can stop between two slides
    const index = furthest - scrolled <= TOLERANCE ? last : Math.min(nearest, last);
    this.#setState({ index, last });
  }

  #setState(state: SliderState): void {
    if (state.index !== this.#state.index || state.last !== this.#state.last) {
      this.#state = state;
      this.#host.requestUpdate();
    }
  }
}
