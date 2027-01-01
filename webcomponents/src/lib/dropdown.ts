import type { LitElement, ReactiveController } from 'lit';

/**
 * A button that opens something below it: it closes on Escape, on a click elsewhere, and when the
 * focus moves on. The opened part has the id `menu` in the element's shadow root, and stays inside a
 * narrow window.
 */
export class Dropdown implements ReactiveController {
  readonly #host: LitElement;
  #isOpen = false;

  constructor(host: LitElement) {
    this.#host = host;
    host.addController(this);
    host.addEventListener('focusout', this.#onFocusout);
  }

  get isOpen(): boolean {
    return this.#isOpen;
  }

  readonly toggle = (): void => {
    this.#set(!this.#isOpen);
  };

  #set(isOpen: boolean): void {
    if (isOpen !== this.#isOpen) {
      this.#isOpen = isOpen;
      this.#host.requestUpdate();
    }
  }

  hostConnected(): void {
    document.addEventListener('click', this.#onDocumentClick);
    document.addEventListener('keydown', this.#onKeydown);
    window.addEventListener('resize', this.#keepInView);
  }

  hostDisconnected(): void {
    document.removeEventListener('click', this.#onDocumentClick);
    document.removeEventListener('keydown', this.#onKeydown);
    window.removeEventListener('resize', this.#keepInView);
  }

  hostUpdated(): void {
    this.#keepInView();
  }

  readonly #onDocumentClick = (event: MouseEvent): void => {
    if (!event.composedPath().includes(this.#host)) {
      this.#set(false);
    }
  };

  readonly #onKeydown = (event: KeyboardEvent): void => {
    // Also when the page has prevented the key's default, as the portal's header does
    if (event.key === 'Escape' && this.#isOpen) {
      this.#set(false);
      this.#host.renderRoot.querySelector<HTMLElement>('[aria-expanded]')?.focus();
    }
  };

  /** Moves the menu sideways when a part of it would be outside a narrow window. */
  readonly #keepInView = (): void => {
    // `renderRoot` is there after the first update
    const menu = this.#host.shadowRoot?.querySelector<HTMLElement>('#menu');
    if (menu) {
      menu.style.translate = 'none';
      const { left, right } = menu.getBoundingClientRect();
      const { clientWidth } = document.documentElement;
      const shift = left < 8 ? 8 - left : Math.min(0, clientWidth - 8 - right);
      menu.style.translate = `${shift}px`;
    }
  };

  /** Whether the host is somewhere in a node, shadow roots included. */
  #isIn(ancestor: Node): boolean {
    let root = this.#host.getRootNode();
    let inside = ancestor.contains(this.#host);
    while (!inside && root instanceof ShadowRoot) {
      inside = ancestor.contains(root.host);
      root = root.host.getRootNode();
    }
    return inside;
  }

  readonly #onFocusout = ({ relatedTarget }: FocusEvent): void => {
    // A click on plain text gives the focus to what is around the menu, such as <main tabindex="-1">
    if (
      relatedTarget instanceof Node &&
      !this.#host.contains(relatedTarget) &&
      !this.#isIn(relatedTarget)
    ) {
      this.#set(false);
    }
  };
}
