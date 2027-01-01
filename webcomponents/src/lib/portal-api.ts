/**
 * Requests to uPortal's REST APIs as the current user. The portal's userinfo endpoint answers the
 * session's user with a signed ID token, which goes with each request to the page's own origin, and
 * to those the page allows, as a bearer token.
 */

import { isObject, type JsonObject } from './guards';
import { mayShowContent } from './content-origins';
import { mayReceiveToken } from './token-origins';

/** Why a request failed: the user is not signed in (any more), or anything else. */
export type ProblemKind = 'signed-out' | 'failed';

export class PortalError extends Error {
  readonly kind: ProblemKind;

  constructor(kind: ProblemKind, message: string) {
    super(message);
    this.name = 'PortalError';
    this.kind = kind;
  }
}

export function problemKind(error: unknown): ProblemKind {
  return error instanceof PortalError ? error.kind : 'failed';
}

/** A portal that has not answered by then counts as failed, and the user can try again. */
const PATIENCE = 30_000;

/** Ends with `signal`, or when the portal takes too long. AbortSignal.any is newer than README.md's browsers. */
function withLimit(signal: AbortSignal | null | undefined): AbortSignal {
  const limit = new AbortController();
  const follow = () => {
    limit.abort(signal?.reason);
  };
  setTimeout(() => {
    limit.abort(new DOMException('The portal did not answer in time', 'TimeoutError'));
  }, PATIENCE);
  if (signal?.aborted) {
    follow();
  }
  signal?.addEventListener('abort', follow, { signal: limit.signal });
  return limit.signal;
}

async function send(url: string, init: RequestInit): Promise<Response> {
  const signal = withLimit(init.signal);
  const response = await fetch(url, { ...init, signal });
  if (!response.ok) {
    throw new PortalError(
      response.status === 401 ? 'signed-out' : 'failed',
      `${init.method ?? 'GET'} ${url} answered ${response.status}`,
    );
  }
  return response;
}

const tokens = new Map<string, Promise<string>>();

/**
 * The user's ID token, which a portal on another origin gives for its own cookie. Requests made at
 * the same time share one call, and none is kept after.
 */
export function fetchToken(userInfoUrl: string): Promise<string> {
  let token = tokens.get(userInfoUrl);
  if (token === undefined) {
    token = send(userInfoUrl, { credentials: 'include' })
      .then((response) => response.text())
      .finally(() => tokens.delete(userInfoUrl));
    tokens.set(userInfoUrl, token);
  }
  return token;
}

/** The claims of an ID token. The browser only shows them, so it does not check the signature. */
export function readClaims(token: string): JsonObject {
  const payload = token.split('.')[1] ?? '';
  const binary = atob(payload.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(binary, (character) => character.codePointAt(0) ?? 0);
  const claims: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (!isObject(claims)) {
    throw new PortalError('failed', 'the ID token has no claims');
  }
  return claims;
}

export interface UserRequest {
  readonly url: string;
  /** Where the ID token comes from; undefined sends the request without one. */
  readonly userInfoUrl: string | undefined;
  /** The other origins that may have the ID token; a request to any other goes without it. */
  readonly tokenOrigins?: string;
  /** The other origins that may give content; without it, any may. */
  readonly contentOrigins?: string;
  readonly method?: 'GET' | 'POST';
  readonly signal?: AbortSignal;
}

function checkOrigin(address: string, contentOrigins: string | undefined): void {
  if (contentOrigins !== undefined && !mayShowContent(address, contentOrigins)) {
    throw new PortalError('failed', `${address} is not an address that content-origins allows`);
  }
}

async function sendAsUser(
  { url, userInfoUrl, tokenOrigins, contentOrigins, method = 'GET', signal }: UserRequest,
  type?: string,
) {
  const headers: Record<string, string> = {};
  // Resolved once: the base of the page can change while the token is on its way
  const address = new URL(url, document.baseURI).href;
  checkOrigin(address, contentOrigins);
  const withToken = userInfoUrl !== undefined && mayReceiveToken(address, tokenOrigins);
  if (type !== undefined && (withToken || method === 'POST')) {
    headers['Content-Type'] = type;
  }
  if (withToken) {
    headers['Authorization'] = `Bearer ${await fetchToken(userInfoUrl)}`;
  }
  const response = await send(address, {
    method,
    headers,
    credentials: 'same-origin',
    ...(signal === undefined ? {} : { signal }),
  });
  // An address of the portal can redirect to another origin
  checkOrigin(response.url || address, contentOrigins);
  return response;
}

/** The JSON answer to a request sent as the user. */
export async function fetchJson(request: UserRequest): Promise<unknown> {
  const type = request.method === 'POST' ? 'application/json' : 'application/jwt';
  return (await sendAsUser(request, type)).json();
}

export interface Content {
  readonly text: string;
  /** Whether it came from the page's own origin, also after a redirect. */
  readonly isOwn: boolean;
  /** Where it came from in the end. */
  readonly origin: string;
}

/** Content to show on the page, from its own origin or one that `contentOrigins` allows. */
export async function fetchContent({
  contentOrigins = '',
  ...request
}: UserRequest): Promise<Content> {
  const response = await sendAsUser({ ...request, contentOrigins }, 'application/jwt');
  const { href, origin } = new URL(response.url || request.url, document.baseURI);
  return { text: await response.text(), isOwn: mayShowContent(href), origin };
}

/** A style sheet of the page's own origin, with where it is; undefined for one of another. */
export async function fetchStyles(
  href: string,
): Promise<{ readonly css: string; readonly base: string } | undefined> {
  const address = new URL(href, document.baseURI).href;
  if (!mayShowContent(address)) {
    return undefined;
  }
  const response = await send(address, { credentials: 'same-origin' });
  const base = response.url || address;
  return mayShowContent(base) ? { css: await response.text(), base } : undefined;
}

/** The text answer to a request sent as the user. */
export async function fetchText(request: UserRequest): Promise<string> {
  return (await sendAsUser(request)).text();
}
