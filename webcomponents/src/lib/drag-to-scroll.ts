export interface DragOptions {
  readonly signal: AbortSignal;
  readonly isEnabled: () => boolean;
  readonly onStart: () => void;
  readonly onMove: () => void;
  /** With whether the drag went along the reading direction; undefined when it was too short. */
  readonly onEnd: (forward: boolean | undefined) => void;
}

/** A press that moves less than this is a click. */
const CLICK = 5;
/** A drag shorter than this goes back. */
const SHORT = 30;
/** What needs the mouse for itself. */
const OWN_USE =
  'input, textarea, select, button, audio, video, iframe, [contenteditable], [draggable="true"]';

/** Lets a mouse drag a list that scrolls sideways. Fingers and pens scroll it without this. */
export function dragToScroll(list: HTMLElement, options: DragOptions): void {
  const { signal } = options;
  let drag: { id: number; from: number; x: number; isMoving: boolean } | undefined;

  const usesMouse = (event: Event) =>
    event
      .composedPath()
      .some((target) => target instanceof Element && target !== list && target.matches(OWN_USE));

  const end = (event: PointerEvent) => {
    const ended = drag;
    if (ended?.id !== event.pointerId) {
      return;
    }
    drag = undefined;
    if (ended.isMoving) {
      list.style.cursor = '';
      const moved = event.clientX - ended.from;
      const isRightToLeft = getComputedStyle(list).direction === 'rtl';
      options.onEnd(Math.abs(moved) < SHORT ? undefined : moved < 0 !== isRightToLeft);
      // The release is no click on the link under it. The click, if any, comes before the timer.
      const click = new AbortController();
      list.addEventListener(
        'click',
        (released) => {
          released.preventDefault();
          released.stopPropagation();
        },
        { capture: true, signal: click.signal },
      );
      setTimeout(() => {
        click.abort();
      });
    }
  };

  signal.addEventListener('abort', () => {
    drag = undefined;
    list.style.cursor = '';
  });
  list.addEventListener(
    'pointerdown',
    (event) => {
      if (
        event.pointerType === 'mouse' &&
        event.button === 0 &&
        // Opens a menu on macOS
        !event.ctrlKey &&
        options.isEnabled() &&
        !usesMouse(event)
      ) {
        drag = { id: event.pointerId, from: event.clientX, x: event.clientX, isMoving: false };
      }
    },
    { signal },
  );
  // On the window: the mouse can leave the list before it has moved far enough for a drag
  window.addEventListener(
    'pointermove',
    (event) => {
      if (drag?.id !== event.pointerId) {
        return;
      }
      if ((event.buttons & 1) === 0) {
        // The release happened where the page could not see it, as in a menu of the browser
        end(event);
        return;
      }
      if (!drag.isMoving && Math.abs(event.clientX - drag.from) > CLICK) {
        drag.isMoving = true;
        list.setPointerCapture(event.pointerId);
        list.style.cursor = 'grabbing';
        document.getSelection()?.removeAllRanges();
        options.onStart();
      }
      if (drag.isMoving) {
        const scale = list.getBoundingClientRect().width / list.offsetWidth || 1;
        list.scrollLeft -= (event.clientX - drag.x) / scale;
        drag.x = event.clientX;
        options.onMove();
      }
    },
    { signal },
  );
  window.addEventListener('pointerup', end, { signal });
  window.addEventListener('pointercancel', end, { signal });
  list.addEventListener(
    'selectstart',
    (event) => {
      if (drag) {
        event.preventDefault();
      }
    },
    { signal },
  );
  // The browser would drag a link or picture away itself
  list.addEventListener(
    'dragstart',
    (event) => {
      if (drag) {
        event.preventDefault();
      }
    },
    { signal },
  );
}
