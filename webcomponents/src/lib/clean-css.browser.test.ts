import { describe, expect, it, vi } from 'vite-plus/test';
import { cleanCss } from './clean-css';

const BASE = `${location.origin}/news/css/news.css`;

function cleaned(css: string, base = BASE): string {
  return Array.from(cleanCss(css, base, '.box', () => {}).cssRules, ({ cssText }) => cssText)
    .join(' ')
    .replaceAll(/\s+/g, ' ');
}

describe('cleanCss', () => {
  it.each([
    ['a { color: red; }', '.box a { color: red; }'],
    ['a, b:is(i, u)::before { color: red; }', '.box a, .box b:is(i, u)::before { color: red; }'],
    ['[title="a,b)"], i { color: red; }', '.box [title="a,b)"], .box i { color: red; }'],
    [':host { color: red; }', '.box :host { color: red; }'],
    ['@media print { a { color: red; } }', '@media print { .box a { color: red; } }'],
    [
      '@supports (color: red) { a { color: red; } }',
      '@supports (color: red) { .box a { color: red; } }',
    ],
    ['@keyframes b { 0% { color: red; } }', '@keyframes b { 0% { color: red; } }'],
    ['a { margin: var(--b); --b: 1px; }', '.box a { margin: var(--b); --b: 1px; }'],
    ['a { position: absolute; z-index: 9; }', '.box a { position: absolute; z-index: 9; }'],
  ])('keeps %s', (css, expected) => {
    expect(cleaned(css)).toBe(expected);
  });

  it.each([
    ['@import url("/a.css"); a { color: red; }', '.box a { color: red; }'],
    ['@font-face { font-family: a; src: url("/a.woff"); }', ''],
    ['a { position: fixed; color: red; }', '.box a { color: red; }'],
    ['a { position: var(--b); }', '.box a { }'],
    ['a { background-image: url("https://other.example/a.png"); }', '.box a { }'],
    [
      'a { background-image: url("//other.example/a.png"), none; color: red; }',
      '.box a { color: red; }',
    ],
    ['a { background-image: url("data:text/html,b"); }', '.box a { }'],
    ['a { background-image: image-set("https://other.example/a.png" 1x); }', '.box a { }'],
    ['a { --b: url(https://other.example/a.png); }', '.box a { }'],
    [
      'a { --b: ; background: var(--b) url(https://other.example/a.png); background-color: red; }',
      '.box a { --b: ; background-color: red; }',
    ],
    [
      'a { --b: ; list-style: var(--b) url(/a.png); list-style-position: inside !important; }',
      '.box a { --b: ; list-style-position: inside !important; }',
    ],
    [
      'a { --b: 1px; margin: var(--b); cursor: url(https://other.example/a.png), auto; }',
      '.box a { --b: 1px; margin: var(--b); }',
    ],
    ['a { --b: "a;b" [c;d]; color: red; }', '.box a { --b: "a;b" [c;d]; color: red; }'],
    ['select { appearance: base-select; }', '.box select { }'],
    ['select { appearance: var(--b); }', '.box select { }'],
    ['select { appearance: none; }', '.box select { appearance: none; }'],
    ['select::picker(select), a { color: red; }', ''],
    ['a::backdrop { color: red; }', ''],
    ['a:has(b) { color: red; }', ''],
    [`:is(!&/*"*/), :host { color: red; }`, ''],
    [`:is(!&/*'*/), :host { color: red; }`, ''],
    ['& a { color: red; }', ''],
    [':is(a b) { color: red; }', ''],
    [':not(:not(a) ~ b) { color: red; }', ''],
    [':nth-child(2n + 1 of a) { color: red; }', ''],
    [
      'a:not(:is(b, [c="d e"])):nth-child(2n + 1) { color: red; }',
      '.box a:not(:is(b, [c="d e"])):nth-child(2n+1) { color: red; }',
    ],
    [
      'a { --b: url({); position: fixed; color: red; }',
      `.box a { --b: url("${location.origin}/news/css/%7B"); color: red; }`,
    ],
    [
      '[title="::a :has("]::before { color: red; }',
      '.box [title="::a :has("]::before { color: red; }',
    ],
    [`a { --b: 'url("data:image/x,' url(https://other.example/a.png) '")'; }`, '.box a { }'],
    [`a { --b: "'" url(https://other.example/a.png) "'"; }`, '.box a { }'],
    ['a { --b: "https://other.example/a.png"; }', '.box a { --b: "https://other.example/a.png"; }'],
    ['a { --b: URL( "https://other.example/a.png" ); color: red; }', '.box a { color: red; }'],
    ['a { --b: src("https://other.example/a.png"); }', '.box a { }'],
    ['a { --b: url(/a.png; }', '.box a { }'],
    [
      'a { columns: 2; column-count: 2; column-width: 9px; column-gap: 1px; }',
      '.box a { column-gap: 1px; }',
    ],
    [`a { filter: ${'blur(1px) '.repeat(30)}; backdrop-filter: var(--b); }`, '.box a { }'],
    ['a { filter: blur(1px); }', '.box a { filter: blur(1px); }'],
    ['a { grid-template-columns: repeat(9000, 1px); }', '.box a { }'],
    [
      'a { grid-template-columns: repeat(12, 1fr) 0.33333px; }',
      '.box a { grid-template-columns: repeat(12, 1fr) 0.33333px; }',
    ],
    [`a${':is(b, i)'.repeat(100)} { color: red; }`, ''],
    ['a { --b: url(https://other.example/a.png', '.box a { }'],
    ['a { --b: url("/a.png" 1px); }', '.box a { }'],
    ['@keyframes b { }', '@keyframes b { }'],
    ['@page { margin: 1px; }', ''],
    [`a { --b: url('https://other.example/a.png'); }`, '.box a { }'],
    [`a { --b: image-set('/a.png' 1x); color: red; }`, '.box a { color: red; }'],
    ['a { color: red; & b { width: 1px; } }', '.box a { color: red; }'],
    ['i { :host:has(&) { display: none; } }', '.box i { }'],
    ['i { @media all { :not(&) { display: none; } } }', '.box i { }'],
    ['@media all { i { :not(&) { display: none; } } }', '@media all { .box i { } }'],
    ['@layer b { a { color: red; } }', ''],
    ['@container (width > 1px) { a { color: red; } }', ''],
    [
      '@namespace b url("http://www.w3.org/2000/svg"); @layer c; a { color: red; }',
      '@namespace b url("http://www.w3.org/2000/svg"); .box a { color: red; }',
    ],
    [
      '@keyframes b { 0% { background-image: url("https://other.example/a"); } }',
      '@keyframes b { 0% { } }',
    ],
  ])('removes what is not wanted in %s', (css, expected) => {
    expect(cleaned(css)).toBe(expected);
  });

  it('removes an address behind a variable', () => {
    expect(cleaned('a { background: var(--b) url(https://other.example/a.png); }')).not.toContain(
      'other',
    );
  });

  it('takes the images of its own origin from where the sheet is', () => {
    const [image, data] = ['../img/a.png', 'data:image/gif;base64,R0lGODlhAQABAAAAACw='];
    expect(cleaned(`a { background-image: url(${image}); }`)).toContain(
      `url("${location.origin}/news/img/a.png")`,
    );
    expect(cleaned(`a { background-image: url("${data}"); }`)).toContain(data);
    expect(cleaned(`a { --b: url( '${image}' ) 'x' calc(1px); }`)).toEqual(
      // One browser writes the text with other quotes
      expect.stringMatching(
        `^\\.box a \\{ --b: url\\("${location.origin}/news/img/a\\.png"\\) ['"]x['"] calc\\(1px\\); \\}$`,
      ),
    );
  });

  it.each(['a { --b: "/a.png', 'a { --b: url(/a.png', 'a { --b: 1px /* c */ 2px; }'])(
    'keeps or removes %s, as the browser writes it, and nothing of it stays open',
    (css) => {
      // Some browsers close what is open, or leave out a comment, and others keep the text
      const [rule] = cleanCss(css, BASE, '.box', () => {}).cssRules;
      const style = rule instanceof CSSStyleRule ? rule.style.getPropertyValue('--b').trim() : '-';
      expect(['', '"/a.png"', `url("${location.origin}/a.png")`, '1px 2px']).toContain(
        style.replaceAll(/ +/g, ' '),
      );
    },
  );

  it('takes the image of a value with a variable from where the sheet is', () => {
    expect(cleaned('a { background: var(--b) url(img/a.png); }')).toBe(
      `.box a { background: var(--b) url("${location.origin}/news/css/img/a.png"); }`,
    );
  });

  it.each([
    'a{'.repeat(5000),
    '@media all{'.repeat(5000),
    `${':is('.repeat(5000)}a{}`,
    'a{b:"}";'.repeat(5000),
    'a{/*}*/'.repeat(5000),
    'a{b:url(});'.repeat(5000),
    'a{b:(};)'.repeat(5000),
    'a { --b: u\\72l(/a.png); }',
    `b{--a:"\\\r\n"}${':is('.repeat(5000)}`,
    `b{--a:url(${' '.repeat(101)}")" )}${'a{'.repeat(5000)}`,
    `b{--a:url(\u00A0")}${'a{'.repeat(5000)}`,
    `b{--a:#url(")")}${'a{'.repeat(5000)}`,
    `<!--url(a"){} ${'a{'.repeat(5000)}`,
    'a { --b: \u00D7url(/a.png); }',
  ])('refuses a sheet that goes too deep, or could: %.12s', (css) => {
    expect(() => cleaned(css)).toThrow('too many brackets');
  });

  it('refuses a very long sheet', () => {
    expect(() => cleaned(' '.repeat(500_001))).toThrow('more than 500000 characters');
  });

  it('reads brackets as a browser does', () => {
    const css = '.a\\{ { --b: "{"; } '.repeat(60) + 'a { --b: url({); } '.repeat(60);
    expect(cleanCss(css, BASE, '.box', () => {}).cssRules).toHaveLength(120);
  });

  it('keeps an image of many characters, also the same ones', () => {
    const image = `${'A'.repeat(20_000)}${'b+/9'.repeat(5000)}`;
    const css = `a { background-image: url(data:image/png;base64,${image}); }`;
    expect(cleaned(css)).toContain(image);
  });

  it('is fast with long selectors', () => {
    const start = performance.now();
    for (const part of ['a:b', '.a', ':is(a)', '[a]', '#a']) {
      expect(() => cleaned(`${part.repeat(100_000 / part.length)}a { color: red; }`)).toThrow(
        'very many parts',
      );
      cleaned(`${part.repeat(450)}a { color: red; }`);
    }
    cleaned(`${'a'.repeat(100_000)} { color: red; }`);
    cleaned(`${'a,'.repeat(50_000)}a { color: red; }`);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('is fast with long chains of selectors', () => {
    const start = performance.now();
    for (const part of [
      '.a ',
      '.a>',
      'b + ',
      '* ',
      '.a/**/',
      '[a="b"]',
      '[a=","] ',
      ':not(.a, .b) ',
      '.\\61 ',
    ]) {
      const chain = `${part.repeat(Math.floor(490_000 / part.length))}a`;
      for (const css of [
        `${chain} { }`,
        `${chain}:is({}) { }`,
        `:is(b, ${chain}, {;}) i { }`,
        `b { } ${chain}, b { }`,
        `@media all { b, ${chain} { } }`,
      ]) {
        expect(() => cleaned(css)).toThrow('very many parts');
      }
      cleaned(`${part.repeat(150)}a { color: red; }`);
    }
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it('keeps long lists of selectors, values and comments', () => {
    const many = Array.from({ length: 2000 }, (_, index) => `.a${index} > b`).join(', ');
    const css = `/* ${'a b, { '.repeat(2000)} */ ${many} { color: red; --a: ${'a '.repeat(2000)}; }`;
    expect(cleaned(css)).toContain('.a1999 > b');
    const listed = `:is(${'.a, '.repeat(900)}b) { } ${'/* a */ '.repeat(2000)} b { color: red; }`;
    expect(cleaned(listed)).toContain('color: red');
  });

  it('asks for each rule whether there is time', () => {
    const checkTime = vi.fn();
    cleanCss('a { } @media all { b { } i { } }', BASE, '.box', checkTime);
    expect(checkTime).toHaveBeenCalledTimes(6);
  });

  it('is fast with long values', () => {
    const start = performance.now();
    for (const part of [' ', "'", 'url(', '(', 'a', 'a(', '\u00a0']) {
      const css = `b { --a: "url(${part.repeat(50_000)}"; --b: url(${part.repeat(50_000)}) }`;
      if (/^['a \u00a0]+$/.test(part)) {
        cleaned(css);
      } else {
        // It looks like a long selector, and is refused as soon
        expect(() => cleaned(css)).toThrow('very many parts');
      }
    }
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
