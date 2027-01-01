import { expect, it, vi } from 'vite-plus/test';
import { stubPageAddress } from '../test-support/page-address';
import { mayReceiveToken } from './token-origins';

const ALLOWED = 'https://api.example.edu\n  https://news.example.edu:8443';

it.each([
  // The page's own origin
  ['/api', true],
  ['api?category=News', true],
  ['https://portal.test/api', true],
  ['HTTPS://PORTAL.test:443/api', true],
  ['//portal.test/api', true],
  ['http://portal.test/api', false],
  ['https://portal.test:8443/api', false],
  ['https://sub.portal.test/api', false],
  ['https://portal.test.example.org/api', false],
  // Allowed origins
  ['https://api.example.edu/orgs', true],
  ['//api.example.edu/orgs', true],
  [' https://api.example.edu:443/orgs', true],
  ['https://news.example.edu:8443/feed', true],
  ['https://news.example.edu/feed', false],
  ['http://api.example.edu/orgs', false],
  ['https://api.example.edu:8443/orgs', false],
  ['https://v2.api.example.edu/orgs', false],
  // Any other
  ['https://other.example.org/feed', false],
  ['//other.example.org/feed', false],
  [String.raw`\\other.example.org\feed`, false],
  ['/\t/other.example.org/feed', false],
  // Credentials
  ['https://portal.test@other.example.org/', false],
  ['https://user@portal.test/api', false],
  ['https://:secret@api.example.edu/orgs', false],
  // Not an address of a service
  ['data:text/xml,<rss/>', false],
  ['https://', false],
])('%s: %s', (url, expected) => {
  stubPageAddress();
  expect(mayReceiveToken(url, ALLOWED)).toBe(expected);
});

it.each([
  ['*'],
  ['https://*.example.edu'],
  ['https://api.example.edu/'],
  ['https://api.example.edu/orgs'],
  ['api.example.edu'],
  ['http://api.example.edu'],
  ['https://api.example.edu,https://news.example.edu'],
  ['null'],
])('ignores the entry "%s", and says so once', (value) => {
  const logged = vi.spyOn(console, 'error').mockReturnValue();
  stubPageAddress();
  expect(mayReceiveToken('https://api.example.edu/orgs', value)).toBe(false);
  expect(mayReceiveToken('http://api.example.edu/orgs', value)).toBe(false);
  expect(mayReceiveToken('data:,', value)).toBe(false);
  expect(mayReceiveToken('/api', value)).toBe(true);
  expect(mayReceiveToken('https://good.example.edu/', `${value} https://good.example.edu`)).toBe(
    true,
  );
  expect(logged).toHaveBeenCalledOnce();
  expect(logged.mock.lastCall?.[0]).toContain(`"${value}"`);
  logged.mockRestore();
});

it('counts nothing as the own origin of a page without one', () => {
  stubPageAddress('data:text/html,');
  expect(mayReceiveToken('data:,')).toBe(false);
});

it('counts a portal without https as the page’s own origin', () => {
  stubPageAddress('http://localhost:8080/uPortal/');
  expect(mayReceiveToken('/api')).toBe(true);
  expect(mayReceiveToken('http://localhost:8081/api')).toBe(false);
});

it('reads a relative address as the page’s base does', () => {
  stubPageAddress('https://portal.test/', 'https://cdn.example.org/');
  expect(mayReceiveToken('/api')).toBe(false);
  expect(mayReceiveToken('https://portal.test/api')).toBe(true);
});
