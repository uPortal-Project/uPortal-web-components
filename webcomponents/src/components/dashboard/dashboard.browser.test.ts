import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { card, layoutOf } from '../../../e2e/support/layout';
import { axeViolations } from '../../test-support/axe';
import { FetchStub, json, text } from '../../test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../test-support/fixture';
import type { DashboardCarousel } from './dashboard-carousel';
import type { DashboardContentGrid } from './dashboard-content-grid';
import './index';

const LAYOUT = '/uPortal/api/v4-3/dlm/layout.json';
const news = card('news', 'News', { url: '/news.html' });
let server: FetchStub;
let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockReturnValue();
  server = new FetchStub()
    .on('GET', '/uPortal/api/v5-1/userinfo', text('token'))
    .on('GET', '/news.html', text('<p>All the news</p>'))
    .on('GET', LAYOUT, json(layoutOf({ One: [news], Two: [news], Three: [news] })));
});
afterEach(() => {
  cleanupFixtures();
  logged.mockRestore();
});

const inside = (element: Element, selector: string) => [
  ...element.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
const texts = (element: Element) =>
  inside(element, 'content-portlet-renderer, content-widget-renderer').map((renderer) =>
    renderer.shadowRoot?.querySelector('.foreign-content')?.textContent.trim(),
  );

describe('dashboard-content-grid', () => {
  const mount = (attributes = '') =>
    fixture<DashboardContentGrid>(
      `<dashboard-content-grid ${attributes}></dashboard-content-grid>`,
    );

  it('fills widgets, with either name for the address of their data', async () => {
    const widget = {
      widgetTemplate: '{{config.greeting}} {{content.name}} {{$root.tabContext}}',
      widgetConfig: { greeting: 'Hello' },
      widgetType: 'home',
    };
    server
      .on('GET', '/sam.json', json({ name: 'Sam' }))
      .on('GET', '/kim.json', json({ name: 'Kim' }))
      .on(
        'GET',
        LAYOUT,
        json(
          layoutOf({
            One: [
              card('a', 'A', { ...widget, widgetURL: '/sam.json' }),
              card('b', 'B', { ...widget, widgetUrl: '/kim.json' }),
              news,
            ],
          }),
        ),
      );
    const element = await mount();
    await vi.waitFor(() => {
      expect(texts(element)).toEqual(['Hello Sam home', 'Hello Kim home', 'All the news']);
    });
    expect(await axeViolations(element)).toEqual([]);
  });

  it('reads more about the portlets when the page wants it', async () => {
    const more = [{ fname: 'news', widgetTemplate: 'A widget for the news' }, 'nothing'];
    server.on('GET', '/uPortal/api/layoutDoc', json({ layout: more }));
    const element = await mount('use-layout-doc-data');
    await vi.waitFor(() => {
      expect(texts(element)[0]).toBe('A widget for the news');
    });
  });

  it.each([
    [LAYOUT, '/doc.json', ''],
    [LAYOUT, 'https://a.example/doc.json', 'https://a.example'],
    ['https://a.example/layout.json', 'https://a.example/doc.json', 'https://a.example'],
    ['https://a.example/layout.json', '/doc.json', ''],
    ['https://a.example/layout.json', 'https://b.example/doc.json', 'https://b.example'],
  ])('knows where a widget is from: %s with %s', async (layout, doc, origin) => {
    server
      .on('GET', layout, json(layoutOf({ One: [news] })))
      .on('GET', doc, json({ layout: [{ fname: 'news', widgetTemplate: 'News' }] }));
    const element = await mount(
      `layout-api-url="${layout}" layout-doc-url="${doc}" use-layout-doc-data content-origins="https://a.example https://b.example"`,
    );
    await vi.waitFor(() => {
      expect(inside(element, 'content-widget-renderer')[0]).toHaveProperty(
        'templateOrigin',
        origin,
      );
    });
  });

  it.each([
    [{ widgetTemplate: 'Doc {{config.a}}' }, 'Doc'],
    [{ widgetConfig: { a: 'doc' } }, 'Layout layout'],
  ])('takes a widget with its settings from one site: %j', async (more, expected) => {
    const widget = { widgetTemplate: 'Layout {{config.a}}', widgetConfig: { a: 'layout' } };
    const doc = 'https://a.example/doc.json';
    server
      .on('GET', LAYOUT, json(layoutOf({ One: [{ ...news, ...widget }] })))
      .on('GET', doc, json({ layout: [{ fname: 'news', ...more }] }));
    const element = await mount(
      `layout-doc-url="${doc}" use-layout-doc-data content-origins="https://a.example"`,
    );
    await vi.waitFor(() => {
      expect(texts(element)).toEqual([expected]);
    });
  });

  it('gives its rules to each portlet and widget', async () => {
    const widget = card('a', 'A', { widgetTemplate: 'Text' });
    server.on('GET', LAYOUT, json(layoutOf({ One: [widget, news] })));
    const element = await mount(
      'raw-markup custom-elements="x-a" token-origins="https://a.example" content-origins="https://b.example" form-origins="https://c.example"',
    );
    await vi.waitFor(() => {
      expect(inside(element, 'content-widget-renderer, content-portlet-renderer')).toHaveLength(2);
    });
    for (const renderer of inside(element, 'content-widget-renderer, content-portlet-renderer')) {
      expect(renderer).toMatchObject({
        rawMarkup: true,
        customElements: 'x-a',
        tokenOrigins: 'https://a.example',
        contentOrigins: 'https://b.example',
        formOrigins: 'https://c.example',
      });
    }
  });

  it('keeps the address of a portlet that another site says more about', async () => {
    const doc = 'https://a.example/doc.json';
    const more = { fname: 'news', url: '/other.html', title: 'More' };
    server.on('GET', doc, json({ layout: [more] }));
    const element = await mount(
      `layout-doc-url="${doc}" use-layout-doc-data content-origins="https://a.example"`,
    );
    await vi.waitFor(() => {
      expect(texts(element)[0]).toBe('All the news');
    });
    expect(server.requestsTo('/other.html')).toHaveLength(0);
  });

  it('shows the portlets also without the layout documents', async () => {
    const element = await mount('use-layout-doc-data');
    await vi.waitFor(() => {
      expect(texts(element)).toEqual(Array.from({ length: 3 }, () => 'All the news'));
    });
    expect(logged).toHaveBeenCalled();
  });

  it.each([[[]], [{}], [{ layout: { regions: [{ name: 'other' }, 5] } }]])(
    'is empty for %j',
    async (answer) => {
      server.on('GET', LAYOUT, json(answer));
      const element = await mount();
      await vi.waitFor(() => {
        expect(inside(element, 'slot')[0]?.textContent).toBe('no results found');
      });
    },
  );

  it('reads folders and portlets that say little', async () => {
    const down = { lifecycleState: 'MAINTENANCE' };
    const regions = [
      {
        name: 'dashboard',
        folders: [
          5,
          {},
          {
            content: [
              {},
              { ...down, fname: 'a' },
              { ...down, parameters: { customMaintenanceMessage: 'At noon' } },
            ],
          },
          { content: [{ widgetTemplate: 'Only a template' }, null] },
        ],
      },
    ];
    server.on('GET', LAYOUT, json({ layout: { regions } }));
    const element = await mount();
    await vi.waitFor(() => {
      expect(texts(element)).toEqual(['', 'Only a template']);
    });
    const maintenance = inside(element, '.maintenance');
    expect(maintenance.map(({ textContent }) => textContent.trim())).toEqual([
      'Out of Service',
      'Out of Service',
    ]);
    expect(maintenance[1]!.parentElement!.title).toBe('At noon');
    expect(maintenance[1]!.parentElement!.textContent).toContain('At noon');
    expect(await axeViolations(element)).toEqual([]);
  });

  it('takes its widgets by the rules of content', async () => {
    const url = 'https://layout.example.edu/a.json';
    const form = '<form action="/a"><input name="b"></form>Text';
    server.on('GET', url, json(layoutOf({ One: [card('a', 'A', { widgetTemplate: form })] })));
    const element = await mount(`layout-api-url="${url}"`);
    await vi.waitFor(() => {
      expect(inside(element, '[role=alert]')).toHaveLength(1);
    });
    expect(server.requestsTo(url)).toHaveLength(0);
    element.contentOrigins = 'https://layout.example.edu';
    await vi.waitFor(() => {
      expect(texts(element)).toEqual(['Text']);
    });
    const widget = () => inside(element, 'content-widget-renderer')[0]!.shadowRoot!;
    expect(widget().querySelector('form')).toBeNull();
    element.rawMarkup = true;
    await vi.waitFor(() => {
      expect(widget().querySelector('form')).not.toBeNull();
    });
  });

  it('can try again after a failure', async () => {
    server.on('GET', LAYOUT, text('', 401));
    const element = await mount();
    await vi.waitFor(() => {
      expect(inside(element, '[role=alert]')[0]?.textContent).toContain('Sign in');
    });
    server.on('GET', LAYOUT, json(layoutOf({ One: [news] })));
    inside(element, '.retry')[0]!.click();
    await vi.waitFor(() => {
      expect(texts(element)).toEqual(['All the news']);
    });
  });
});

describe('dashboard-carousel', () => {
  it('marks the button of the slide in view, whatever moves it', async () => {
    const element = await fixture<DashboardCarousel>(
      '<dashboard-carousel style="width: 800px"></dashboard-carousel>',
    );
    await vi.waitFor(() => {
      expect(inside(element, '.btn')).toHaveLength(3);
    });
    const current = () =>
      inside(element, '.btn[aria-current=true]').map((b) => b.textContent.trim());
    expect(current()).toEqual(['One']);
    inside(element, '.btn')[2]!.click();
    await vi.waitFor(() => {
      expect(current()).toEqual(['Three']);
    });
    const carousel = element.shadowRoot!.querySelector('content-carousel')!;
    await vi.waitFor(() => {
      carousel.shadowRoot!.querySelector<HTMLElement>('.slick-next')!.click();
    });
    await vi.waitFor(() => {
      expect(current()).toEqual(['One']);
    });
    // Another layout starts at its first folder
    inside(element, '.btn')[1]!.click();
    await vi.waitFor(() => {
      expect(current()).toEqual(['Two']);
    });
    server.on('GET', '/other.json', json(layoutOf({ Four: [news], Five: [news] })));
    element.layoutApiUrl = '/other.json';
    await vi.waitFor(() => {
      expect(current()).toEqual(['Four']);
    });
    element.slickOptions = { dots: true };
    await element.updateComplete;
    expect(inside(element, '.btn')).toHaveLength(0);
  });
});
