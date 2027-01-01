import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Portlet } from '../../lib/registry';
import { FetchStub, json, text } from '../../test-support/fetch-stub';
import { stubPageAddress } from '../../test-support/page-address';
import {
  byMenuOrder,
  currentOrganization,
  loadFavorites,
  loadUser,
  organizationLogo,
  saveFavorite,
  withFavorite,
} from './esco-api';
import { favoritesSize, isSmall, screenSize } from './sizes';

const { signal } = new AbortController();
const token = (claims: object) =>
  `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
const request = { url: '/layout', userInfoUrl: '/userinfo' };
let server: FetchStub;

beforeEach(() => {
  stubPageAddress();
  server = new FetchStub().on('GET', '/userinfo', text(token({ name: 'Sam', ids: ['1', '2'] })));
});

describe('loadFavorites', () => {
  const layout = (favorites: unknown, hasFavorites: unknown = 'true') =>
    json({ authenticated: 'true', layout: { globals: { hasFavorites }, favorites } });

  it('lists the favorites of the layout in order', async () => {
    server.on(
      'GET',
      '/layout',
      layout([{ content: [{ fname: 'b' }, { content: [{ fname: 'a' }] }] }, { name: 'no fname' }]),
    );
    expect(await loadFavorites(request, signal)).toEqual(['b', 'a']);
  });

  it('is empty for a user without favorites and for a guest', async () => {
    server.on('GET', '/layout', layout([{ fname: 'a' }], null));
    expect(await loadFavorites(request, signal)).toEqual([]);
    server.on('GET', '/layout', json({ authenticated: null }));
    expect(await loadFavorites(request, signal)).toEqual([]);
  });
});

describe('loadUser', () => {
  const user = {
    userInfoUrl: '/userinfo',
    organizationsUrl: '/orgs',
    allOrganizationsPath: 'ids',
    debug: false,
  };

  it('reads the user and their organizations', async () => {
    server.on('GET', '/orgs', json({ 1: { id: '1' }, 2: 'not an organization' }));
    const data = await loadUser(user, signal);
    expect(data.user['name']).toBe('Sam');
    expect(data.organizations).toEqual([{ id: '1' }]);
    expect(server.requestsTo('/orgs')[0]?.url).toBe('/orgs?ids=1%2C2');
  });

  it('reads one organization that is a text', async () => {
    server.on('GET', '/orgs', json({}));
    await loadUser({ ...user, allOrganizationsPath: 'name' }, signal);
    expect(server.requestsTo('/orgs')[0]?.url).toBe('/orgs?ids=Sam');
  });

  it('asks for no organizations without an address or ids', async () => {
    await loadUser({ ...user, organizationsUrl: '' }, signal);
    await loadUser({ ...user, allOrganizationsPath: 'other' }, signal);
    expect(server.requestsTo('/orgs')).toHaveLength(0);
  });

  it('keeps the user when the organizations fail', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const data = await loadUser(user, signal);
    expect(data).toMatchObject({ user: { name: 'Sam' }, organizations: [] });
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it('reads plain JSON in debug mode', async () => {
    server
      .on('GET', '/userinfo', json({ name: 'Demo' }))
      .on('GET', '/orgs', json({ a: { id: '1' } }));
    expect(await loadUser({ ...user, debug: true }, signal)).toEqual({
      user: { name: 'Demo' },
      organizations: [{ id: '1' }],
    });
    server.on('GET', '/userinfo', json([]));
    expect(await loadUser({ ...user, organizationsUrl: '', debug: true }, signal)).toEqual({
      user: {},
      organizations: [],
    });
  });
});

describe('organizations', () => {
  const organizations = [
    { id: '1', logo: ['/one.png'] },
    { id: '2', logo: '/two.png' },
  ];

  it('finds the current one by its id, else takes the first', () => {
    expect(currentOrganization({ user: { now: '2' }, organizations }, 'now')).toBe(
      organizations[1],
    );
    expect(currentOrganization({ user: { now: '9' }, organizations }, 'now')).toEqual({});
    expect(currentOrganization({ user: {}, organizations }, 'now')).toBe(organizations[0]);
    expect(currentOrganization({ user: {}, organizations: [] }, 'now')).toEqual({});
  });

  it('finds the logo in a list or a text', () => {
    expect(organizations.map((organization) => organizationLogo(organization, 'logo'))).toEqual([
      '/one.png',
      '/two.png',
    ]);
    expect(organizationLogo({}, 'logo')).toBeUndefined();
  });
});

it('saveFavorite sends nothing in debug mode', async () => {
  await saveFavorite({ url: '/f', userInfoUrl: undefined, channelId: '1', favorite: true });
  expect(server.requests).toHaveLength(0);
});

it('withFavorite adds at the end or takes out, and may be repeated', () => {
  expect(withFavorite(['a', 'b'], 'a', false)).toEqual(['b']);
  expect(withFavorite(['b'], 'a', false)).toEqual(['b']);
  expect(withFavorite(['a'], 'b', true)).toEqual(['a', 'b']);
  expect(withFavorite(['a', 'b'], 'a', true)).toEqual(['a', 'b']);
  expect(withFavorite(undefined, 'a', true)).toEqual(['a']);
});

it('byMenuOrder puts numbered portlets first, then sorts by title', () => {
  const portlet = (title: string, order?: string): Portlet => ({
    fname: title,
    title,
    parameters: order === undefined ? {} : { escoMenuOrder: { value: order } },
  });
  const sorted = [
    portlet('zebra'),
    portlet('Apple'),
    portlet('Ten', '10'),
    portlet('Two', '2'),
    portlet(' éclair'),
    portlet('Odd', 'x'),
  ].toSorted(byMenuOrder);
  expect(sorted.map(({ title }) => title.trim())).toEqual([
    'Two',
    'Ten',
    'Apple',
    'éclair',
    'Odd',
    'zebra',
  ]);
});

describe('sizes', () => {
  it('names a width', () => {
    expect([479, 480, 767, 768, 1679, 1680].map(screenSize)).toEqual([
      'smaller',
      'small',
      'small',
      'medium',
      'medium',
      'large',
    ]);
    expect(isSmall('smaller') && isSmall('small') && !isSmall('medium')).toBe(true);
  });

  it('makes the favorites smaller than the services', () => {
    expect([
      favoritesSize('smaller', 2000),
      favoritesSize('large', 600),
      favoritesSize('small', 2000),
      favoritesSize('large', 1279),
      favoritesSize('medium', 2000),
      favoritesSize('large', 1679),
      favoritesSize('large', 1680),
    ]).toEqual(['smaller', 'smaller', 'small', 'small', 'medium', 'medium', 'large']);
  });
});
