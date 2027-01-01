import type { LitElement } from 'lit';

/**
 * Keeps the focus among an element's cards. When the card with the focus goes away, as a favorite
 * does when its star is clicked, the next card gets it, else the one before, else `fallback`.
 */
export function keepCardFocus(host: LitElement, fallback?: () => HTMLElement | null): void {
  let focused: { element: Element; index: number } | undefined;
  const cards = () => [
    ...(host.shadowRoot?.querySelectorAll<HTMLElement>('esco-portlet-card') ?? []),
  ];
  host.addController({
    hostUpdate: () => {
      const element = host.shadowRoot?.activeElement;
      focused = element
        ? { element, index: cards().findIndex((card) => card === element) }
        : undefined;
    },
    hostUpdated: () => {
      if (focused && !focused.element.isConnected) {
        const left = cards();
        const next = left[Math.min(Math.max(focused.index, 0), left.length - 1)];
        (next ?? fallback?.())?.focus();
      }
      focused = undefined;
    },
  });
}
