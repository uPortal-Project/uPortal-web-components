import type { LitElement, ReactiveController } from 'lit';

/** Tells which slots the page fills. It can do so later, also while a menu is open. */
export class Slots implements ReactiveController {
  readonly #host: LitElement;
  readonly #observer = new MutationObserver(() => {
    this.#host.requestUpdate();
  });

  constructor(host: LitElement) {
    this.#host = host;
    host.addController(this);
  }

  has(name: string): boolean {
    return [...this.#host.children].some((child) => child.slot === name);
  }

  hostConnected(): void {
    this.#observer.observe(this.#host, {
      childList: true,
      subtree: true,
      attributeFilter: ['slot'],
    });
    // They may have changed while the element was not on the page
    this.#host.requestUpdate();
  }

  hostDisconnected(): void {
    this.#observer.disconnect();
  }
}
