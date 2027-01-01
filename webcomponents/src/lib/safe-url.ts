import { parseUrl } from './parse-url';

const LINK_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];
const FORM_PROTOCOLS = ['http:', 'https:'];

/** An address with one of the protocols, or a relative one; the URL parser decides which it has. */
function withProtocol(
  value: string | null | undefined,
  protocols: readonly string[],
): string | undefined {
  // trim() removes more kinds of space than the URL parser, so it comes first
  const url = typeof value === 'string' ? value.trim() : '';
  // A relative URL takes the protocol of this base
  const base = 'https://portal.invalid/';
  return url && protocols.includes(parseUrl(url, base)?.protocol ?? '') ? url : undefined;
}

/**
 * The address for a link, or undefined when it is not a relative, http, https, mailto or tel URL.
 * The URL parser decides, so an address counts as what the browser would open.
 */
export function safeUrl(value: string | null | undefined): string | undefined {
  return withProtocol(value, LINK_PROTOCOLS);
}

/**
 * The address of an image: relative, http(s), or an image in the address itself. One with a `<` is
 * none: there the end of the attribute is missing, and the markup after it became the address.
 */
export function safeImage(value: string | null | undefined): string | undefined {
  const url = withProtocol(value, [...FORM_PROTOCOLS, 'data:']);
  if (url === undefined) {
    return undefined;
  }
  const { href, protocol } = new URL(url, 'https://portal.invalid/');
  const isWanted = protocol === 'data:' ? /^data:image\//i.test(href) : !url.includes('<');
  return isWanted ? url : undefined;
}

/** The address that a form may be sent to: relative or http(s). */
export function safeAction(value: string | null | undefined): string | undefined {
  return withProtocol(value, FORM_PROTOCOLS);
}

/** A CSS `url()` for an image address, with the characters that could end the string escaped. */
export function cssUrl(value: string): string {
  return `url("${value.replaceAll(/["\\\n\r\f]/g, (character) => `\\${character.charCodeAt(0).toString(16)} `)}")`;
}
