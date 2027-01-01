import { css, html, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import { plainText } from '../../lib/plain-text';
import { defaults, number, text } from '../../lib/properties';
import { onResize } from '../../lib/resize';
import { EscoElement } from './esco-element';

const PROPERTIES = {
  message: text('message'),
  lineClamp: number('line-clamp', 0),
  lineHeight: text('line-height', '22px'),
  endChar: text('end-char', '...'),
  endHtml: text('end-html'),
};

const waiting = new Set<EscoEllipsis>();

/**
 * Cuts the texts that wait for it, all in one frame: a page can have hundreds, and measuring one
 * after changing another would make the browser lay out the page each time.
 */
function fitAll(): void {
  const elements = [...waiting].filter((element) => element.isConnected);
  waiting.clear();
  for (const element of elements) {
    element.empty();
  }
  const heights = elements.map((element) => element.clientHeight);
  for (const [index, element] of elements.entries()) {
    element.fit(heights[index] ?? 0);
  }
}

/**
 * `<esco-ellipsis>`: a text cut to the whole lines that fit in the parent's height, or to
 * `line-clamp` lines. The browser cuts it, unless `end-char` or `end-html` ask for another ending.
 * A screen reader gets the whole text.
 */
export class EscoEllipsis extends EscoElement {
  static override properties = { ...EscoElement.properties, ...PROPERTIES };

  declare message: string;
  declare lineClamp: number;
  declare lineHeight: string;
  declare endChar: string;
  declare endHtml: string;

  static override styles = [
    ...EscoElement.styles,
    css`
      :host {
        height: 100%;
      }

      .shown {
        display: -webkit-box;
        overflow: hidden;
        overflow-wrap: anywhere;
        -webkit-box-orient: vertical;
      }

      .shown[hidden] {
        display: none;
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES));
    onResize(this, () => {
      this.#wait();
    });
  }

  protected override render(): TemplateResult {
    return html`<div class="shown"></div>
      <span class="visually-hidden"></span>`;
  }

  protected override updated(): void {
    this.#wait();
  }

  #wait(): void {
    if (waiting.size === 0) {
      requestAnimationFrame(fitAll);
    }
    waiting.add(this);
  }

  get #shown(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>('.shown')!;
  }

  /** Takes the text out, so that the element's height is what its parent gives it. */
  empty(): void {
    this.#shown.hidden = true;
  }

  /** Shows as many lines of the text as fit in the height; all without a height. */
  fit(height: number): void {
    const shown = this.#shown;
    const message = plainText(this.message);
    const line = Number.parseFloat(this.lineHeight) || 22;
    const room = height === 0 ? Infinity : Math.max(1, Math.floor(height / line));
    const lines = this.lineClamp > 0 ? Math.min(this.lineClamp, room) : room;
    const ending = this.endChar + plainText(this.endHtml);
    shown.hidden = false;
    shown.textContent = message;
    shown.style.lineHeight = `${line}px`;
    const byBrowser = ending === '...' || ending === '…';
    shown.style.setProperty(
      '-webkit-line-clamp',
      byBrowser && lines !== Infinity ? `${lines}` : 'none',
    );
    const isCut =
      !byBrowser && lines !== Infinity && this.#cut(shown, message, ending, lines * line);
    this.renderRoot.querySelector('.visually-hidden')!.textContent = isCut ? message : '';
    if (isCut) {
      shown.setAttribute('aria-hidden', 'true');
    } else {
      shown.removeAttribute('aria-hidden');
    }
  }

  /** Finds the longest start of the text that fits with its ending, by halving. */
  #cut(shown: HTMLElement, message: string, ending: string, height: number): boolean {
    if (shown.offsetHeight <= height) {
      return false;
    }
    let [longest, tooLong] = [0, message.length];
    while (tooLong - longest > 1) {
      const half = Math.floor((longest + tooLong) / 2);
      shown.textContent = message.slice(0, half).trimEnd() + ending;
      if (shown.offsetHeight <= height) {
        longest = half;
      } else {
        tooLong = half;
      }
    }
    shown.textContent = message.slice(0, longest).trimEnd() + ending;
    return true;
  }
}

define('esco-ellipsis', EscoEllipsis);
