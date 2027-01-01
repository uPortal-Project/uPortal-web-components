import { html, LitElement } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { readFeed } from '../components/content-carousel/feed';
import { cleanupFixtures, fixture } from '../test-support/fixture';
import { define } from './define';
import { detailOf, fieldValue } from './guards';
import { Catalog, pageLanguages } from './messages';
import { addPageStyles } from './page-styles';
import { plainText } from './plain-text';
import { Slider } from './slider';
import { mayReceiveToken } from './token-origins';

afterEach(() => {
  cleanupFixtures();
  document.documentElement.removeAttribute('lang');
  document.documentElement.removeAttribute('dir');
});

describe('plainText', () => {
  it.each([
    ['Plain', 'Plain'],
    ['<p>One</p><p>Two</p>', 'One Two'],
    ['A<b>B</b>C<br>D', 'ABC D'],
    ['Fish &amp; chips', 'Fish & chips'],
    ['2 < 3 and 4 > 3', '2 < 3 and 4 > 3'],
    ['Text<script>let x;</script><style>a{}</style>', 'Text'],
    ['', ''],
  ])('reads %j as %j', (value, expected) => {
    expect(plainText(value)).toBe(expected);
  });
});

describe('guards', () => {
  it('read events of any kind', () => {
    expect(detailOf(new CustomEvent('x', { detail: 1 }))).toBe(1);
    expect(detailOf(new Event('x'))).toBeUndefined();
    expect(fieldValue(new Event('x'))).toBe('');
  });
});

describe('readFeed', () => {
  const feed = (items: string) =>
    `<?xml version="1.0"?>
    <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>${items}</channel></rss>`;

  it('reads the picture from media:content, else from an image enclosure', () => {
    const items = readFeed(
      feed(`<item><title>A</title><media:content url="/a.jpg"/><enclosure url="/no.jpg" type="image/jpeg"/></item>
        <item><title>B</title><enclosure url="/b.mp3" type="audio/mpeg"/><enclosure url="/b.jpg" type="image/jpeg"/></item>
        <item><title>C</title><enclosure url="/c.mp3"/></item>`),
    );
    expect(items.map(({ imageUrl }) => imageUrl)).toEqual(['/a.jpg', '/b.jpg', undefined]);
  });

  it('describes an item by what it has', () => {
    const items = readFeed(
      feed(
        `<item><title>A</title><description>a</description></item><item><description>b</description></item><item/>`,
      ),
    );
    expect(items.map(({ altText }) => altText)).toEqual(['A - a', 'b', '']);
  });

  it('puts HTML entities and undeclared prefixes right', () => {
    const items = readFeed(
      `<rss><channel><item><title>A&nbsp;&amp;&nbsp;B&nonsense;</title>
        <description><![CDATA[<p>One&nbsp;two</p>]]></description>
        <dc:creator>x</dc:creator><media:content url="/a.jpg"/></item></channel></rss>`,
    );
    expect(items[0]).toMatchObject({
      title: 'A\u00A0&\u00A0B&nonsense;',
      description: 'One two',
      imageUrl: '/a.jpg',
    });
  });

  it('refuses what is not a feed', () => {
    expect(() => readFeed('<html><p>Sign in')).toThrow('not an RSS feed');
    expect(() => readFeed('<html/>')).toThrow('not an RSS feed');
  });
});

describe('Catalog', () => {
  const texts = () => new Catalog({ en: { hi: 'Hello', bye: 'Bye' }, fr: { hi: 'Bonjour' } });

  it('speaks the language of the page, and English where it has no text', () => {
    document.documentElement.lang = 'fr-CA';
    expect([texts().text('hi'), texts().text('bye'), texts().text('other')]).toEqual([
      'Bonjour',
      'Bye',
      'other',
    ]);
    document.documentElement.lang = 'FR';
    expect(texts().text('hi')).toBe('Bonjour');
    for (const other of ['de', 'fro']) {
      document.documentElement.lang = other;
      expect(texts().text('hi')).toBe('Hello');
    }
  });

  it('asks the browser when the page does not say its language', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE', 'fr-FR']);
    expect(pageLanguages()).toEqual(['de-de', 'de', 'fr-fr', 'fr']);
    expect(texts().text('hi')).toBe('Bonjour');
    vi.restoreAllMocks();
  });

  it('replaces texts for a locale, over those of its language', () => {
    const catalog = texts();
    catalog.override([{ locales: ['fr-CA', 'es'], messages: { hi: 'Allô', a: { b: 'c' } } }]);
    document.documentElement.lang = 'fr-CA';
    expect([catalog.text('hi'), catalog.text('a.b')]).toEqual(['Allô', 'c']);
    document.documentElement.lang = 'fr';
    expect(catalog.text('hi')).toBe('Bonjour');
  });
});

class TestSlider extends LitElement {
  static override properties = { count: { type: Number }, loops: { type: Boolean } };
  declare count: number;
  declare loops: boolean;
  readonly slider = new Slider(
    this,
    () => this.renderRoot.querySelector<HTMLElement>('.list'),
    () => [...this.renderRoot.querySelectorAll<HTMLElement>('.slide')],
    { loops: () => this.loops },
  );

  protected override render() {
    return html`<style>
        .loops::after {
          content: '';
          position: absolute;
          inset-inline-start: calc(4 * var(--loop) - 1px);
          width: 1px;
          height: 1px;
        }
      </style>
      <div class="list" style="display: flex; width: 300px; overflow: auto; position: relative">
        ${Array.from({ length: this.count }, () => html`<div class="slide" style="flex: 0 0 90px; margin: 0 5px; height: 20px"></div>`)}
      </div>`;
  }
}
customElements.define('test-slider', TestSlider);

describe('define', () => {
  it('keeps the first definition of an element', () => {
    define('test-slider', class extends HTMLElement {});
    expect(customElements.get('test-slider')).toBe(TestSlider);
  });
});

describe('mayReceiveToken', () => {
  it('knows the page’s origin when a script of the page has a variable of that name', () => {
    const { origin } = window;
    Object.assign(window, { origin: 'https://other.example.org' });
    expect([mayReceiveToken('/api'), mayReceiveToken('https://other.example.org/')]).toEqual([
      true,
      false,
    ]);
    Object.assign(window, { origin });
  });

  it('knows the origin of a frame without an address', async () => {
    const frame = document.createElement('iframe');
    frame.srcdoc = `<script type="module">
      import { mayReceiveToken } from '${new URL('token-origins.ts', import.meta.url).href}';
      parent.postMessage({ sends: mayReceiveToken('/api') });
    </script>`;
    const answer = new Promise((resolve) => {
      window.addEventListener('message', ({ source, data }) => {
        if (source === frame.contentWindow) {
          resolve(data);
        }
      });
    });
    document.body.append(frame);
    expect(await answer).toEqual({ sends: true });
    frame.remove();
  });
});

describe('addPageStyles', () => {
  it('adds the same rules to a root once, and leaves a detached element alone', () => {
    const before = document.adoptedStyleSheets.length;
    addPageStyles(document.createElement('p'), 'p { color: red }');
    expect(document.adoptedStyleSheets).toHaveLength(before);
    addPageStyles(document.body, 'test-only { color: red }');
    addPageStyles(document.body, 'test-only { color: red }');
    expect(document.adoptedStyleSheets).toHaveLength(before + 1);
    document.adoptedStyleSheets.pop();
  });
});

describe('Slider', () => {
  const mount = async (count: number) => {
    const element = await fixture<TestSlider>(`<test-slider count="${count}"></test-slider>`);
    const list = element.renderRoot.querySelector('.list')!;
    return { element, list };
  };

  it('has nowhere to go when every slide fits', async () => {
    const { element } = await mount(3);
    element.slider.goTo(2);
    expect(element.slider.state).toEqual({ index: 0, last: 0 });
  });

  it('knows where it is and how far it can go', async () => {
    const { element, list } = await mount(6);
    await vi.waitFor(() => {
      expect(element.slider.state).toEqual({ index: 0, last: 3 });
    });
    element.slider.goTo(2, { instant: true });
    expect(list.scrollLeft).toBe(200);
    element.slider.goTo(9, { instant: true });
    expect(list.scrollLeft).toBe(300);
    await vi.waitFor(() => {
      expect(element.slider.state.index).toBe(3);
    });
    list.scrollLeft = 110;
    await vi.waitFor(() => {
      expect(element.slider.state.index).toBe(1);
    });
  });

  it('counts from where a scroll under way will end', async () => {
    const { element, list } = await mount(6);
    element.slider.goTo(1);
    expect(element.slider.state.index).toBe(1);
    element.slider.goTo(element.slider.state.index + 1);
    await vi.waitFor(() => {
      expect(list.scrollLeft).toBe(200);
    });
  });

  it('scrolls the other way in a right-to-left page', async () => {
    document.documentElement.dir = 'rtl';
    const { element, list } = await mount(6);
    element.slider.goTo(2, { instant: true });
    expect(list.scrollLeft).toBe(-200);
    await vi.waitFor(() => {
      expect(element.slider.state.index).toBe(2);
    });
  });

  it('measures again when slides come or the element moves', async () => {
    const { element } = await mount(3);
    element.count = 5;
    await vi.waitFor(() => {
      expect(element.slider.state.last).toBe(2);
    });
    const parent = element.parentElement!;
    element.remove();
    element.slider.goTo(1);
    parent.append(element);
    element.count = 6;
    await vi.waitFor(() => {
      expect(element.slider.state.last).toBe(3);
    });
  });

  it('goes around without copies, in both reading directions', async () => {
    for (const direction of ['ltr', 'rtl'] as const) {
      document.documentElement.dir = direction;
      // oxlint-disable no-await-in-loop -- one page after the other
      const { element, list } = await mount(6);
      element.loops = true;
      await vi.waitFor(() => {
        expect(element.slider.state).toEqual({ index: 0, last: 5 });
      });
      const at = (index: number) => {
        const slide = [...element.renderRoot.querySelectorAll('.slide')][index]!;
        const [box, row] = [slide.getBoundingClientRect(), list.getBoundingClientRect()];
        return Math.round(direction === 'rtl' ? row.right - box.right : box.left - row.left);
      };
      element.slider.goTo(5, { instant: true, direction: 'previous' });
      expect([at(5), at(0), at(1)]).toEqual([5, 105, 205]);
      element.slider.goTo(1, { direction: 'next' });
      await vi.waitFor(() => {
        expect([at(1), at(2), at(3)]).toEqual([5, 105, 205]);
      });
      // A person scrolls it to between two slides
      list.dispatchEvent(new WheelEvent('wheel'));
      list.scrollBy({ left: direction === 'rtl' ? -130 : 130, behavior: 'instant' });
      await vi.waitFor(() => {
        expect(at(2)).toBe(5);
      });
      element.loops = false;
      await vi.waitFor(() => {
        expect(element.slider.state.last).toBe(3);
        expect(element.renderRoot.querySelector<HTMLElement>('.slide')!.style.translate).toBe('');
      });
      // oxlint-enable no-await-in-loop
    }
  });

  /** How far a slide is from the start of the list, as it is shown. */
  const at = (element: TestSlider, index: number) => {
    const slide = [...element.renderRoot.querySelectorAll('.slide')][index]!;
    const list = element.renderRoot.querySelector('.list')!;
    return Math.round(slide.getBoundingClientRect().left - list.getBoundingClientRect().left);
  };
  const pause = (time: number) =>
    new Promise((resolve) => {
      setTimeout(resolve, time);
    });
  const mountLoop = async (count = 6) => {
    const mounted = await mount(count);
    mounted.element.loops = true;
    await vi.waitFor(() => {
      expect(mounted.element.slider.loops).toBe(true);
    });
    return mounted;
  };

  it('does not loop a row that would leave a gap', async () => {
    const { element } = await mount(3);
    element.loops = true;
    await pause(100);
    expect(element.slider.loops).toBe(false);
    element.count = 4;
    await vi.waitFor(() => {
      expect(element.slider.loops).toBe(true);
    });
    element.renderRoot.querySelector<HTMLElement>('.list')!.style.width = '350px';
    await vi.waitFor(() => {
      expect(element.slider.loops).toBe(false);
    });
  });

  it.each(['focusin', 'wheel'])('comes to a slide after %s cuts a scroll short', async (type) => {
    const { element, list } = await mountLoop();
    element.slider.goTo(3, { direction: 'next' });
    await pause(80);
    list.dispatchEvent(new Event(type));
    // As the browser does for the focus
    list.scrollTo({ left: list.scrollLeft, behavior: 'instant' });
    await vi.waitFor(() => {
      expect(Math.abs(at(element, element.slider.state.index) - 5)).toBeLessThanOrEqual(2);
    });
  });

  it('comes to its slide when it was hidden on the way', async () => {
    const { element } = await mountLoop();
    element.slider.goTo(3, { direction: 'next' });
    await pause(80);
    element.style.display = 'none';
    await pause(250);
    element.style.display = '';
    await vi.waitFor(() => {
      expect(at(element, 3)).toBe(5);
    });
    expect(element.slider.state.index).toBe(3);
  });

  it('waits for a finger on the row', async () => {
    const { element, list } = await mountLoop();
    list.dispatchEvent(new Event('touchstart'));
    list.scrollBy({ left: 130, behavior: 'instant' });
    await pause(300);
    expect(at(element, 1)).toBe(-25);
    list.dispatchEvent(new Event('touchend'));
    await vi.waitFor(() => {
      expect(at(element, 1)).toBe(5);
    });
  });

  it.each([true, false])('keeps its slide when the element moves (loop: %s)', async (loops) => {
    const { element, list } = loops ? await mountLoop() : await mount(6);
    element.slider.goTo(2, { instant: true });
    const { parentElement: parent } = element;
    element.remove();
    expect(element.renderRoot.querySelector<HTMLElement>('.slide')!.style.translate).toBe('');
    parent!.append(element);
    await vi.waitFor(() => {
      expect(at(element, 2)).toBe(5);
      expect(element.slider.state.index).toBe(2);
    });
    // There is room before it in a loop
    expect(list.scrollLeft).toBe(loops ? 800 : 200);
  });

  it('keeps its slide when the loop ends', async () => {
    const { element } = await mountLoop();
    element.slider.goTo(1, { instant: true });
    element.loops = false;
    await vi.waitFor(() => {
      expect(element.slider.loops).toBe(false);
    });
    expect(at(element, 1)).toBe(5);
  });

  it('gives the slides their own styles back', async () => {
    const { element } = await mount(6);
    const slide = element.renderRoot.querySelector<HTMLElement>('.slide')!;
    slide.style.transition = 'translate 1s';
    element.loops = true;
    await vi.waitFor(() => {
      expect(slide.style.transition).toContain('none');
    });
    element.remove();
    expect(slide.style.transition).toContain('translate 1s');
    expect(slide.style.translate).toBe('');
  });

  it('works after it appears from nothing', async () => {
    const element = await fixture<TestSlider>(
      '<test-slider count="6" style="display: block; transform: scale(0)"></test-slider>',
    );
    element.loops = true;
    await pause(100);
    element.slider.goTo(2);
    expect(element.slider.state).toEqual({ index: 0, last: 0 });
    element.style.transform = '';
    await vi.waitFor(() => {
      expect(element.slider.state).toEqual({ index: 0, last: 5 });
      expect(element.slider.loops).toBe(true);
    });
    expect(at(element, 0)).toBe(5);
  });

  it('lets go of the mouse when the element leaves the page', async () => {
    const { element, list } = await mountLoop();
    const row = list as HTMLElement;
    row.setPointerCapture = () => undefined;
    const move = { pointerType: 'mouse', pointerId: 1, buttons: 1, bubbles: true, composed: true };
    row.dispatchEvent(new PointerEvent('pointerdown', { ...move, clientX: 200 }));
    row.dispatchEvent(new PointerEvent('pointermove', { ...move, clientX: 150 }));
    expect(row.style.cursor).toBe('grabbing');
    element.remove();
    expect(row.style.cursor).toBe('');
  });

  it('follows the mouse as far as it goes on a scaled page', async () => {
    const { element, list } = await mount(6);
    element.style.cssText = 'display: block; transform: scale(0.5); transform-origin: 0 0';
    element.slider.goTo(0, { instant: true });
    list.setPointerCapture = () => undefined;
    const move = { pointerType: 'mouse', pointerId: 1, buttons: 1, bubbles: true, composed: true };
    list.dispatchEvent(new PointerEvent('pointerdown', { ...move, clientX: 200 }));
    list.dispatchEvent(new PointerEvent('pointermove', { ...move, clientX: 160 }));
    expect(list.scrollLeft).toBe(80);
  });

  it('follows a mouse, and goes on or back when it lets go', async () => {
    const { element, list } = await mount(6);
    await vi.waitFor(() => {
      expect(element.slider.state.last).toBe(3);
    });
    const slide = element.renderRoot.querySelector('.slide')!;
    const clicked = vi.fn();
    list.addEventListener('click', clicked);
    list.setPointerCapture = () => undefined;
    const mouse = (type: string, clientX: number) =>
      slide.dispatchEvent(
        new PointerEvent(type, {
          clientX,
          pointerType: 'mouse',
          buttons: type === 'pointerup' ? 0 : 1,
          pointerId: 1,
          bubbles: true,
          composed: true,
        }),
      );
    const drag = (by: number) => {
      mouse('pointerdown', 200);
      mouse('pointermove', 200 + by / 2);
      mouse('pointermove', 200 + by);
      expect(slide.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }))).toBe(
        false,
      );
      expect(
        slide.dispatchEvent(new Event('selectstart', { bubbles: true, cancelable: true })),
      ).toBe(false);
      mouse('pointerup', 200 + by);
      slide.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    };
    for (const [by, expected] of [
      [-40, 100],
      [-20, 100],
      [-600, 300],
      [60, 200],
      [900, 0],
    ] as const) {
      drag(by);
      // oxlint-disable-next-line no-await-in-loop -- one drag after the other
      await vi.waitFor(() => {
        expect(list.scrollLeft).toBe(expected);
      });
    }
    expect(clicked).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve));
    mouse('pointerdown', 200);
    mouse('pointerup', 202);
    slide.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(clicked).toHaveBeenCalledOnce();

    // The mouse was let go where the page did not see it, or was never the page's to use
    mouse('pointerdown', 200);
    mouse('pointermove', 150);
    const move = {
      clientX: 20,
      pointerType: 'mouse',
      pointerId: 1,
      bubbles: true,
      composed: true,
    };
    slide.dispatchEvent(new PointerEvent('pointermove', { ...move, buttons: 0 }));
    await vi.waitFor(() => {
      expect(list.scrollLeft).toBe(100);
    });
    for (const press of [{ button: 2 }, { ctrlKey: true }, { pointerType: 'pen' }]) {
      slide.dispatchEvent(new PointerEvent('pointerdown', { ...move, buttons: 1, ...press }));
      slide.dispatchEvent(new PointerEvent('pointermove', { ...move, clientX: 300, buttons: 1 }));
    }
    slide.dispatchEvent(new PointerEvent('pointermove', { ...move, clientX: 0, buttons: 1 }));
    expect(list.scrollLeft).toBe(100);
    expect(slide.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }))).toBe(
      true,
    );
  });
});
