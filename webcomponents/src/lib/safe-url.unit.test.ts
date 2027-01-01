import { describe, expect, it } from 'vite-plus/test';
import { cssUrl, safeUrl } from './safe-url';

describe('safeUrl', () => {
  it.each([
    'https://example.edu/a?b=c#d',
    'http://example.edu',
    'HTTPS://EXAMPLE.EDU',
    'mailto:help@example.edu',
    'tel:+16025550100',
    '/uPortal/p/courses',
    'courses?x=1',
    '#top',
    '//cdn.example.edu/a',
  ])('keeps %s', (url) => {
    expect(safeUrl(url)).toBe(url);
  });

  it('removes space around an address', () => {
    expect(safeUrl('  /a ')).toBe('/a');
  });

  it.each([
    'javascript:void 0',
    ' JavaScript:void 0',
    'java\nscript:void 0',
    '\u0001javascript:void 0',
    ...['\u00A0', '\uFEFF', '\u2003', '\u3000', '\u2028'].map(
      (space) => `${space}javascript:void 0`,
    ),
    'data:text/html,hi',
    'vbscript:x',
    'blob:https://example.edu/1',
    'file:///etc/hosts',
    'http://',
    '',
    null,
    undefined,
  ])('drops %j', (url) => {
    expect(safeUrl(url)).toBeUndefined();
  });
});

describe('cssUrl', () => {
  it('quotes an address', () => {
    expect(cssUrl('/logo (1).png')).toBe('url("/logo (1).png")');
  });

  it('escapes what would end the string', () => {
    expect(cssUrl('/a"b\\c\nd')).toBe('url("/a\\22 b\\5c c\\a d")');
  });
});
