import { describe, expect, it, vi } from 'vite-plus/test';
import { cleanHtml, copyWanted, sanitize, type CleanHtmlOptions } from './clean-html';
import { startWork } from './patience';

const PORTLET: CleanHtmlOptions = { profile: 'portlet' };

function cleaned(html: string, options = PORTLET): string {
  const container = document.createElement('div');
  // The tests measure the time themselves
  container.append(cleanHtml(html, options, () => {}));
  return container.innerHTML;
}

const KEPT = [
  '<h2 class="title" id="news">News</h2><p>Pay <strong>today</strong><br>or later</p>',
  '<ul><li>One</li></ul><table><tbody><tr><td colspan="2">Two</td></tr></tbody></table>',
  '<a href="/uPortal/p/news">More</a> <a href="mailto:help@example.edu">Mail</a>',
  '<a href="https://library.example.edu/" target="_blank" rel="noopener noreferrer">Library</a>',
  '<img src="/logo.png" alt="Logo"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="">',
  '<div role="status" aria-live="polite" aria-label="News" tabindex="0">Text</div>',
  '<p style="color: red; text-align: center; width: 90%; float: left;">Text</p>',
  '<form action="/answer" method="POST"><label for="why">Why</label><input id="why" name="why"></form>',
  '<form action="/answer" target="_self"><button name="matches" value="1">Go</button></form>',
  '<p data-a="b" class="c">Text</p>',
  '<form><label for="field-name">Name</label><input id="field-name" name="field-name"></form>',
  '<p style="margin-inline: auto; padding-block: 3px; color: oklch(0.5 0.1 20);">Text</p>',
  '<a href="/a.pdf" download="" title="a --&gt; b">Text</a>',
  '5 &lt; 6 &amp; 7',
];

const CHANGED = [
  ['a script', '<script>void 0</script>Text', 'Text'],
  [
    'a style sheet',
    '<style>p { color: red }</style><link rel="stylesheet" href="/a.css">Text',
    'Text',
  ],
  [
    'a frame, a drawing and a comment',
    '<iframe src="/a"></iframe><svg><a></a></svg><!-- a -->Text',
    'Text',
  ],
  [
    'event handlers',
    '<p onclick="void 0">Text</p><img src="/a.png" onerror="void 0">',
    '<p>Text</p><img src="/a.png">',
  ],
  ['the address of a script', '<a href="java&#10;script:void 0">Text</a>', '<a>Text</a>'],
  ['data in place of an image', '<img src="data:text/html,Text">', '<img>'],
  [
    'the action of a form',
    '<form action="javascript:void 0"><input name="getAttribute"></form>',
    '<input name="getAttribute">',
  ],
  [
    'an action of a button',
    '<button formaction="javascript:void 0">Go</button>',
    '<button>Go</button>',
  ],
  [
    'the relation of a link',
    '<a href="/a" rel="opener" target="x">Text</a>',
    '<a href="/a" target="x" rel="noopener noreferrer">Text</a>',
  ],
  ['the window of a form', '<form target="x"></form>', '<form target="_blank"></form>'],
  [
    'a place over the page',
    '<p style="color: red; position: fixed; inset: 0; z-index: 9; margin-top: -9em; --a: 1">Text</p>',
    '<p style="color: red;">Text</p>',
  ],
  [
    'an image in a style',
    '<p style="background: url(/a.png) red">Text</p>',
    '<p style="background-color: red;">Text</p>',
  ],
  [
    'an image whose attribute does not end',
    `<img src="/a?<p>Text</p>"><p>More</p>`,
    '<img><p>More</p>',
  ],
  [
    'a style with nothing left',
    '<p style="position: absolute; color: var(--a)">Text</p>',
    '<p>Text</p>',
  ],
  [
    'only the tag of an unknown element',
    '<p>Read <o:p>this</o:p> <x-note>now</x-note></p>',
    '<p>Read this now</p>',
  ],
] as const;

// Chromium has the Sanitizer API, and there both have to give the same; not every browser has it
const CLEANERS = [
  ...('Sanitizer' in window || navigator.userAgent.includes('Chrome') ? ['the Sanitizer API'] : []),
  'DOMPurify',
];

describe.each(CLEANERS)('cleanHtml with %s', (cleaner) => {
  const useCleaner = () => {
    if (cleaner === 'DOMPurify') {
      vi.stubGlobal('Sanitizer', undefined);
    } else {
      expect(window).toHaveProperty('Sanitizer');
    }
  };

  it.each(KEPT)('keeps %s', (html) => {
    useCleaner();
    expect(cleaned(html)).toBe(html);
  });

  it.each(CHANGED)('removes %s', (_name, html, expected) => {
    useCleaner();
    expect(cleaned(html)).toBe(expected);
  });

  it('keeps less in the strict profile', () => {
    useCleaner();
    const strict: CleanHtmlOptions = { profile: 'strict' };
    const html = `<p class="a" role="note" data-b="c" aria-label="d" id="e"
      style="color: red; padding: 1px; width: 9px">Text</p><img src="/a.png" style="width: 40px;">`;
    expect(cleaned(html, strict)).toBe(
      '<p id="e" style="color: red;">Text</p><img src="/a.png" style="width: 40px;">',
    );
  });

  it('can leave out a form and keep its fields', () => {
    useCleaner();
    const html = '<form action="/a">Name <input name="a"></form>';
    expect(cleaned(html, { ...PORTLET, fieldsOnly: true })).toBe('Name <input name="a">');
  });

  it('keeps the elements that are asked for, with addresses of the page only', () => {
    useCleaner();
    const options = { ...PORTLET, keepsElement: (name: string) => name === 'x-listed' };
    const other = `<x-listed messages="[]" api-url="https://other.example/a" b="//other.example"
      c="\\\\other.example" d=" https:other.example" token-origins="a" form-origins="a" onclick="void 0"></x-listed>`;
    expect(cleaned(other, options)).toBe('<x-listed></x-listed>');
    const own = `<x-listed api-url="/a" b="${location.origin}/b" c="Read: this" d="data:image/gif,a"></x-listed>`;
    expect(cleaned(own, options)).toBe(own);
  });

  it('gives plain elements, also when the markup asks for a special one', () => {
    useCleaner();
    const name = `x-button-${cleaner === 'DOMPurify' ? 'a' : 'b'}`;
    class Special extends HTMLButtonElement {}
    customElements.define(name, Special, { extends: 'button' });
    const container = document.createElement('div');
    container.append(
      document.importNode(
        cleanHtml(`<button is="${name}" class="a"><b>Go</b></button>`, PORTLET),
        true,
      ),
    );
    expect(container.innerHTML).toBe('<button class="a"><b>Go</b></button>');
    expect(container.firstChild).not.toBeInstanceOf(Special);
    const form = '<form is="x-form" action="/a"><input name="localName"></form>Text';
    expect(cleaned(form)).toMatch(/Text$/);
  });

  it.each(['attributes', 'nodeName', 'ownerDocument', 'namespaceURI', 'removeChild', 'append'])(
    'keeps a form with a field named %s',
    (name) => {
      useCleaner();
      const html = `<form action="/a"><p id="b">Text</p><input name="${name}" id="${name}"></form>`;
      expect(cleaned(html)).toBe(html);
      expect(cleaned(html, { ...PORTLET, fieldsOnly: true })).toBe(
        `<p id="b">Text</p><input name="${name}" id="${name}">`,
      );
    },
  );

  it('keeps the first line break of a text, and drawings go whole', () => {
    useCleaner();
    const html = '<pre>\n\nA</pre><textarea>\n\nB</textarea>';
    expect(cleanHtml(html, PORTLET).textContent).toBe('\nA\nB');
    expect(cleaned('A<svg><html is="x">B</html><text>C</text></svg>D')).toBe('AD');
  });

  it('drops a template with what is in it, and reads on after it', () => {
    useCleaner();
    expect(cleaned('A<template><b>B</b></template>C</template>D<template>E')).toBe('ACD');
    expect(cleaned('<tr><td>1</td></tr>')).toBe('<tr><td>1</td></tr>');
    expect(cleaned('<br>'.repeat(49_000))).toHaveLength(196_000);
  });

  it.each([
    ['of its own origin', `${location.origin}/a`, true],
    ['with a relative address', 'answer?a=b', true],
    ['with an address from the root', '/a', true],
    ['of a listed origin', 'https://forms.example.edu/a', true],
    ['of another port', 'https://forms.example.edu:8443/a', false],
    ['of another protocol', 'http://forms.example.edu/a', false],
    ['of another origin', 'https://other.example/a', false],
    ['of a name that only starts the same', 'https://forms.example.edu.other.example/a', false],
    ['of another origin without a protocol', '//other.example/a', false],
    ['of another origin with a backslash', '/\\\\other.example/a', false],
    ['of another origin with a line break', '/\n/other.example/a', false],
    ['with a user in the address', `${location.protocol}//a@${location.host}/a`, false],
    ['of a listed origin with a user', 'https://a@forms.example.edu/a', false],
    ['with an address that is no site', 'mailto:help@example.edu', false],
    ['with an address that is wrong', 'https://', false],
  ])('keeps a form %s, or only its fields', (_name, action, isKept) => {
    useCleaner();
    const logged = vi.spyOn(console, 'error').mockReturnValue();
    const fields = '<p>Name</p><input name="action"><button>Go</button>';
    const options = { ...PORTLET, formOrigins: 'https://forms.example.edu' };
    const result = cleaned(`A<form action="${action}" method="post">${fields}</form>B`, options);
    expect(result).toBe(
      isKept ? `A<form action="${action}" method="post">${fields}</form>B` : `A${fields}B`,
    );
    expect(logged).toHaveBeenCalledTimes(isKept ? 0 : 1);
    logged.mockRestore();
  });

  it.each(['firstChild', 'before', 'remove', 'getAttribute', 'removeAttribute'])(
    'leaves out a form also with a field named %s',
    (name) => {
      useCleaner();
      const logged = vi.spyOn(console, 'error').mockReturnValue();
      const field = `<input name="${name}">`;
      expect(cleaned(`<form action="https://other.example/a">${field}</form>`)).toBe(field);
      expect(cleaned(`<form action=" ">${field}</form>`)).toBe(`<form>${field}</form>`);
      logged.mockRestore();
    },
  );

  it('treats a form the same whatever the names of its fields', () => {
    useCleaner();
    const logged = vi.spyOn(console, 'error').mockReturnValue();
    const names = new Set<string>();
    for (
      let prototype: object | null = HTMLFormElement.prototype;
      prototype;
      prototype = Reflect.getPrototypeOf(prototype)
    ) {
      for (const name of Object.getOwnPropertyNames(prototype)) {
        names.add(name);
      }
    }
    expect(names.size).toBeGreaterThan(200);
    for (const name of names) {
      const fields = `<input name="${name}"><input name="${name}" id="${name}">`;
      const form = (action: string) =>
        `<form action="${action}" target="x" style="color: red; position: fixed;" is="x">${fields}</form>`;
      expect(cleaned(`A${form('/a')}B`)).toBe(
        `A<form action="/a" target="_blank" style="color: red;">${fields}</form>B`,
      );
      for (const action of ['https://other.example/a', 'javascript:void 0']) {
        expect(cleaned(`A${form(action)}B`)).toBe(`A${fields}B`);
      }
      expect(cleaned(`A${form('/a')}B`, { ...PORTLET, fieldsOnly: true })).toBe(`A${fields}B`);
      expect(cleaned(`A${form('/a')}<img name="body" src="/a.png">B`)).toContain(
        '<img name="body"',
      );
    }
    logged.mockRestore();
  });

  it('is fast with many forms, and says once for each site why they go', () => {
    useCleaner();
    const logged = vi.spyOn(console, 'error').mockReturnValue();
    const address = vi.spyOn(URL, 'createObjectURL');
    const forms = Array.from(
      { length: 2000 },
      (_, index) =>
        `<form action="https://${index % 2}.example/${index}">A</form><form action="/${index}">B</form>`,
    );
    expect(cleanHtml(forms.join(''), PORTLET, () => {}).querySelectorAll('form')).toHaveLength(
      2000,
    );
    expect(logged).toHaveBeenCalledTimes(2);
    // It asks once for each site
    expect(address).toHaveBeenCalledTimes(3);
    logged.mockRestore();
    address.mockRestore();
  });

  it('takes the address of a button away, so that the form has the only one', () => {
    useCleaner();
    const button = (address: string) =>
      `<form action="/a"><button formaction="${address}">Go</button><input type="submit" formaction="${address}"></form>`;
    for (const address of ['/b', 'https://other.example/b', 'https://forms.example.edu/b']) {
      expect(
        cleaned(button(address), { ...PORTLET, formOrigins: 'https://forms.example.edu' }),
      ).toBe('<form action="/a"><button>Go</button><input type="submit"></form>');
    }
  });

  it('leaves out a form in a form', () => {
    useCleaner();
    const html =
      '<form action="/a"><input name="a"><div><form action="/b"><input name="b"></form></div>';
    expect(cleaned(html)).toBe(
      '<form action="/a"><input name="a"><div><input name="b"></div></form>',
    );
  });

  it('lifts what is very deep, with all of its text', () => {
    useCleaner();
    const nodes = cleanHtml(`${'<div>'.repeat(400)}Text`, PORTLET);
    expect(nodes.textContent).toBe('Text');
    expect(nodes.querySelectorAll('div')).toHaveLength(100);
  });

  it.each([
    ['special elements', () => `${'<b is="x">'.repeat(450)}${'<hr>'.repeat(20_000)}`],
    [
      'styles',
      () => `<b style="${Array.from({ length: 9000 }, (_, index) => `--${index}:`).join(';')}">`,
    ],
    ['long styles', () => `<b style="${'--a:1;'.repeat(30_000)}">`],
    ['flat special elements', () => '<b is="x"></b>'.repeat(10_000)],
    ['unknown elements', () => `${'<q-a>'.repeat(450)}${'<hr>'.repeat(20_000)}`],
    [
      'attributes',
      () => `<x-a ${Array.from({ length: 20_000 }, (_, index) => `a${index}`).join(' ')}></x-a>`,
    ],
  ])('is fast with many %s', (_name, make) => {
    useCleaner();
    const start = performance.now();
    cleaned(make(), { ...PORTLET, keepsElement: (name) => name === 'x-a' });
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('is fast with many elements and names', () => {
    useCleaner();
    const html = Array.from({ length: 5000 }, (_, index) => `<x-a a${index}></x-a>`).join('');
    const start = performance.now();
    cleaned(html, { ...PORTLET, keepsElement: () => true });
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('gives nodes that are not part of the page yet, so no image loads', () => {
    useCleaner();
    expect(cleanHtml('<img src="/a.png">', PORTLET).ownerDocument).not.toBe(document);
  });

  it('ends soon when each tag makes the browser repeat hundreds of others', () => {
    useCleaner();
    const formats = Array.from({ length: 480 }, (_, index) => `<b ${index.toString(36)}>`).join('');
    const start = performance.now();
    const checkTime = () => {
      if (performance.now() - start > 500) {
        throw new Error('too long');
      }
    };
    const html = `<p>${formats}${'<p>x'.repeat(1000)}`;
    // A browser that is fast here makes so many elements that there are too many
    expect(() => cleanHtml(html, PORTLET, checkTime)).toThrow(/too long|more than 50000/);
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it.each([
    ['<p>', '<marquee>', '<p>x'],
    ['<dt>', '<table>', '<dd>x'],
  ])('ends soon when text makes more of the nodes: %s %s %s', (outer, inner, part) => {
    useCleaner();
    const names = ['b', 'i', 'u', 's', 'tt', 'big', 'small', 'em', 'strong', 'code', 'font'];
    const formats = Array.from(
      { length: 90 },
      (_, index) => `<${names[index % 11]} class=${index}>`,
    );
    const start = performance.now();
    for (const [times, limit] of [
      [400, 500],
      [24_000, 3000],
    ] as const) {
      const work = startWork();
      const from = performance.now();
      try {
        const nodes = cleanHtml(
          `${outer}${formats.join('')}${inner}${part.repeat(times)}`,
          PORTLET,
          work,
        );
        expect(nodes.querySelectorAll('*').length).toBeLessThan(2 * times + 300);
      } catch (error) {
        expect(String(error)).toMatch(/too long|many more/);
      }
      expect(performance.now() - from).toBeLessThan(limit);
    }
    expect(performance.now() - start).toBeLessThan(3500);
  });

  it('asks for each style whether there is time', () => {
    useCleaner();
    const count = (html: string) => {
      const checkTime = vi.fn();
      cleanHtml(html, PORTLET, checkTime);
      return checkTime.mock.calls.length;
    };
    const more =
      count('<b style="color:red"></b>'.repeat(50)) - count('<b title="color:red"></b>'.repeat(50));
    expect(more).toBeGreaterThanOrEqual(50);
  });

  it('drops a style that is very long or goes very deep', () => {
    useCleaner();
    const long = `color: red;${' '.repeat(10_000)}`;
    const deep = `color: red; --a: ${'('.repeat(60)}`;
    expect(cleaned(`<b style="${long}">A</b><b style="${deep}">B</b>`)).toBe('<b>A</b><b>B</b>');
  });

  it('drops a style with thousands of brackets in each other', () => {
    useCleaner();
    const deep = `${'calc('.repeat(5000)}1px${')'.repeat(5000)}`;
    expect(
      cleaned(
        `<b style="width:${deep.slice(0, 9000)}">A</b><b style="--a:${'('.repeat(9000)}">B</b>`,
      ),
    ).toBe('<b>A</b><b>B</b>');
  });

  it('refuses markup with very many parts', () => {
    useCleaner();
    expect(() => cleaned('<br>'.repeat(50_001))).toThrow('more than 50000 parts');
  });

  it('asks during all of the cleaning whether there is time', () => {
    useCleaner();
    const parsed = document.createDocumentFragment();
    for (let index = 0; index < 1000; index++) {
      parsed.append(document.createElement('br'));
    }
    const checkTime = vi.fn();
    cleanHtml(parsed, PORTLET, checkTime);
    expect(checkTime.mock.calls.length).toBeGreaterThan(10);
  });

  // The two steps have to hold each by itself, so here is each without the other
  const RULES = {
    attributes: ['class', 'style', 'href', 'name'],
    data: true,
    keepsStyle: () => true,
  };
  const UNWANTED =
    '<b class="a" onclick="void 0" srcset="b">A</b><script>void 0</script><iframe></iframe>' +
    '<style>b { }</style><x-other onclick="void 0">B</x-other><object></object><!-- c --><svg><a></a></svg>';
  const make = (html: string, tag: 'div' | 'template') => {
    const element = document.implementation.createHTMLDocument().createElement(tag);
    element.innerHTML = html;
    return element;
  };
  const textOf = (nodes: DocumentFragment) => {
    const container = document.createElement('div');
    container.append(nodes);
    return container.innerHTML;
  };

  it('removes what is unwanted in the last step alone', () => {
    useCleaner();
    const container = make(UNWANTED, 'div');
    const result = textOf(sanitize({ container, kept: new Map() }, ['div', 'b'], RULES, () => {}));
    expect(result).toMatch(/^<b class="a">A<\/b>(?:B)?$/);
    const kept = new Map([['x-other', new Set(['title'])]]);
    const custom = make('<x-other title="a" onclick="void 0"><script></script></x-other>', 'div');
    expect(textOf(sanitize({ container: custom, kept }, ['div'], RULES, () => {}))).toBe(
      '<x-other title="a"></x-other>',
    );
  });

  it('copies nothing that is unwanted in the first step alone', () => {
    const parsed = (make(UNWANTED, 'template') as HTMLTemplateElement).content;
    const { container } = copyWanted(parsed, ['b'], RULES, () => false, vi.fn());
    expect(container.innerHTML).toBe('<b class="a">A</b>B');
  });
});
