import { parseUrl } from './parse-url';

const reported = new Set<string>();

/** Whether an entry of an attribute is an https origin as `location.origin` would write it. */
function isOrigin(entry: string, attribute: string): boolean {
  const url = parseUrl(entry);
  if (url?.protocol === 'https:' && url.origin === entry && !entry.includes('*')) {
    return true;
  }
  const report = `${attribute}: "${entry}"`;
  if (!reported.has(report)) {
    reported.add(report);
    console.error(`${report} is not an origin such as https://api.example.edu`);
  }
  return false;
}

/**
 * The page's own origin, "null" on a sandboxed page. The browser writes it into the address of a
 * blob. `window.origin` can be replaced by a script of the page, as with `var origin`, and
 * `location.origin` is not that of a sandboxed page or of a frame without an address.
 */
function pageOrigin(): string {
  const address = URL.createObjectURL(new Blob());
  URL.revokeObjectURL(address);
  return new URL(address).origin;
}

/**
 * Whether an address is of the page's own origin, or of one of the https origins in an attribute,
 * which are separated by spaces. An address with a user name or password is of none.
 */
export function isListedOrigin(url: string, origins: string, attribute: string): boolean {
  const allowed = origins
    .split(/\s+/)
    .filter((entry) => entry !== '' && isOrigin(entry, attribute));
  // The base that fetch uses
  const address = parseUrl(url, document.baseURI);
  if (address === undefined) {
    return false;
  }
  const { origin, username, password } = address;
  return (
    username === '' &&
    password === '' &&
    // The origin of a sandboxed page, and of a data: address
    origin !== 'null' &&
    (origin === pageOrigin() || allowed.includes(origin))
  );
}

/**
 * Whether a request may carry the user's ID token: to the page's own origin, and to those that the
 * page names in `token-origins`.
 */
export function mayReceiveToken(url: string, tokenOrigins = ''): boolean {
  return isListedOrigin(url, tokenOrigins, 'token-origins');
}
