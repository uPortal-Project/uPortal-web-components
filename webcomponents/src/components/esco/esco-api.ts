import { getPath } from '../../lib/get-path';
import { isObject, type JsonObject } from '../../lib/guards';
import { fetchJson, fetchToken, readClaims } from '../../lib/portal-api';
import { parameter, readRegistry, type Portlet } from '../../lib/registry';

export const PORTAL_CONTEXT = '/uPortal';
export const FAVORITES_URL = `${PORTAL_CONTEXT}/api/layout`;
export const LAYOUT_URL = `${PORTAL_CONTEXT}/api/v4-3/dlm/layout.json`;
export const REGISTRY_URL = `${PORTAL_CONTEXT}/api/v4-3/dlm/portletRegistry.json`;
export const USER_INFO_URL = `${PORTAL_CONTEXT}/api/v5-1/userinfo`;
export const SIGN_OUT_URL = `${PORTAL_CONTEXT}/Logout`;

export interface ApiRequest {
  readonly url: string;
  readonly userInfoUrl: string | undefined;
  readonly tokenOrigins?: string;
}

export async function loadPortlets(request: ApiRequest, signal: AbortSignal): Promise<Portlet[]> {
  return readRegistry(await fetchJson({ ...request, signal }));
}

/** The fnames in a tree of favorites, in order. */
function* favoriteNames(node: unknown): Generator<string> {
  if (Array.isArray(node)) {
    for (const child of node) {
      yield* favoriteNames(child);
    }
    return;
  }
  const content = getPath(node, 'content');
  if (content) {
    yield* favoriteNames(content);
    return;
  }
  const fname = getPath(node, 'fname');
  if (typeof fname === 'string') {
    yield fname;
  }
}

/** The fnames of the user's favorites in the order of their layout. */
export async function loadFavorites(request: ApiRequest, signal: AbortSignal): Promise<string[]> {
  const body = await fetchJson({ ...request, signal });
  const hasFavorites =
    getPath(body, 'authenticated') && getPath(body, 'layout.globals.hasFavorites');
  return hasFavorites ? [...new Set(favoriteNames(getPath(body, 'layout.favorites')))] : [];
}

export interface FavoriteChange {
  readonly url: string;
  readonly userInfoUrl: string | undefined;
  readonly tokenOrigins?: string;
  readonly channelId: string;
  readonly favorite: boolean;
}

/** Adds a portlet to the user's favorites or removes it. */
export async function saveFavorite({
  url,
  userInfoUrl,
  tokenOrigins = '',
  channelId,
  favorite,
}: FavoriteChange): Promise<void> {
  if (userInfoUrl === undefined) {
    // Debug mode changes only what the page shows
    return;
  }
  const query = new URLSearchParams({
    action: favorite ? 'addFavorite' : 'removeFavorite',
    channelId,
  });
  await fetchJson({
    url: `${url}?${query.toString()}`,
    userInfoUrl,
    tokenOrigins,
    method: 'POST',
  });
}

/** The favorites with one added at the end or taken out; the same when that is so already. */
export function withFavorite(
  favorites: readonly string[] | undefined,
  fname: string,
  favorite: boolean,
): string[] {
  const others = (favorites ?? []).filter((other) => other !== fname);
  if (!favorite) {
    return others;
  }
  return favorites?.includes(fname) ? [...favorites] : [...others, fname];
}

/** An organization of the site's own API, in any form with an `id` and a `displayName`. */
export type Organization = JsonObject;

/** The claims of an ID token, or an object like them. */
export type UserInfo = JsonObject;

export interface UserRequest {
  readonly userInfoUrl: string;
  readonly tokenOrigins?: string;
  readonly organizationsUrl: string;
  readonly allOrganizationsPath: string;
  readonly debug: boolean;
}

export interface UserData {
  readonly user: UserInfo;
  readonly organizations: readonly Organization[];
}

function readOrganizations(body: unknown): Organization[] {
  return Object.values(isObject(body) ? body : {}).filter(isObject);
}

/** The user of the ID token, and the organizations of the user when the site has an API for them. */
export async function loadUser(
  { userInfoUrl, tokenOrigins = '', organizationsUrl, allOrganizationsPath, debug }: UserRequest,
  signal: AbortSignal,
): Promise<UserData> {
  if (debug) {
    const read = (url: string) => fetchJson({ url, userInfoUrl: undefined, signal });
    const user = await read(userInfoUrl);
    return {
      user: isObject(user) ? user : {},
      organizations: organizationsUrl ? readOrganizations(await read(organizationsUrl)) : [],
    };
  }
  const user = readClaims(await fetchToken(userInfoUrl));
  const ids = getPath(user, allOrganizationsPath);
  const list = Array.isArray(ids) ? ids.join(',') : typeof ids === 'string' ? ids : '';
  if (!organizationsUrl || !list) {
    return { user, organizations: [] };
  }
  const url = `${organizationsUrl}?ids=${encodeURIComponent(list)}`;
  // The user's name is worth showing even when the organizations are not there
  const organizations = await fetchJson({ url, userInfoUrl, tokenOrigins, signal }).catch(
    (error: unknown) => {
      console.error(error);
      return {};
    },
  );
  return { user, organizations: readOrganizations(organizations) };
}

/** The user's current organization, by the id in the ID token, else the first one. */
export function currentOrganization(
  { user, organizations }: UserData,
  currentPath: string,
): Organization {
  const id = getPath(user, currentPath);
  return (
    (typeof id === 'string'
      ? organizations.find((organization) => organization['id'] === id)
      : organizations[0]) ?? {}
  );
}

export function organizationLogo(organization: Organization, path: string): string | undefined {
  const logo = getPath(organization, path);
  const first: unknown = Array.isArray(logo) ? logo[0] : logo;
  return typeof first === 'string' && first !== '' ? first : undefined;
}

function menuOrder(portlet: Portlet): number {
  return Number.parseInt(parameter(portlet, 'escoMenuOrder') ?? '', 10);
}

/** Portlets with an `escoMenuOrder` by that number, then the others by title. */
export function byMenuOrder(a: Portlet, b: Portlet): number {
  const [first, second] = [menuOrder(a), menuOrder(b)];
  if (Number.isNaN(first) && Number.isNaN(second)) {
    return a.title.trim().localeCompare(b.title.trim(), undefined, { sensitivity: 'accent' });
  }
  if (Number.isNaN(first)) {
    return 1;
  }
  return Number.isNaN(second) ? -1 : first - second;
}
