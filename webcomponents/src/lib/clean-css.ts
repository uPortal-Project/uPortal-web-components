import type { Work } from './patience';
import { parseUrl } from './parse-url';

const CLOSING: ReadonlyMap<string, string> = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
]);

/** Functions of CSS that take the address of an image as a text. */
const ADDRESSES = new Set([
  'image',
  'image-set',
  '-webkit-image-set',
  'cross-fade',
  '-webkit-cross-fade',
  'src',
  'attr',
]);

/** The parts of a list of selectors: commas in brackets and quotes do not count. */
function splitSelectors(text: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const [token] of text.matchAll(/"(?:\\[\s\S]|[^"\\])*"|\\?[\s\S]/g)) {
    if (token === '(' || token === '[') {
      depth += 1;
    } else if (token === ')' || token === ']') {
      depth -= 1;
    }
    if (token === ',' && depth === 0) {
      parts.push('');
    } else {
      parts.push((parts.pop() ?? '') + token);
    }
  }
  return parts.map((part) => part.trim());
}

/** The address of an image as `url()`, when it is of the page's own origin or in the address itself. */
function cleanUrl(text: string, base: string): string | undefined {
  const address = parseUrl(text, base);
  const isWanted =
    address !== undefined &&
    (/^data:image\//i.test(address.href) ||
      (address.origin === location.origin && /^https?:$/.test(address.protocol)));
  return isWanted ? `url("${address.href.replaceAll('"', '%22')}")` : undefined;
}

/**
 * A value with its addresses made absolute, or undefined when it has one that is not wanted. It is read
 * token by token, once from start to end: an address in a text is none, and a text in an address does
 * not end it. A value with an escape or a comment, which a style sheet can do without, goes.
 */
function cleanValue(value: string, base: string): string | undefined {
  if (value.includes('\\') || value.includes('/*')) {
    return undefined;
  }
  let clean = '';
  let at = 0;
  // What a value opens it has to close, and it is one: put after others, it stays by itself
  const open: string[] = [];
  /** The text in quotes from here on, or undefined when it does not end on its line. */
  const quoted = (): string | undefined => {
    const end = value.indexOf(value[at] ?? '', at + 1);
    const text = value.slice(at, end + 1);
    at = end + 1;
    return end === -1 || /[\n\r\f]/.test(text) ? undefined : text;
  };
  const skipSpace = () => {
    while (/\s/.test(value[at] ?? '')) {
      at += 1;
    }
  };
  const word = /[-\w\u0080-\uFFFF]+\(?/y;
  while (at < value.length) {
    word.lastIndex = at;
    const [found] = word.exec(value) ?? [];
    if (value[at] === '"' || value[at] === "'") {
      const text = quoted();
      if (text === undefined) {
        return undefined;
      }
      clean += text;
    } else if (found?.toLowerCase() === 'url(') {
      at += found.length;
      skipSpace();
      let text: string | undefined;
      if (value[at] === '"' || value[at] === "'") {
        text = quoted()?.slice(1, -1);
        skipSpace();
      } else {
        const end = value.indexOf(')', at);
        text = value.slice(at, end === -1 ? undefined : end).trim();
        at = end === -1 ? value.length : end;
        text = /["'(\s]/.test(text) ? undefined : text;
      }
      const url = text === undefined || value[at] !== ')' ? undefined : cleanUrl(text, base);
      if (url === undefined) {
        return undefined;
      }
      at += 1;
      clean += url;
    } else {
      const token = found ?? value[at] ?? '';
      const closing = CLOSING.get(token.slice(-1));
      // Browsers differ in which letters before `url(` belong to the name
      if (/url\($/i.test(token) || ADDRESSES.has(token.slice(0, -1).toLowerCase())) {
        return undefined;
      }
      if (closing !== undefined) {
        open.push(closing);
      } else if (
        /^[)\]}]$/.test(token) ? open.pop() !== token : token === ';' && open.length === 0
      ) {
        return undefined;
      }
      clean += token;
      at += token.length;
    }
  }
  return open.length === 0 ? clean : undefined;
}

/** The declarations of a rule, as the browser writes them. */
function splitDeclarations(text: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let depth = 0;
  for (const { 0: token, index } of text.matchAll(
    /"(?:\\[\s\S]|[^"\\])*"?|'(?:\\[\s\S]|[^'\\])*'?|(?<![-\w])url\([ \t\n]*[^"' \t\n)][^)]*\)?|\\[\s\S]|[;()[\]{}]/gi,
  )) {
    if (/^[([{]$/.test(token)) {
      depth += 1;
    } else if (/^[)\]}]$/.test(token)) {
      depth -= 1;
    } else if (token === ';' && depth === 0) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  return [...parts, text.slice(start)];
}

/** The characters of a style sheet; Bootstrap has less than 300,000. */
const SHEET = 500_000;

/** The longest selector of one element. A browser fails with a very long one. */
const SELECTOR = 500;

/** The parts that one selector can have, such as classes. Some browsers take long to read more. */
const PARTS = 1000;

/**
 * Whether a property may have a value: nothing is placed over the window, and nothing takes a browser
 * very long, as columns in columns do.
 */
function keepsDeclaration(name: string, value: string): boolean {
  // Without `!important`
  const word = (value.split('!')[0] ?? '').trim();
  if (name === 'position') {
    return /^(?:static|relative|absolute|sticky)$/i.test(word);
  }
  if (/^(?:-\w+-)?(?:columns|column-count|column-width)$/.test(name)) {
    return false;
  }
  if (/^(?:-\w+-)?(?:backdrop-)?filter$/.test(name)) {
    return word.split('(').length <= 20 && !/var\(/i.test(word);
  }
  if (name.startsWith('grid')) {
    return word.length <= 2000 && !/\d{4}/.test(word.replaceAll(/\.\d+/g, ''));
  }
  // `base-select` shows the options of a list in a layer over the page, with the styles of the author
  return !/^(?:-\w+-)?appearance$/.test(name) || (/^[a-z-]+$/i.test(word) && !/base/i.test(word));
}

/**
 * Writes the declarations anew from the text of each that is wanted. Those that the browser cannot
 * write go: of `background: var(--a) url(b); background-color: red` it keeps the address, but shows
 * only an empty `background-image`.
 */
function cleanDeclarations(style: CSSStyleDeclaration, base: string): void {
  const clean: string[] = [];
  for (const declaration of splitDeclarations(style.cssText)) {
    const colon = declaration.indexOf(':');
    const name = declaration.slice(0, Math.max(colon, 0)).trim();
    const value = cleanValue(declaration.slice(colon + 1).trim(), base);
    if (
      /^[-\w\u0080-\uFFFF]+$/.test(name) &&
      value !== undefined &&
      (value !== '' || name.startsWith('--')) &&
      keepsDeclaration(name, value)
    ) {
      clean.push(`${name}: ${value};`);
    }
  }
  style.cssText = clean.join(' ');
}

/** The parts of an element that a portlet can style. Some others are in a layer over the page. */
const PSEUDO_ELEMENTS =
  /^::(?:before|after|first-line|first-letter|marker|placeholder|selection|file-selector-button|slotted|part|-webkit-[\w-]+|-moz-[\w-]+)$/i;

/**
 * Whether a rule may have these selectors. A browser can write something invalid in `:is()` as it was,
 * so what is no usual part of a selector goes. `:has()`, and combinators in `:is()` and `:not()`, can
 * take a browser very long.
 */
function keepsSelector(selector: string): boolean {
  const plain = selector.replaceAll(/"(?:\\[\s\S]|[^"\\])*"|\\[\s\S]/g, '_');
  return (
    /^[-\w\u0080-\uFFFF\s#.:*>+~,()[\]=^$|]*$/.test(plain) &&
    (plain.match(/::[-\w]*/g) ?? []).every((name) => PSEUDO_ELEMENTS.test(name)) &&
    Array.from(plain.matchAll(/(?<![-\w:])([-\w:]*)\(/g)).every(({ 1: name = '', index }) => {
      const start = index + name.length + 1;
      const [inside = ''] = /^[^()]*/.exec(plain.slice(start, start + 1000)) ?? [];
      return /:nth-[-a-z]+$/i.test(name)
        ? /^[-+\sn\dodev]*$/i.test(inside)
        : /::?(?:is|where|not|matches|-webkit-any|lang|dir|host|host-context|slotted|part)$/i.test(
            name,
          );
    }) &&
    !hasCombinatorInside(plain)
  );
}

function hasCombinatorInside(selector: string): boolean {
  let plain = selector
    .replaceAll(/:nth-[-a-z]+\([^()]*\)/gi, '')
    .replaceAll(/\[[^\]]*\]|\s*,\s*/g, ',');
  for (let before = ''; before !== plain;) {
    before = plain;
    // From the inside out
    plain = plain.replaceAll(/\(([^()]*)\)/g, (_all, inside: string) =>
      /[\s>+~]/.test(inside.trim()) ? '!' : '',
    );
  }
  return /[!()]/.test(plain);
}

/** How many brackets can be open at a time. With thousands a browser fails. */
const DEPTH = 50;

/**
 * Reads a style sheet up to where it has too many brackets in brackets, with which a browser would go
 * very deep. `hasLongSelector` is for a selector with very many parts.
 */
function readShape(css: string): { isShallow: boolean; hasLongSelector: boolean } {
  const open: string[] = [];
  let hasLongSelector = false;
  // The parts since the start of a selector, and the most of those before it in its list
  let parts = 0;
  let most = 0;
  const tokens =
    /<!--|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?|[#@]?(?:\\[\da-f]{1,6}[ \t\n]?|\\[^\n]|[-\w\u0080-\uFFFF])+\(?|[{}()[\];,*&|>+~]/gi;
  for (let found = tokens.exec(css); found; found = tokens.exec(css)) {
    const [token] = found;
    const isInBrackets = open.some((closing) => closing !== '}');
    parts += /^(?:[)\]]|\/\*)/.test(token) || (token === ',' && isInBrackets) ? 0 : 1;
    if (/^[{};,]$/.test(token) && !isInBrackets) {
      most = token === ',' || token === '{' ? Math.max(most, parts) : 0;
      if (token === '{') {
        hasLongSelector ||= most > PARTS;
        most = 0;
      }
      parts = 0;
    }
    const isQuoted = /[ \t\n]*["']/y;
    isQuoted.lastIndex = tokens.lastIndex;
    if (/^url\($/i.test(token) && !isQuoted.test(css)) {
      // An address without quotes: what is in it is no bracket
      const end = /(?:\\[\s\S]|[^)\\])*\)?/y;
      end.lastIndex = tokens.lastIndex;
      end.exec(css);
      tokens.lastIndex = end.lastIndex;
    } else if (/^[^"'/].*\($|^[{([]$/s.test(token)) {
      if (/[\\\u0080-\uFFFF]/.test(token)) {
        // The name could be `url`
        return { isShallow: false, hasLongSelector };
      }
      open.push(CLOSING.get(token.slice(-1)) ?? '');
    } else if (token === open.at(-1)) {
      open.pop();
    }
    if (open.length > DEPTH) {
      return { isShallow: false, hasLongSelector };
    }
  }
  return { isShallow: true, hasLongSelector };
}

/** Whether the browser can read a style sheet without going very deep. */
export function isShallow(css: string): boolean {
  return readShape(css).isShallow;
}

interface RuleList {
  readonly cssRules: CSSRuleList;
  deleteRule(index: number): void;
}

/** Cleans a rule in place. False when it has to go. */
function cleanRule(rule: CSSRule, base: string, scope: string, checkTime: Work): boolean {
  checkTime();
  if (rule instanceof CSSStyleRule) {
    // A rule inside a rule can have `&` where it means what is outside the scope
    const nested = 'cssRules' in rule && 'deleteRule' in rule ? rule : undefined;
    for (let index = (nested?.cssRules.length ?? 0) - 1; index >= 0; index--) {
      nested?.deleteRule(index);
    }
    const before = rule.selectorText;
    if (
      splitSelectors(before).some((selector) => selector.length > SELECTOR) ||
      !keepsSelector(before)
    ) {
      return false;
    }
    rule.selectorText = splitSelectors(before)
      .map((selector) => `${scope} ${selector}`)
      .join(', ');
    if (!splitSelectors(rule.selectorText).every((part) => part.startsWith(`${scope} `))) {
      // The browser did not take it
      return false;
    }
    cleanDeclarations(rule.style, base);
    return true;
  }
  if (rule instanceof CSSKeyframesRule) {
    for (const frame of rule.cssRules) {
      checkTime();
      if (frame instanceof CSSKeyframeRule) {
        cleanDeclarations(frame.style, base);
      }
    }
    return true;
  }
  if (rule instanceof CSSMediaRule || rule instanceof CSSSupportsRule) {
    cleanRules(rule, base, scope, checkTime);
    return true;
  }
  return false;
}

function cleanRules(list: RuleList, base: string, scope: string, checkTime: Work): void {
  for (let index = list.cssRules.length - 1; index >= 0; index--) {
    const rule = list.cssRules[index];
    // A namespace can only go when nothing else is left, and does nothing without other names
    if (rule && !(rule instanceof CSSNamespaceRule) && !cleanRule(rule, base, scope, checkTime)) {
      list.deleteRule(index);
    }
  }
}

/**
 * Whether something like a selector of one element has very many parts. The data of an image can be as
 * long, but has no such parts.
 */
function hasLongCompound(css: string): boolean {
  return Array.from(css.matchAll(/[-\w.#:()[\]*|^$=\\]{2000,}/g)).some(
    ([run]) => run.replaceAll(/[^.#:[(]/g, '').length > PARTS,
  );
}

/**
 * A style sheet from elsewhere for what is inside `scope`, a selector. Images come from the page's own
 * origin or are in the sheet, and nothing is fixed to the window. Imports, fonts, rules inside rules and
 * other rules than those of styles, media, support and keyframes go. `base` is where the sheet comes
 * from.
 */
export function cleanCss(
  text: string,
  base: string,
  scope: string,
  checkTime: Work,
): CSSStyleSheet {
  // As a browser does first
  const css = text.replaceAll(/\r\n?|\f/g, '\n').replaceAll('\0', '\uFFFD');
  if (css.length > SHEET) {
    throw new TypeError(`a style sheet of a portlet has more than ${SHEET} characters`);
  }
  const shape = readShape(css);
  if (!shape.isShallow) {
    throw new TypeError('a style sheet of a portlet has too many brackets in brackets');
  }
  if (shape.hasLongSelector || hasLongCompound(css)) {
    throw new TypeError('a style sheet of a portlet has a selector with very many parts');
  }
  checkTime();
  const sheet = new CSSStyleSheet();
  // It leaves out @import by itself
  sheet.replaceSync(css);
  checkTime();
  cleanRules(sheet, base, scope, checkTime);
  return sheet;
}
