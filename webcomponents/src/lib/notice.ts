import { css, html, type TemplateResult } from 'lit';
import type { Catalog } from './messages';
import type { ProblemKind } from './portal-api';

/**
 * What to show in place of data that could not be read, with a button to try again. The focus then
 * goes to the element with the attribute `data-retry-focus`.
 */
export function problemNotice(
  catalog: Catalog,
  problem: ProblemKind,
  retry: () => void,
): TemplateResult {
  return html`<div class="notice" role="alert">
    <p>${catalog.text(`status.${problem}`)}</p>
    <button
      type="button"
      class="retry"
      @click=${(event: Event) => {
        const root = event.composedPath().find((node) => node instanceof ShadowRoot);
        retry();
        // The button that had the focus goes away
        root?.querySelector<HTMLElement>('[data-retry-focus]')?.focus();
      }}
    >
      ${catalog.text('status.retry')}
    </button>
  </div>`;
}

/**
 * The place for short news, such as "Loading…". It stays in the page while its text changes, because
 * a screen reader reads the changes of an element that it knows. News that can be seen anyway, such as
 * where the slides are, is for the screen reader alone (`isShown` false).
 */
export function statusNotice(text: string, isShown = true): TemplateResult {
  // As a property, because space around the text would keep `:empty` from matching
  return html`<p
    class="${isShown ? 'notice' : 'visually-hidden'} status"
    role="status"
    .textContent=${text}
  ></p>`;
}

export const noticeStyles = css`
  .notice {
    margin: 0;
    padding: 12px;
    line-height: 1.4;
    text-align: start;
  }

  .status:empty {
    padding: 0;
  }

  .notice p {
    margin: 0 0 8px;
  }

  .retry {
    font: inherit;
    padding: 4px 12px;
    color: #212529;
    background: #fff;
    border: 1px solid #6c757d;
    border-radius: 4px;
    cursor: pointer;
  }
`;

/** A focus ring that shows on light and dark backgrounds. */
export const focusStyles = css`
  :focus-visible {
    outline: 2px solid #fff;
    outline-offset: 0;
    box-shadow: 0 0 0 4px #0b57d0;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }

  :host {
    display: block;
  }

  :host([hidden]) {
    display: none;
  }
`;
