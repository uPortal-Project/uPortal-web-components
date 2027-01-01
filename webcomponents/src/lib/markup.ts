import type { LitElement, ReactiveController } from 'lit';
import { cleanCss } from './clean-css';
import { cleanHtml, stylesIn, type FoundStyle } from './clean-html';
import { parseHtml } from './parse-html';
import { runAgain, startWork, type Work } from './patience';
import { fetchStyles } from './portal-api';

export interface MarkupOptions {
  /** Shows it as it is. */
  readonly isRaw: boolean;
  /** Whether it comes from the page's own origin. Then forms, styles and named elements stay. */
  readonly isOwn: boolean;
  /** The other origins that forms may post to, separated by spaces. */
  readonly formOrigins: string;
  /** Names of custom elements that the page lets the markup use, separated by spaces. */
  readonly customElements: string;
}

/** A portlet that shows portlets could show itself, and its templates could read what the user can. */
const RENDERERS = /^(?:content-(?:portlet|widget)-renderer|dashboard-(?:carousel|content-grid))$/;

/** The style sheets of one portlet that count. */
const SHEETS = 50;

function clean(
  html: string | DocumentFragment,
  { isOwn, formOrigins, customElements }: MarkupOptions,
  isInForm: boolean,
  checkTime: Work,
): DocumentFragment {
  const named = customElements.split(/\s+/);
  return cleanHtml(
    html,
    {
      profile: 'portlet',
      fieldsOnly: !isOwn || isInForm,
      formOrigins,
      keepsElement: (name) => isOwn && named.includes(name) && !RENDERERS.test(name),
    },
    checkTime,
  );
}

/**
 * Cleans a part of the markup by itself. What it leaves open ends there, and so it cannot make the
 * markup after it a part of an address.
 */
export function cleanPart(
  html: string,
  options: MarkupOptions,
  isInForm: boolean,
  checkTime: Work,
): string {
  const container = document.implementation.createHTMLDocument().createElement('div');
  container.append(clean(html, options, isInForm, checkTime));
  for (const field of container.querySelectorAll('[form]')) {
    // It could join a form of the markup around it. A field in a form can hide the method
    Element.prototype.removeAttribute.call(field, 'form');
  }
  for (const form of container.querySelectorAll('form[id]')) {
    // Fields of the markup around it could join this one.
    Element.prototype.removeAttribute.call(form, 'id');
  }
  return container.innerHTML;
}

const isSame = (one: FoundStyle, other: FoundStyle) =>
  one.href !== undefined && one.href === other.href && one.media === other.media;

/** The text of a style sheet with where it is, or undefined for one of another origin. */
async function loadStyle({ css, href = '' }: FoundStyle) {
  return css === undefined ? fetchStyles(href) : { css, base: document.baseURI };
}

/**
 * Fills the element with the class `foreign-content` in a component's shadow root with markup from
 * elsewhere: cleaned, or as it is when the page wants it raw. The nodes stay until the markup or an
 * option changes, so a form keeps what the user typed.
 */
export class Markup implements ReactiveController {
  readonly #host: LitElement;
  readonly #failure: () => string;
  #filled: Element | undefined;
  #shown = '';
  /** The style sheets of the markup, among those of the component and of elements in the markup. */
  #sheets: readonly CSSStyleSheet[] = [];

  /** `failure` gives the text for markup that cannot be shown. */
  constructor(host: LitElement, failure: () => string) {
    this.#host = host;
    this.#failure = failure;
    host.addController(this);
  }

  // A controller has to have a method of its life cycle
  hostConnected(): void {}

  /** For `updated`: the content that the component rendered an element for. */
  show(html: string, options: MarkupOptions, isAgain = false): void {
    const root = this.#host.renderRoot;
    const element = root.querySelector('.foreign-content');
    const shown = JSON.stringify([html, options]);
    if (
      !element ||
      !(root instanceof ShadowRoot) ||
      (element === this.#filled && shown === this.#shown)
    ) {
      return;
    }
    this.#filled = element;
    this.#shown = shown;
    this.#adopt(root, []);
    if (options.isRaw) {
      element.innerHTML = html;
      return;
    }
    let parsed: DocumentFragment;
    try {
      const checkTime = startWork(isAgain);
      parsed = parseHtml(html, checkTime);
      element.replaceChildren(clean(parsed, options, false, checkTime));
    } catch (error) {
      console.error(error);
      const notice = document.createElement('p');
      notice.className = 'notice';
      notice.setAttribute('role', 'alert');
      notice.textContent = this.#failure();
      element.replaceChildren(notice);
      runAgain(error, () => {
        if (this.#shown === shown && this.#filled === element) {
          this.#shown = '';
          this.show(html, options, true);
        }
      });
      return;
    }
    if (options.isOwn) {
      this.#showStyles(
        root,
        stylesIn(parsed),
        () => this.#shown === shown && this.#filled === element,
      );
    }
  }

  /** Adopts each style sheet as soon as it is there, in the order of the markup. */
  #showStyles(root: ShadowRoot, styles: readonly FoundStyle[], isShown: () => boolean): void {
    const found = styles
      // The last of the same counts
      .filter((style, index) => !styles.slice(index + 1).some((later) => isSame(style, later)))
      .slice(0, SHEETS);
    const sheets: (CSSStyleSheet | undefined)[] = found.map(() => undefined);
    for (const [index, style] of found.entries()) {
      const add = (loaded: Awaited<ReturnType<typeof loadStyle>>, isAgain = false) => {
        if (!loaded || !isShown()) {
          return;
        }
        try {
          const sheet = cleanCss(loaded.css, loaded.base, '.foreign-content', startWork(isAgain));
          sheet.media.mediaText = style.media;
          sheets[index] = sheet;
          this.#adopt(
            root,
            sheets.filter((known) => known !== undefined),
          );
        } catch (error) {
          console.error(error);
          runAgain(error, () => {
            add(loaded, true);
          });
        }
      };
      loadStyle(style).then((loaded) => {
        add(loaded);
      }, console.error);
    }
  }

  #adopt(root: ShadowRoot, sheets: readonly CSSStyleSheet[]): void {
    const others = root.adoptedStyleSheets.filter((sheet) => !this.#sheets.includes(sheet));
    this.#sheets = sheets;
    root.adoptedStyleSheets = [...others, ...sheets];
  }
}
