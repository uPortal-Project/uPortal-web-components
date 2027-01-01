import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { PROTOTYPES, TEMPLATE_CONTEXT, TEMPLATES } from '../../../e2e/support/templates';
import { startWork } from '../../lib/patience';
import { axeViolations } from '../../test-support/axe';
import { FetchStub, json, text } from '../../test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../test-support/fixture';
import './index';
import type { PortletRenderer } from './portlet-renderer';
import { LIMITS, renderTemplate } from './template';
import type { WidgetRenderer } from './widget-renderer';

const PORTLET = '/news.html';
let server: FetchStub;
let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockReturnValue();
  server = new FetchStub()
    .on('GET', '/uPortal/api/v5-1/userinfo', text('token'))
    .on('GET', PORTLET, text('<h2 onclick="void 0">News</h2><script>void 0</script>'));
});
afterEach(() => {
  cleanupFixtures();
  logged.mockRestore();
});

const content = (element: Element) =>
  element.shadowRoot!.querySelector('.foreign-content')?.innerHTML;
const alertOf = (element: Element) =>
  element.shadowRoot!.querySelector('[role=alert]')?.textContent.trim();

describe('renderTemplate', () => {
  const context = { $root: { tabContext: 'home' }, content: {}, config: TEMPLATE_CONTEXT.config };

  it.each([...TEMPLATES, ...PROTOTYPES])('fills %s', (template, expected) => {
    const container = document.createElement('div');
    container.innerHTML = renderTemplate(template, context);
    expect(container.innerHTML).toBe(expected);
  });

  it('gives nothing of a prototype to a function or a property that data names', () => {
    const config: unknown = JSON.parse('{"__proto__": {"a": 1}, "name": "constructor"}');
    const page = { config, run: () => 'ran' };
    const template = '[{{config.__proto__.a}}{{lookup config config.name}}{{lookup run "name"}}]';
    expect(renderTemplate(template, page)).toBe('[]');
  });

  it('logs what a template asks it to', () => {
    const info = vi.spyOn(console, 'info').mockReturnValue();
    expect(renderTemplate('{{log config.key 1 true null undefined}}', context)).toBe('');
    expect(info).toHaveBeenCalledWith('x', 1, true, null, undefined);
    info.mockRestore();
  });

  it.each([
    ['{{#if a}}', 'not one of Handlebars'],
    ['{{> partial}}', 'PartialStatement'],
    ['{{shout config.key}}', '"shout", which is no helper'],
    ['{{#shout config.key}}{{/shout}}', '"shout", which is no helper'],
    ['{{#each}}{{/each}}', '#each takes one value'],
    ['x'.repeat(LIMITS.template + 1), 'characters'],
    [`${'{{#if config.yes}}'.repeat(51)}x${'{{/if}}'.repeat(51)}`, 'levels deep'],
    [`{{#if a}}${'{{else if a}}'.repeat(50)}{{/if}}`, 'levels deep'],
    [`{{lookup ${'(lookup a '.repeat(51)}`, 'levels deep'],
    [`{{!-- a --~}}${'{{#if a}}'.repeat(51)}`, 'levels deep'],
    [`{{lookup "}}" ${'(lookup a '.repeat(51)}`, 'levels deep'],
    [`{{#if a}}\\{{/if}}`.repeat(51), 'levels deep'],
  ])('refuses %s', (template, reason) => {
    expect(() => renderTemplate(template, context)).toThrow(reason);
  });

  it('goes as deep as it may, and comments do not count', () => {
    const deep = `${'{{#if config.yes}}'.repeat(50)}x${'{{/if}}'.repeat(50)}`;
    expect(renderTemplate(deep, context)).toBe('x');
    expect(renderTemplate(`${'{{!-- {{#if a}} (((( --}}'.repeat(60)}{{! ( }}x`, context)).toBe('x');
    expect(renderTemplate('{{#if config.yes}}x{{/if}}'.repeat(60), context)).toBe('x'.repeat(60));
    // Nor does text that only looks like a tag
    const shown = '\\{{#if a}} '.repeat(60);
    expect(renderTemplate(shown, context)).toBe('{{#if a}} '.repeat(60));
    const info = vi.spyOn(console, 'info').mockReturnValue();
    renderTemplate(`{{log "${'('.repeat(60)}"}}`, context);
    expect(info).toHaveBeenCalledWith('('.repeat(60));
    info.mockRestore();
  });

  it('is fast with what the parser takes long for', () => {
    const start = performance.now();
    for (const part of ['{{#a}}', '{{else if a}}', '{{a (a ', '(', '{{!--', '{{']) {
      const template = part.repeat(Math.floor(99_000 / part.length));
      try {
        renderTemplate(template, context);
      } catch (error) {
        expect(error).toHaveProperty('name', 'TemplateError');
      }
    }
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('gives nothing for a function, and the place in an array with holes', () => {
    const list: unknown[] = [];
    list[2] = 'c';
    const page = { now: () => 'called', list };
    expect(renderTemplate('[{{now}}]{{#each list}}{{@index}}{{@first}}{{/each}}', page)).toBe(
      '[]2false',
    );
  });

  it('cleans each value that is markup by itself', () => {
    const clean = vi.fn((markup: string) => `[${markup.length}]`);
    const fill = (template: string, a: unknown) => renderTemplate(template, { a }, clean);
    expect(fill('<p>{{{a}}}</p>{{&a}}{{a}}', '<b>')).toBe('<p>[3]</p>[3]&lt;b&gt;');
    expect(fill('{{#lookup this "a"}}{{/lookup}}', '<b>')).toBe('[3]');
    // Text needs no cleaning, and the value of an attribute only stays in it
    expect(fill('{{{a}}}<a href="{{{a}}}">', '/b?c&d')).toBe('/b?c&d<a href="/b?c&d">');
    expect(fill(`<a title="{{{a}}}">{{{a}}}`, `"'><b`)).toBe(
      '<a title="&#34;&#39;&#62;&#60;b">[5]',
    );
    expect(fill('<style>{{{a}}}</style>{{{a}}}', 'a > b {}</')).toBe(
      '<style>a > b {}/</style>[10]',
    );
    // The same value costs once
    expect(clean).toHaveBeenCalledTimes(4);
    const list = Array.from({ length: 2500 }, (_, index) => `<b>${index}`);
    expect(() => fill('{{#each a}}{{{this}}}{{/each}}', list)).toThrow('parts to fill');
    expect(() => fill('{{log a}}'.repeat(150), 'b')).toThrow('parts to fill');
    expect(fill('<a '.repeat(30_000), '')).toHaveLength(90_000);
  });

  it('refuses to repeat or to grow without an end', () => {
    const list = Array.from({ length: 150 }, () => 'x'.repeat(100));
    const twice = '{{#each list}}{{#each ../list}}{{/each}}{{/each}}';
    expect(() => renderTemplate(twice, { list })).toThrow('repeats more than');
    const silent = `{{#each list}}${'{{none}}'.repeat(2000)}{{/each}}`;
    expect(() => renderTemplate(silent, { list })).toThrow('parts to fill');
    const long = `{{#each list}}${'{{../list}}'.repeat(5)}{{/each}}`;
    expect(() => renderTemplate(long, { list })).toThrow('makes more than');
  });

  it('asks during a long template whether there is time', () => {
    const checkTime = vi.fn();
    renderTemplate('{{a}}'.repeat(1000), {}, undefined, checkTime);
    expect(checkTime.mock.calls.length).toBeGreaterThan(10);
  });

  it('counts every part of what it looks up and shows', () => {
    const list = Array.from({ length: 100 }, () => 1);
    for (const inner of [
      `{{${'a.'.repeat(5000)}a}}`,
      `{{#if a ${'b=1 '.repeat(5000)}}}{{/if}}`,
      `{{#each ../list as |${'b '.repeat(5000)}|}}{{/each}}`,
    ]) {
      const template = `{{#each list}}${inner}{{/each}}`;
      expect(() => renderTemplate(template, { list })).toThrow('parts to fill');
    }
    const empty = Array.from({ length: 50_000 }, () => []);
    expect(() => renderTemplate('{{a}}'.repeat(5), { a: empty })).toThrow('parts to fill');
    expect(renderTemplate('{{lookup a a}}'.repeat(1000), { a: empty })).toBe('');
    let deep: unknown[] = [];
    for (let level = 0; level < 60; level++) {
      deep = [deep];
    }
    expect(() => renderTemplate('{{deep}}', { deep })).toThrow('levels deep');
  });
});

describe('content-portlet-renderer', () => {
  const mount = (attributes = '') =>
    fixture<PortletRenderer>(
      `<content-portlet-renderer portlet-html-url="${PORTLET}" ${attributes}></content-portlet-renderer>`,
    );

  it('cleans the markup, unless the page wants it raw', async () => {
    const element = await mount();
    await vi.waitFor(() => {
      expect(content(element)).toBe('<h2>News</h2>');
    });
    element.rawMarkup = true;
    await element.updateComplete;
    expect(content(element)).toContain('onclick');
    element.rawMarkup = false;
    await element.updateComplete;
    expect(content(element)).toBe('<h2>News</h2>');
  });

  it('keeps what the user typed when something else changes', async () => {
    server.on('GET', PORTLET, text('<form action="/a"><input name="a"></form>'));
    const element = await mount();
    await vi.waitFor(() => {
      expect(element.shadowRoot!.querySelector('input')).not.toBeNull();
    });
    expect(element.shadowRoot!.querySelector('form')?.getAttribute('action')).toBe('/a');
    const field = element.shadowRoot!.querySelector('input');
    element.requestUpdate();
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector('input')).toBe(field);
  });

  it('takes content from another origin only when the page allows it', async () => {
    const url = 'https://content.example.edu/a.html';
    server.on('GET', url, text('<form><p>Other</p></form>'));
    const element = await mount();
    element.portletHtmlUrl = url;
    await vi.waitFor(() => {
      expect(alertOf(element)).toContain('could not be loaded');
    });
    expect(server.requestsTo(url)).toHaveLength(0);
    expect(await axeViolations(element)).toEqual([]);
    element.contentOrigins = 'https://content.example.edu';
    await vi.waitFor(() => {
      expect(content(element)).toBe('<p>Other</p>');
    });
    expect(server.requestsTo(url)[0]!.headers).toEqual({});
  });

  it('refuses what an address redirects to on another origin', async () => {
    server.on('GET', PORTLET, () => {
      const response = text('<p>Other</p>');
      Object.defineProperty(response, 'url', { value: 'https://other.example.org/a.html' });
      return response;
    });
    const element = await mount();
    await vi.waitFor(() => {
      expect(alertOf(element)).toContain('could not be loaded');
    });
  });

  it('can try again, and is empty without an address', async () => {
    server.on('GET', PORTLET, text('', 500));
    const element = await mount();
    await vi.waitFor(() => {
      expect(alertOf(element)).toBeDefined();
    });
    server.on('GET', PORTLET, text('<p>Back</p>'));
    element.shadowRoot!.querySelector<HTMLElement>('.retry')!.click();
    await vi.waitFor(() => {
      expect(content(element)).toBe('<p>Back</p>');
    });
    element.removeAttribute('portlet-html-url');
    await element.updateComplete;
    expect(content(element)).toBe('');
    const empty = await fixture('<content-portlet-renderer></content-portlet-renderer>');
    expect(content(empty)).toBe('');
  });
});

describe('the styles and custom elements of a portlet', () => {
  const mount = async (html: string, attributes = '') => {
    server.on('GET', PORTLET, text(html));
    const element = await fixture<PortletRenderer>(
      `<content-portlet-renderer portlet-html-url="${PORTLET}" ${attributes}></content-portlet-renderer>`,
    );
    await vi.waitFor(() => {
      expect(content(element)).not.toBe('');
    });
    return element;
  };
  const styleOf = (element: Element, selector: string) =>
    getComputedStyle(element.shadowRoot!.querySelector(selector)!);

  it('keeps style sheets, in the page and by address, for the portlet alone', async () => {
    server.on('GET', '/css/news.css', text('.b { color: rgb(4, 5, 6) } .a { width: 9px }'));
    const element = await mount(
      `<link rel="stylesheet" href="/css/news.css"><style>.a, div { color: rgb(1, 2, 3); display: block }
        [role] { display: none !important }</style><b class="a">A</b><i class="b">B</i>`,
    );
    await vi.waitFor(() => {
      expect(styleOf(element, '.a').color).toBe('rgb(1, 2, 3)');
      expect(styleOf(element, '.a').width).toBe('9px');
      expect(styleOf(element, '.b').color).toBe('rgb(4, 5, 6)');
    });
    expect(styleOf(element, '.status').display).not.toBe('none');
    // Another portlet has other styles
    server.on('GET', '/other.html', text('<b class="a">Other</b>'));
    element.portletHtmlUrl = '/other.html';
    await vi.waitFor(() => {
      expect(content(element)).toContain('Other');
    });
    expect(styleOf(element, '.a').color).not.toBe('rgb(1, 2, 3)');
  });

  it('shows the portlet without a style sheet that it cannot have', async () => {
    server.on('GET', '/gone.css', () => Promise.reject(new TypeError('offline')));
    const element = await mount(
      `<link rel="stylesheet" href="https://other.example.org/a.css"><link rel="stylesheet" href="/gone.css">
        <link rel="stylesheet" href="/missing.css"><style>b { color: rgb(1, 2, 3) }</style><b>A</b>`,
    );
    await vi.waitFor(() => {
      expect(styleOf(element, 'b').color).toBe('rgb(1, 2, 3)');
    });
    expect(server.requestsTo('https://other.example.org/a.css')).toHaveLength(0);
  });

  it('keeps what a portlet places inside its box', async () => {
    const element = await mount('<style>b { position: absolute; top: -900px }</style><b>A</b>');
    const box = getComputedStyle(element.shadowRoot!.querySelector('.foreign-content')!);
    // `content` is the name of the three together
    expect(box.contain.replace('content', 'layout paint style').split(' ').toSorted()).toEqual([
      'layout',
      'paint',
      'style',
    ]);
  });

  it('applies a style sheet for its media, as soon as it is there', async () => {
    server.on('GET', '/slow.css', () => new Promise(() => {}));
    server.on('GET', '/screen.css', text('i { color: rgb(4, 5, 6) }'));
    const element = await mount(
      `<link rel="stylesheet" href="/slow.css"><link rel="stylesheet" href="/screen.css">
        <link rel="alternate stylesheet" href="/screen.css"><style media="print">b { color: rgb(1, 2, 3) }</style>
        <b>A</b><i>B</i>`,
    );
    await vi.waitFor(() => {
      expect(styleOf(element, 'i').color).toBe('rgb(4, 5, 6)');
    });
    expect(styleOf(element, 'b').color).not.toBe('rgb(1, 2, 3)');
    expect(server.requestsTo('/screen.css')).toHaveLength(1);
  });

  it('shows the portlet when a style sheet goes too deep for a browser', async () => {
    const element = await mount(
      `<style>${'@media all{'.repeat(20_000)}</style><style>b { color: rgb(1, 2, 3) }</style><b>A</b>`,
    );
    await vi.waitFor(() => {
      expect(styleOf(element, 'b').color).toBe('rgb(1, 2, 3)');
    });
    expect(logged.mock.calls.map(String).join()).toContain('too many brackets');
  });

  it('says so when the markup takes too long to read', async () => {
    const element = await mount('<x>'.repeat(60_000));
    await vi.waitFor(() => {
      expect(alertOf(element)).toBe('This content could not be loaded.');
    });
    // A fast browser comes to the limit of elements first
    expect(logged.mock.calls.map(String).join()).toMatch(/takes too long to read|more than 50000/);
  });

  it('shows real markup after another portlet took all of the time', async () => {
    const formats = Array.from({ length: 480 }, (_, index) => `<b a${index}>`).join('');
    const start = performance.now();
    await mount(`<p>${formats}${'<p>x'.repeat(5000)}`);
    await vi.waitFor(() => {
      expect(logged.mock.calls.map(String).join()).toMatch(/takes too long|more than 50000/);
    });
    expect(performance.now() - start).toBeLessThan(5000);
    const element = await mount('<p>Text</p>'.repeat(20));
    await vi.waitFor(() => {
      expect(content(element)).toContain('Text');
    });
  });

  /** Others take all of the time, and from then on each look at the clock is 30 ms later. */
  const useAllTime = () => {
    let ahead = 0;
    const real = performance.now.bind(performance);
    const now = vi.spyOn(performance, 'now').mockImplementation(() => real() + ahead);
    const checkTime = startWork();
    ahead = 5000;
    expect(checkTime).toThrow('too long');
    now.mockImplementation(() => real() + (ahead += 30));
    return now;
  };
  const answerLater = () => {
    let resolve: (response: Response) => void = () => {};
    const promise = new Promise<Response>((done) => {
      resolve = done;
    });
    return {
      promise,
      resolve: (response: Response) => {
        resolve(response);
      },
    };
  };
  const failures = () =>
    logged.mock.calls.filter((call: unknown[]) => String(call).includes('too long'));

  it.each([
    // It is empty first, and that fails too
    ['a portlet', 2, () => mount('<p>Text</p>'.repeat(20))],
    [
      'a widget',
      1,
      () =>
        fixture<WidgetRenderer>(
          `<content-widget-renderer template="${'{{a}}'.repeat(100)}<p>Text</p>"></content-widget-renderer>`,
        ),
    ],
  ])('shows %s later when others used the time', async (_name, times, show) => {
    const now = useAllTime();
    const element = await show();
    await vi.waitFor(() => {
      expect(alertOf(element)).toContain('could not be loaded');
      expect(failures()).toHaveLength(times);
    });
    now.mockRestore();
    await vi.waitFor(
      () => {
        expect(content(element)).toContain('<p>Text</p>');
      },
      { timeout: 5000 },
    );
  });

  it('applies a style sheet later when others used the time', async () => {
    const styles = answerLater();
    server.on('GET', '/late.css', () => styles.promise);
    const element = await mount('<link rel="stylesheet" href="/late.css"><b>A</b>');
    const now = useAllTime();
    styles.resolve(new Response('b { color: rgb(1, 2, 3) }'));
    await vi.waitFor(() => {
      expect(failures()).toHaveLength(1);
    });
    now.mockRestore();
    await vi.waitFor(
      () => {
        expect(styleOf(element, 'b').color).toBe('rgb(1, 2, 3)');
      },
      { timeout: 5000 },
    );
  });

  it('does not go back to a portlet that is gone', async () => {
    const styles = answerLater();
    server.on('GET', '/late.css', () => styles.promise).on('GET', '/b.html', text('<b>New</b>'));
    const now = useAllTime();
    const element = await mount('<link rel="stylesheet" href="/late.css"><b>Old</b>'.repeat(5));
    await vi.waitFor(() => {
      expect(failures()).toHaveLength(2);
    });
    now.mockRestore();
    element.portletHtmlUrl = '/b.html';
    await vi.waitFor(() => {
      expect(content(element)).toBe('<b>New</b>');
    });
    styles.resolve(new Response('b { color: rgb(1, 2, 3) }'));
    await new Promise((resolve) => setTimeout(resolve, 2500));
    expect(content(element)).toBe('<b>New</b>');
    expect(styleOf(element, 'b').color).not.toBe('rgb(1, 2, 3)');
  });

  it('does not apply a style sheet that comes after its portlet is gone', async () => {
    const styles = answerLater();
    server.on('GET', '/late.css', () => styles.promise).on('GET', '/b.html', text('<b>New</b>'));
    const element = await mount('<link rel="stylesheet" href="/late.css"><b>Old</b>');
    element.portletHtmlUrl = '/b.html';
    await vi.waitFor(() => {
      expect(content(element)).toBe('<b>New</b>');
    });
    styles.resolve(new Response('b { color: rgb(1, 2, 3) }'));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(styleOf(element, 'b').color).not.toBe('rgb(1, 2, 3)');
  });

  it('leaves out a form that posts elsewhere, unless the page lists the site', async () => {
    const form = '<form action="https://forms.example.edu/a"><input name="b"></form>';
    const element = await mount(form);
    expect(content(element)).toBe('<input name="b">');
    element.setAttribute('form-origins', 'https://forms.example.edu');
    await element.updateComplete;
    expect(content(element)).toBe(form);
  });

  it('takes 50 style sheets, and each address once', async () => {
    server.on('GET', '/a.css', text('i { width: 1px }'));
    const many = Array.from({ length: 60 }, (_, index) => `<style>b { --a: ${index} }</style>`);
    const element = await mount(
      `${'<link rel="stylesheet" href="/a.css">'.repeat(5)}${many.join('')}<b>A</b>`,
    );
    await vi.waitFor(() => {
      expect(styleOf(element, 'b').getPropertyValue('--a')).toBe('48');
    });
    expect(server.requestsTo('/a.css')).toHaveLength(1);
  });

  it('leaves the style sheets of others in its root alone', async () => {
    const element = await mount('<style>b { color: red }</style><b>A</b>');
    const root = element.shadowRoot!;
    const other = new CSSStyleSheet();
    root.adoptedStyleSheets.push(other);
    const count = root.adoptedStyleSheets.length;
    server.on('GET', '/plain.html', text('<b>Plain</b>'));
    element.portletHtmlUrl = '/plain.html';
    await vi.waitFor(() => {
      expect(content(element)).toContain('Plain');
    });
    expect(root.adoptedStyleSheets).toContain(other);
    expect(root.adoptedStyleSheets).toHaveLength(count - 1);
  });

  it('keeps custom elements that the page names, but none that shows other content', async () => {
    customElements.define('x-other', class extends HTMLElement {});
    const html = `<content-widget-renderer template="Hello"></content-widget-renderer>
      <x-listed data-a="b" href="javascript:void 0"><b>In</b></x-listed><x-other><i>Text</i></x-other>`;
    const element = await mount(html, 'custom-elements="x-listed content-widget-renderer"');
    expect(element.shadowRoot!.querySelector('content-widget-renderer')).toBeNull();
    const listed = element.shadowRoot!.querySelector('x-listed')!;
    expect(listed.outerHTML).toBe('<x-listed data-a="b"><b>In</b></x-listed>');
    expect(element.shadowRoot!.querySelector('x-other')).toBeNull();
    expect(element.shadowRoot!.querySelector('i')).not.toBeNull();
  });
});

describe('content-widget-renderer', () => {
  const mount = (attributes: string) =>
    fixture<WidgetRenderer>(`<content-widget-renderer ${attributes}></content-widget-renderer>`);

  it('takes its settings as JSON, and cleans what the template makes', async () => {
    const element = await mount(
      `template="{{{config.markup}}}<a href='{{config.link}}'>x</a>"
      config='{"markup": "<b onclick=\\"void 0\\">Bold</b>", "link": "javascript:void 0"}'`,
    );
    expect(content(element)).toBe('<b>Bold</b><a>x</a>');
    element.rawMarkup = true;
    await element.updateComplete;
    expect(content(element)).toContain('onclick');
  });

  it('keeps what a value leaves open to itself', async () => {
    const element = await mount(
      `template="{{{config.note}}} {{config.grade}} <i title='a'>b</i>"
      config='{"note": "<b>Note <img src=\\"/a.png?", "grade": "Good"}'`,
    );
    expect(content(element)).toBe('<b>Note </b> Good <i title="a">b</i>');
  });

  it('takes the rows of a table from a value, but no part of its form', async () => {
    const element = await mount('template="x"');
    element.template =
      '<table><tbody>{{{config.rows}}}</tbody></table>{{{config.more}}}<form id="a"></form>';
    element.config = {
      rows: '<tr><td>1</td></tr>',
      more: '<form id="a" action="/b"><input name="removeAttribute"></form><input form="a" name="c">',
    };
    await element.updateComplete;
    expect(content(element)).toBe(
      '<table><tbody><tr><td>1</td></tr></tbody></table>' +
        '<form action="/b"><input name="removeAttribute"></form><input name="c"><form id="a"></form>',
    );
    element.template = '<form action="/pay">{{{config.more}}}<input name="d"></form>';
    element.config = { more: '<form form="a"><input name="removeAttribute"></form>' };
    await element.updateComplete;
    expect(content(element)).toBe(
      '<form action="/pay"><input name="removeAttribute"><input name="d"></form>',
    );
  });

  it('lets a form post to its own site and to listed ones only', async () => {
    const form = (host: string) => `<form action="${host}/a"><input name="b"></form>`;
    const element = await mount(`template="x"`);
    element.config = {
      own: form(''),
      listed: form('https://forms.example.edu'),
      other: form('https://other.example'),
      host: 'https://other.example',
    };
    element.template = '{{{config.own}}}{{{config.listed}}}{{{config.other}}}';
    await element.updateComplete;
    expect(content(element)).toBe(`${form('')}<input name="b"><input name="b">`);
    element.formOrigins = 'https://forms.example.edu';
    await element.updateComplete;
    expect(content(element)).toBe(
      `${form('')}${form('https://forms.example.edu')}<input name="b">`,
    );
    // A form of the template with an address from the data
    element.template = '<form action="{{config.host}}/a">{{{config.own}}}</form>';
    await element.updateComplete;
    expect(content(element)).toBe('<input name="b">');
    element.rawMarkup = true;
    await element.updateComplete;
    expect(content(element)).toContain('action="https://other.example/a"');
  });

  it('has only links with an address that a link may have', async () => {
    const element = await mount('template="x"');
    element.config = {
      launchText: 'Go',
      links: [{ title: 'Bad', href: 'javascript:void 0' }, { href: '/map' }, 'no link'],
    };
    await element.updateComplete;
    const links = [...element.shadowRoot!.querySelectorAll('.links a')];
    expect(links.map((link) => [link.ariaLabel, link.getAttribute('href')])).toEqual([
      ['Launch Bad', null],
      [null, '/map'],
    ]);
  });

  it('says so when the template or its settings are wrong', async () => {
    const element = await mount('template="{{#if}}" config="{"');
    expect(alertOf(element)).toBe('This content could not be loaded.');
    expect(await axeViolations(element)).toEqual([]);
    expect(logged.mock.calls.map(String).join()).toContain('config is not JSON');
    element.template = 'Fine';
    element.config = '[]';
    await element.updateComplete;
    expect(content(element)).toBe('Fine');
  });

  it('reads its data by the same rules, and can try again', async () => {
    const url = 'https://content.example.edu/a.json';
    server.on('GET', url, json({ name: 'Other' }));
    const element = await mount(`template="Hello {{content.name}}" url="${url}"`);
    await vi.waitFor(() => {
      expect(alertOf(element)).toContain('could not be loaded');
    });
    expect(server.requestsTo(url)).toHaveLength(0);
    element.url = '/a.json';
    await vi.waitFor(() => {
      expect(server.requestsTo('/a.json')).toHaveLength(1);
    });
    server.on('GET', '/a.json', json({ name: 'Sam' }));
    await vi.waitFor(() => {
      expect(element.shadowRoot!.querySelector('.retry')).not.toBeNull();
    });
    element.shadowRoot!.querySelector<HTMLElement>('.retry')!.click();
    await vi.waitFor(() => {
      expect(content(element)).toBe('Hello Sam');
    });
    element.url = '';
    await element.updateComplete;
    expect(content(element)).toBe('Hello ');
    element.type = 'home';
    element.template = '{{$root.tabContext}}<form></form>';
    await element.updateComplete;
    expect(content(element)).toBe('home<form></form>');
    element.type = 'work';
    element.templateOrigin = 'https://content.example.edu';
    await element.updateComplete;
    expect(content(element)).toBe('work');
  });

  it.each([
    ['https://content.example.edu', '/a.json', undefined],
    ['https://content.example.edu', 'https://api.example.edu/a.json', undefined],
    ['https://content.example.edu', 'https://content.example.edu/a.json', 'Hello Public'],
    ['https://api.example.edu', 'https://api.example.edu/a.json', 'Hello Public'],
    ['null', 'https://api.example.edu/a.json', undefined],
  ])(
    "gives a template of %s the user's data of its own site only: %s",
    async (origin, url, expected) => {
      server.on('GET', url, json({ name: 'Public' }));
      const element = await mount(
        'content-origins="https://content.example.edu https://api.example.edu" token-origins="https://api.example.edu"',
      );
      element.templateOrigin = origin;
      element.template = 'Hello {{content.name}}';
      element.url = url;
      await vi.waitFor(() => {
        expect(expected === undefined ? alertOf(element) : content(element)).toContain(
          expected ?? 'could not be loaded',
        );
      });
      expect(server.requestsTo(url)).toHaveLength(expected === undefined ? 0 : 1);
    },
  );
});
