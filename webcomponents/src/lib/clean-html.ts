import DOMPurify from 'dompurify';
import { isShallow } from './clean-css';
import { mayPostForm } from './form-origins';
import { parseHtml, TEMPLATE } from './parse-html';
import { startWork, type Work } from './patience';
import { parseUrl } from './parse-url';
import { safeAction, safeImage, safeUrl } from './safe-url';

const words = (...lines: string[]): string[] => lines.flatMap((line) => line.split(' '));

const ELEMENTS = words(
  // Text
  'a abbr b bdi bdo big br cite code del dfn em font i ins kbd mark q s samp small span strike',
  'strong sub sup time tt u var wbr',
  // Structure
  'address article aside blockquote center dd details div dl dt figcaption figure footer h1 h2 h3',
  'h4 h5 h6 header hr img li main nav ol p pre section summary ul',
  'caption table tbody td tfoot th thead tr',
  // Forms
  'button datalist fieldset input label legend meter optgroup option output progress select',
  'textarea',
);

const ATTRIBUTES = words(
  'cite color datetime dir lang open reversed start style title',
  'align alt border cellpadding cellspacing colspan headers height href rowspan scope src',
  'target valign width',
  'action autocomplete checked cols disabled enctype for id list max maxlength method min',
  'minlength multiple name pattern placeholder readonly required rows selected size step type',
  'value',
);

const PORTLET_ATTRIBUTES = words(
  'accept class download form inputmode loading novalidate role slot tabindex',
  'aria-atomic aria-busy aria-checked aria-controls aria-current aria-describedby aria-details',
  'aria-disabled aria-errormessage aria-expanded aria-haspopup aria-hidden aria-invalid',
  'aria-keyshortcuts aria-label aria-labelledby aria-level aria-live aria-modal aria-multiline',
  'aria-multiselectable aria-orientation aria-owns aria-placeholder aria-posinset aria-pressed',
  'aria-readonly aria-relevant aria-required aria-roledescription aria-selected aria-setsize',
  'aria-sort aria-valuemax aria-valuemin aria-valuenow aria-valuetext',
);

/** Elements that go together with what is in them. Of any other element only the tag goes. */
const DROPPED = words(
  'audio colgroup embed head iframe math noembed noframes noscript object plaintext script style',
  `svg template title video xmp ${TEMPLATE}`,
);

/** The parts of a `style` attribute that stay: how text looks, but not where anything is. */
const TEXT_STYLES =
  /^(?:color|background-color|font-(?:size|style|weight)|text-align|text-decoration(?:-(?:color|line|style))?)$/;
/** These stay as well on an image and in a table. */
const SIZES = /^(?:width|height)$/;
/** What a portlet can set besides: the look of a box, but not a place over the page. */
const BOX_STYLES =
  /^(?:font-family|line-height|text-(?:indent|transform)|vertical-align|white-space(?:-collapse)?|text-wrap(?:-mode)?|list-style-type|display|float|clear|(?:min-|max-)?(?:width|height)|(?:margin|padding)-[\w-]+|border-(?:top|right|bottom|left|(?:inline|block)-(?:start|end))-(?:color|style|width)|border-[\w-]+-radius|border-(?:collapse|spacing))$/;

interface Profile {
  readonly attributes: readonly string[];
  readonly data: boolean;
  readonly keepsStyle: (name: string, element: Element) => boolean;
}

/**
 * `strict` is for short texts of another system, such as a notification. `portlet` is for the
 * markup of a portlet or a widget: it keeps classes, roles, ARIA and data attributes, and the look of
 * boxes.
 */
const PROFILES = {
  strict: {
    attributes: ATTRIBUTES,
    data: false,
    keepsStyle: (name, element) =>
      TEXT_STYLES.test(name) || (SIZES.test(name) && element.matches('img, table, td, th')),
  },
  portlet: {
    attributes: [...ATTRIBUTES, ...PORTLET_ATTRIBUTES],
    data: true,
    keepsStyle: (name) => TEXT_STYLES.test(name) || BOX_STYLES.test(name),
  },
} as const satisfies Record<string, Profile>;

export interface CleanHtmlOptions {
  readonly profile: keyof typeof PROFILES;
  /** Leaves out `<form>` tags but keeps what is in them, for markup of another origin. */
  readonly fieldsOnly?: boolean;
  /** The other origins that a form may post to, separated by spaces. */
  readonly formOrigins?: string;
  /** Keeps a custom element of this name, with its attributes. */
  readonly keepsElement?: (name: string) => boolean;
}

/** The part of the HTML Sanitizer API used here, which TypeScript's DOM types do not have yet. */
interface SanitizingElement extends HTMLElement {
  setHTML(
    html: string,
    options: {
      sanitizer: {
        elements: (string | { name: string; attributes: string[] })[];
        attributes: string[];
        comments: boolean;
        dataAttributes: boolean;
      };
    },
  ): void;
}

/** Chrome had an earlier form of the API behind a flag, without this method. */
function hasSanitizer<T extends HTMLElement>(element: T): element is SanitizingElement & T {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- not in the DOM types yet
  const { Sanitizer } = window as unknown as { Sanitizer?: { prototype: object } };
  return (
    Sanitizer !== undefined &&
    'replaceElementWithChildren' in Sanitizer.prototype &&
    'setHTML' in element
  );
}

/**
 * Attributes with which our own components send the ID token elsewhere, show markup that is not
 * cleaned or change the texts of the page. That is for the page to decide, and not for the markup.
 */
const PAGE_ATTRIBUTES =
  /^(?:token-origins|content-origins|form-origins|raw-markup|custom-elements|messages)$/i;

/**
 * Whether an attribute of a custom element can stay: no event handler, and no address of a script or
 * of another origin, where the element could send something.
 */
function keepsAttribute({ name, value }: Attr): boolean {
  const start = value.replaceAll(/[\s\p{Cc}]/gu, '');
  const address = /^(?:[a-z][a-z\d+.-]*:|[\\/]{2})/i.test(start)
    ? parseUrl(start, document.baseURI)
    : undefined;
  return (
    !/^on/i.test(name) &&
    !PAGE_ATTRIBUTES.test(name) &&
    !/^(?:javascript|vbscript|blob|file|filesystem|wss?|ftp):|^data:(?!image\/)/i.test(start) &&
    (address === undefined ||
      !/^https?:$/.test(address.protocol) ||
      address.origin === location.origin)
  );
}

/** Deeper elements go up to this level, because each level makes the work of a browser longer. */
const DEPTH = 100;
/** The attributes of an element besides those in the lists; no real one has more. */
const EXTRA_ATTRIBUTES = 100;

/**
 * Put before each `name` and `id` while the markup is cleaned: a field of a form hides the property or
 * method of the form that has its name.
 */
const HIDING = 'field-';

/** The elements of one portlet; more would take the browser long to place. */
const ELEMENTS_AT_MOST = 50_000;
/** The characters of a `style` attribute. */
const STYLE = 10_000;

/**
 * Whether a form posts to an address that is not http or https. Without the address it would post to
 * the page, which its author did not mean.
 */
function hasNoSite(form: Element): boolean {
  const action = Element.prototype.getAttribute.call(form, 'action')?.trim();
  if (!action || safeAction(action) !== undefined) {
    return false;
  }
  console.error('A form is left out: its address is not http or https');
  return true;
}

export interface Copy {
  readonly container: HTMLElement;
  /** The custom elements in it, with the names of their attributes. */
  readonly kept: ReadonlyMap<string, ReadonlySet<string>>;
}

/**
 * Copies what is wanted of the markup, in one pass. What decides in the end is the browser's Sanitizer
 * API or DOMPurify. The copy leaves them little to do, the same for both, and has no element that is
 * another than its name says (`is`).
 */
export function copyWanted(
  parsed: DocumentFragment,
  elements: readonly string[],
  { attributes, data }: Profile,
  keepsElement: (name: string) => boolean,
  checkTime: Work,
): Copy {
  let count = 0;
  const page = parsed.ownerDocument;
  const container = page.createElement('div');
  const kept = new Map<string, Set<string>>();

  const copyElement = (element: Element, name: string, isCustom: boolean): HTMLElement => {
    const copy = page.createElement(name);
    let names = kept.get(name);
    if (isCustom && names === undefined) {
      names = new Set();
      kept.set(name, names);
    }
    let extras = 0;
    for (const attribute of Element.prototype.getAttributeNames.call(element)) {
      const isUsual = attributes.includes(attribute);
      const isData = data && attribute.startsWith('data-');
      if (
        (!isUsual && ++extras > EXTRA_ATTRIBUTES) ||
        (!isUsual && !isData && (names === undefined || attribute === 'is'))
      ) {
        continue;
      }
      const node = Element.prototype.getAttributeNode.call(element, attribute);
      const isDeep =
        attribute === 'style' && node && (node.value.length > STYLE || !isShallow(node.value));
      if (node && !isDeep && (!isCustom || keepsAttribute(node))) {
        // Not `setAttribute`, which refuses some names that a parser takes
        const own = page.importNode(node);
        if (attribute === 'name' || attribute === 'id') {
          own.value = HIDING + node.value;
        }
        copy.setAttributeNode(own);
        if (!isUsual && !isData) {
          names?.add(attribute);
        }
      }
    }
    return copy;
  };

  // A walker reads the tree itself, and no property that a field could hide
  const walker = page.createTreeWalker(parsed, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  const copyChildren = (target: HTMLElement, depth: number, isInForm: boolean): void => {
    if (!walker.firstChild()) {
      return;
    }
    do {
      const node = walker.currentNode;
      count += 1;
      if (count % 100 === 0) {
        checkTime();
      }
      if (count > ELEMENTS_AT_MOST) {
        throw new TypeError(`markup has more than ${ELEMENTS_AT_MOST} parts`);
      }
      if (!(node instanceof Element)) {
        target.append(node.textContent ?? '');
        continue;
      }
      const name = node instanceof HTMLFormElement ? 'form' : node.localName;
      // Drawings and formulas have a namespace of their own
      if (!(node instanceof HTMLElement) || DROPPED.includes(name)) {
        continue;
      }
      const isCustom = name.includes('-') && keepsElement(name);
      // A form in a form is none, but only some ways to read markup know
      const isNoForm = name === 'form' && (isInForm || hasNoSite(node));
      if (depth < DEPTH && !isNoForm && (isCustom || elements.includes(name))) {
        const copy = copyElement(node, name, isCustom);
        target.append(copy);
        copyChildren(copy, depth + 1, isInForm || name === 'form');
      } else {
        copyChildren(target, depth, isInForm);
      }
    } while (walker.nextSibling());
    walker.parentNode();
  };
  copyChildren(container, 0, false);
  return { container, kept };
}

/** What decides in the end which nodes stay. */
export function sanitize(
  { container: copied, kept }: Copy,
  elements: readonly string[],
  { attributes, data }: Profile,
  checkTime: Work,
): DocumentFragment {
  // Not one of the page, where an image loads before its address is checked
  const fragment = copied.ownerDocument.createDocumentFragment();
  // Not a <div>, where the rows of a table without the table would go
  const container = copied.ownerDocument.createElement('template');
  if (hasSanitizer(container)) {
    for (const element of copied.querySelectorAll('pre, textarea')) {
      // The parser takes the first line break away
      if (element.textContent.startsWith('\n')) {
        element.prepend('\n');
      }
    }
    // It reads the text in one go. Some nodes cannot be written as text, such as a <p> in a <p>, and
    // reading them again can make many times as many. So this reads it before, in steps
    const text = copied.innerHTML;
    const before = copied.querySelectorAll('*').length;
    if (parseHtml(text, checkTime).querySelectorAll('*').length > 2 * before + 100) {
      throw new TypeError('markup has tags in each other that make many more');
    }
    container.setHTML(text, {
      sanitizer: {
        elements: [
          ...elements,
          // It refuses a list that names an attribute twice, or one that all elements have
          ...Array.from(kept, ([name, names]) => ({ name, attributes: [...names] })),
        ],
        attributes: [...attributes],
        comments: false,
        dataAttributes: data,
      },
    });
    fragment.append(container.content);
    return fragment;
  }
  // Safari has no Sanitizer API yet. Without this branch the library can go.
  const cleaned: DocumentFragment | null = DOMPurify.sanitize(copied, {
    ALLOWED_TAGS: [...elements],
    ALLOWED_ATTR: [...attributes],
    FORBID_CONTENTS: DROPPED,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: data,
    CUSTOM_ELEMENT_HANDLING: {
      tagNameCheck: (name) => kept.has(name),
      attributeNameCheck: (name) => !/^on/i.test(name),
      allowCustomizedBuiltInElements: false,
    },
    // It would drop fields with names such as "title", to protect properties of the document that
    // elements in a shadow root do not hide
    SANITIZE_DOM: false,
    // It would drop an attribute with `-->` in it. The nodes are not made text again
    SAFE_FOR_XML: false,
    RETURN_DOM_FRAGMENT: true,
  });
  // Without the element around it
  const around = cleaned?.firstElementChild;
  // One by one: there can be more than a call takes arguments
  for (let node = around?.firstChild; node; node = around?.firstChild) {
    fragment.append(node);
  }
  return fragment;
}

/** Sets an attribute, or removes it without a value. */
function write(element: Element, name: string, value: string | undefined): void {
  if (value === undefined) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

/** Leaves only the styles of the profile, with plain values and colors. */
function cleanStyle(element: Element, { keepsStyle }: Profile): string | undefined {
  const { style } = document.createElement('span');
  style.cssText = element.getAttribute('style') ?? '';
  const clean: string[] = [];
  for (const name of Array.from(style)) {
    if (keepsStyle(name, element)) {
      const value = style.getPropertyValue(name);
      const functions = value.replaceAll(/\b(?:rgba?|hsla?|hwb|(?:ok)?(?:lab|lch)|color)\(/gi, '');
      // A negative margin could move it over what is around it. A part of `margin: var(--a)` is empty
      if (value !== '' && !functions.includes('(') && !value.startsWith('-')) {
        const priority = style.getPropertyPriority(name) && ' !important';
        clean.push(`${name}: ${value}${priority}`);
      }
    }
  }
  style.cssText = clean.join('; ');
  return style.cssText || undefined;
}

/** Takes away the forms that post to where they may not. Their fields stay. */
function dropForms(fragment: DocumentFragment, formOrigins: string, checkTime: Work): void {
  // The answer is the same for each address of an origin, and takes a while
  const answers = new Map<string, boolean>();
  for (const form of fragment.querySelectorAll('form[action]')) {
    checkTime();
    const action = form.getAttribute('action') ?? '';
    if (action.trim() === '') {
      // It posts to the page, as without the attribute
      form.removeAttribute('action');
      continue;
    }
    const url = parseUrl(action, document.baseURI);
    const site = `${url?.origin}${url?.username || url?.password ? ' with a user name' : ''}`;
    const mayPost = answers.get(site) ?? mayPostForm(action, formOrigins);
    if (!answers.has(site) && !mayPost) {
      console.error(`Forms that post to ${site} are left out: form-origins does not allow it`);
    }
    answers.set(site, mayPost);
    if (!mayPost) {
      while (form.firstChild) {
        form.before(form.firstChild);
      }
      form.remove();
    }
  }
}

/**
 * Turns markup from elsewhere into nodes that are safe to show in a shadow root: formatting, links,
 * images, tables and forms. The browser's Sanitizer API cleans it, or DOMPurify where there is none,
 * with the same lists. The nodes are not part of the page's document yet.
 */
export function cleanHtml(
  markup: string | DocumentFragment,
  {
    profile: name,
    fieldsOnly = false,
    formOrigins = '',
    keepsElement = () => false,
  }: CleanHtmlOptions,
  checkTime = startWork(),
): DocumentFragment {
  const profile = PROFILES[name];
  const elements = fieldsOnly ? ELEMENTS : [...ELEMENTS, 'form'];
  const parsed = typeof markup === 'string' ? parseHtml(markup, checkTime) : markup;
  const copy = copyWanted(parsed, elements, profile, keepsElement, checkTime);
  const fragment = sanitize(copy, elements, profile, checkTime);
  checkTime();
  for (const element of fragment.querySelectorAll('*')) {
    if (copy.kept.has(element.localName)) {
      for (const attribute of Array.from(element.attributes)) {
        if (!keepsAttribute(attribute)) {
          element.removeAttribute(attribute.name);
        }
      }
    }
  }
  for (const element of fragment.querySelectorAll('[style]')) {
    checkTime();
    write(element, 'style', cleanStyle(element, profile));
  }
  for (const [attribute, safe] of [
    ['href', safeUrl],
    ['src', safeImage],
  ] as const) {
    for (const element of fragment.querySelectorAll(`[${attribute}]`)) {
      write(element, attribute, safe(element.getAttribute(attribute)));
    }
  }
  dropForms(fragment, formOrigins, checkTime);
  for (const link of fragment.querySelectorAll('a[target]')) {
    // The page behind the link gets no way back to this one
    write(link, 'rel', 'noopener noreferrer');
  }
  for (const form of fragment.querySelectorAll('form[target]')) {
    const target = form.getAttribute('target') ?? '';
    if (!/^_(?:self|parent|top)$/i.test(target)) {
      write(form, 'target', target === '' ? undefined : '_blank');
    }
  }
  // Last, because from here on a field can hide what its form has
  for (const attribute of ['name', 'id']) {
    for (const element of fragment.querySelectorAll(`[${attribute}^="${HIDING}"]`)) {
      const value = Element.prototype.getAttribute.call(element, attribute) ?? '';
      Element.prototype.setAttribute.call(element, attribute, value.slice(HIDING.length));
    }
  }
  return fragment;
}

/** A style sheet in markup: its text, or the address of one. */
export interface FoundStyle {
  readonly css?: string;
  readonly href?: string;
  /** The media it is for, such as `print`. */
  readonly media: string;
}

/** The style sheets in markup, in order. */
export function stylesIn(markup: DocumentFragment): FoundStyle[] {
  const found = markup.querySelectorAll(
    'style, link[rel~="stylesheet" i]:not([rel~="alternate" i])',
  );
  return Array.from(found)
    .filter((element) => !element.closest(TEMPLATE))
    .map((element) => {
      const media = element.getAttribute('media') ?? '';
      return element.localName === 'style'
        ? { css: element.textContent, media }
        : { href: element.getAttribute('href') ?? '', media };
    });
}
