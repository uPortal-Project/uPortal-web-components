import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { FetchStub, json, text } from '../test-support/fetch-stub';
import { stubPageAddress } from '../test-support/page-address';
import { fetchJson, fetchText, fetchToken, problemKind, readClaims } from './portal-api';

const USER_INFO = '/userinfo';
let server: FetchStub;

beforeEach(() => {
  stubPageAddress();
  server = new FetchStub().on('GET', USER_INFO, text('token-1'));
});

describe('fetchJson', () => {
  it('sends the ID token of the user', async () => {
    server.on('GET', '/data', json({ a: 1 }));
    expect(await fetchJson({ url: '/data', userInfoUrl: USER_INFO })).toEqual({ a: 1 });
    expect(server.requestsTo('/data')[0]?.headers).toEqual({
      Authorization: 'Bearer token-1',
      'Content-Type': 'application/jwt',
    });
  });

  it('sends a change as JSON', async () => {
    server.on('POST', '/data', json({}));
    await fetchJson({ url: '/data', userInfoUrl: USER_INFO, method: 'POST' });
    expect(server.requestsTo('/data')[0]?.headers['Content-Type']).toBe('application/json');
  });

  it('asks without a token when it has no place to get one', async () => {
    server.on('GET', '/feed', text('<rss/>'));
    const { signal } = new AbortController();
    expect(await fetchText({ url: '/feed', userInfoUrl: undefined, signal })).toBe('<rss/>');
    expect(server.requestsTo('/feed')[0]?.headers).toEqual({});
    expect(server.requestsTo(USER_INFO)).toHaveLength(0);
  });

  it('sends the token to another origin only when the page allows it', async () => {
    const url = 'https://api.example.edu/data';
    const request = { url, userInfoUrl: USER_INFO };
    server.on('GET', url, json({})).on('POST', url, json({}));
    await fetchJson(request);
    await fetchJson({ ...request, method: 'POST' });
    expect(server.requestsTo(USER_INFO)).toHaveLength(0);
    await fetchJson({ ...request, tokenOrigins: 'https://api.example.edu' });
    expect(server.requestsTo(url).map(({ headers }) => headers)).toEqual([
      {},
      { 'Content-Type': 'application/json' },
      { Authorization: 'Bearer token-1', 'Content-Type': 'application/jwt' },
    ]);
  });

  it('sends the token where it looked, when the base of the page changes meanwhile', async () => {
    server.on('GET', '/data', json({})).on('GET', USER_INFO, () => {
      stubPageAddress('https://portal.test/', 'https://other.example.org/');
      return text('token-1');
    });
    await fetchJson({ url: '/data', userInfoUrl: USER_INFO });
    expect(server.requests.map(({ url }) => url)).toEqual([USER_INFO, '/data']);
  });

  it.each([
    [401, 'signed-out'],
    [403, 'failed'],
    [500, 'failed'],
  ] as const)('fails for %s as %s', async (status, kind) => {
    server.on('GET', '/data', text('', status));
    const error: unknown = await fetchJson({ url: '/data', userInfoUrl: USER_INFO }).catch(
      (reason: unknown) => reason,
    );
    expect(problemKind(error)).toBe(kind);
  });

  it('counts an error of the network or of JSON as a failure', () => {
    expect(problemKind(new TypeError('offline'))).toBe('failed');
  });
});

describe('fetchToken', () => {
  it('shares a call made at the same time, and asks again later', async () => {
    await Promise.all([fetchToken(USER_INFO), fetchToken(USER_INFO)]);
    expect(server.requestsTo(USER_INFO)).toHaveLength(1);
    await fetchToken(USER_INFO);
    expect(server.requestsTo(USER_INFO)).toHaveLength(2);
  });

  it('gives up on a portal that does not answer', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      (_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            reject(signal.reason as Error);
          });
        }),
    );
    const token = fetchToken(USER_INFO);
    vi.advanceTimersByTime(30_000);
    await expect(token).rejects.toThrow('in time');
    vi.useRealTimers();
    server = new FetchStub().on('GET', USER_INFO, text('token-3'));
    expect(await fetchToken(USER_INFO)).toBe('token-3');
  });

  it('ends a request that its element gives up, before or after it began', async () => {
    const element = new AbortController();
    const seen: AbortSignal[] = [];
    vi.stubGlobal('fetch', (_url: string, { signal }: { signal: AbortSignal }) => {
      seen.push(signal);
      return Promise.resolve(json({}));
    });
    const request = { url: '/data', userInfoUrl: undefined, signal: element.signal };
    await fetchJson(request);
    expect(seen[0]?.aborted).toBe(false);
    element.abort();
    expect(seen[0]?.aborted).toBe(true);
    await fetchJson(request);
    expect(seen[1]?.aborted).toBe(true);
  });

  it('asks again after a failure', async () => {
    server.on('GET', USER_INFO, text('', 401));
    await expect(fetchToken(USER_INFO)).rejects.toThrow('answered 401');
    server.on('GET', USER_INFO, text('token-2'));
    expect(await fetchToken(USER_INFO)).toBe('token-2');
  });
});

describe('readClaims', () => {
  const token = (payload: string) => `h.${Buffer.from(payload).toString('base64url')}.s`;

  it('reads a name in any script', () => {
    expect(readClaims(token('{"name":"Zoë 李"}'))).toEqual({ name: 'Zoë 李' });
  });

  it('refuses what is not a token', () => {
    expect(() => readClaims('')).toThrow();
    expect(() => readClaims(token('[]'))).toThrow('no claims');
  });
});
