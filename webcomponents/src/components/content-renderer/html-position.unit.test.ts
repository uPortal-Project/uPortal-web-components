import { describe, expect, it } from 'vite-plus/test';
import { HtmlPosition, placeValue } from './html-position';

const after = (...pieces: string[]) => {
  const position = new HtmlPosition();
  for (const piece of pieces) {
    position.read(piece);
  }
  return position;
};

describe('HtmlPosition', () => {
  it.each([
    ['', 'text'],
    ['5 < 6', 'text'],
    ['a <<', 'name'],
    ['<', 'name'],
    ['<im', 'name'],
    ['<p ', 'tag'],
    ['<br/', 'tag'],
    ['<p a', 'tag'],
    ['<p a=', 'value'],
    ['<p a= ', 'value'],
    ['<p a=b', 'value'],
    ['<p a=b"', 'value'],
    ['<p a=b ', 'tag'],
    ['<p a=b>', 'text'],
    ['<p a="b > <i>', '"'],
    ['<p a=\'b"', "'"],
    ['<p a="b"', 'tag'],
    ['<p a="b">c', 'text'],
    ['</p', 'name'],
    ['</p>', 'text'],
    ['</>', 'text'],
    ['</ a', 'comment'],
    ['</ a>', 'text'],
    ['<!-- a > b', 'comment'],
    ['<!-- a -->', 'text'],
    ['<!-- a --!>', 'text'],
    ['<!-->', 'text'],
    ['<!--->', 'text'],
    ['<!---->', 'text'],
    ['<!--!>', 'comment'],
    ['<!---!>', 'comment'],
    ['<p ="', 'tag'],
    ['<p a ="', '"'],
    ['<p a="b"="', 'tag'],
    ['<p/="', 'tag'],
    ['<p a=b\u00A0', 'value'],
    ['<svg><title/><p a="', '"'],
    ['<svg><title>a', 'text'],
    ['<svg a="b"><style></svg><style>', 'raw'],
    ['<svg/><title>', 'raw'],
    ['<svg><p><textarea>', 'raw'],
    ['<svg><g></p><textarea>', 'raw'],
    ['<svg><desc><p></desc><style>', 'text'],
    ['<svg><foreignObject><textarea>', 'raw'],
    ['<svg><foreignObject><textarea></textarea></foreignObject><title/><g a="', '"'],
    ['<svg><foreignObject></svg><textarea>', 'raw'],
    ['<math><mi><textarea>', 'raw'],
    ['<svg><mi><title/><g a="', '"'],
    ['<math><desc><xmp>', 'text'],
    ['<math></svg><style>', 'text'],
    ['<svg><font color="a"><style>', 'raw'],
    ['<svg><font size=1><style>', 'raw'],
    ['<svg><font class="size" data-color="a"><style>', 'text'],
    ['<svg a=b/><title>', 'text'],
    ['<!doctype html', 'comment'],
    ['<!doctype html>', 'text'],
    ['<!>', 'text'],
    ['<?a>', 'text'],
    ['<style>a > b', 'raw'],
    ['<STYLE media="a">b </styles>', 'raw'],
    ['<style>a</style', 'raw'],
    ['<style>a</style ', 'tag'],
    ['<style>a</style>', 'text'],
    ['<style-guide>', 'text'],
    ['<p title="<style>">', 'text'],
    ['<textarea><b>', 'raw'],
  ])('reads %j', (text, expected) => {
    expect(after(text).at).toBe(expected);
    // The same in pieces of a character
    expect(after(...text.split('')).at).toBe(expected);
  });
});

it('is fast with a long name', () => {
  const start = performance.now();
  after(`<${'a'.repeat(300_000)}`);
  expect(performance.now() - start).toBeLessThan(500);
});

it('knows whether a form is open', () => {
  expect(after('<form a="b"><p>').isInForm).toBe(true);
  expect(after('<form><p></form>').isInForm).toBe(false);
});

describe('placeValue', () => {
  const clean = () => '[clean]';

  it.each([
    ['<p>', 'a & b', 'a & b'],
    ['<p>', '<b>', '[clean]'],
    ['<p title="a > ', '" src=\'b', '&#34; src=&#39;b'],
    ['<p title=', 'a b=c', 'a&#32;b&#61;c'],
    ['<', 'img src=a', 'img&#32;src&#61;a'],
    ['<input ', 'checked class="a b"', 'checked class="a b"'],
    ['<input ', 'src=a?', 'src&#61;a?'],
    ['<form ', 'action="/a"', 'action&#61;&#34;&#47;a&#34;'],
    ['<input ', 'aria-label="a" disabled', 'aria-label="a" disabled'],
    ['<input ', 'title="a', 'title&#61;&#34;a'],
    ['<!-- ', 'a -->', 'a --'],
    ['<style>', 'a > b {}</style>', 'a > b {}/style>'],
    ['<textarea>', '5 < 6', '5 &#60; 6'],
  ])('keeps after %j the value %j', (before, value, expected) => {
    expect(placeValue(value, after(before), clean)).toBe(expected);
  });
});
