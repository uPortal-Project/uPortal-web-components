import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { userEvent } from 'vite-plus/test/browser';
import { axeViolations } from '../../test-support/axe';
import { FetchStub, json, text } from '../../test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../test-support/fixture';
import { registryOf } from '../../test-support/registry-data';
import type { ContentCarousel } from './content-carousel';
import './content-carousel';

let server: FetchStub;

const apps = (count: number) =>
  registryOf(
    ...Array.from({ length: count }, (_, index) => ({
      fname: `app-${index + 1}`,
      title: `App ${index + 1}`,
      description: 'A <b>bold</b> app',
    })),
  );

beforeEach(() => {
  server = new FetchStub()
    .on('GET', '/uPortal/api/v5-1/userinfo', text('token'))
    .on('GET', '/registry', json(apps(5)));
});
afterEach(() => {
  cleanupFixtures();
  vi.restoreAllMocks();
});

const mount = (options: object, attributes = 'type="portlet" source="/registry"', content = '') =>
  fixture<ContentCarousel>(
    `<content-carousel style="width: 600px" ${attributes} slick-options='${JSON.stringify(options)}'>${content}</content-carousel>`,
  );
const find = (element: ContentCarousel, selector: string) =>
  element.renderRoot.querySelector<HTMLElement>(selector);
const all = (element: ContentCarousel, selector: string) => [
  ...element.renderRoot.querySelectorAll<HTMLElement>(selector),
];
/** The number of the slide at the start of the row, and undefined between two slides. */
function first(element: ContentCarousel): number | undefined {
  const list = find(element, '.slick-list')?.getBoundingClientRect();
  const index = all(element, '.slick-slide').findIndex(
    (slide) => Math.abs(slide.getBoundingClientRect().left - (list?.left ?? 0) - 10) < 2,
  );
  return index === -1 ? undefined : index + 1;
}
const offset = (element: ContentCarousel) => find(element, '.slick-list')?.scrollLeft;

describe('content-carousel', () => {
  it('reaches every slide of a row too short to go around', async () => {
    const element = await mount(
      { slidesToShow: 3, slidesToScroll: 2, variableWidth: true, dots: true },
      'type="portlet" source="/registry"',
    );
    element.style.setProperty('--cc-slick-slide-width', '220px');
    server.on('GET', '/three', json(apps(3)));
    element.source = '/three';
    const current = () => find(element, '.slick-dots [aria-current="true"]')?.ariaLabel;
    await vi.waitFor(() => {
      expect(current()).toBe('Slide 1 of 3');
    });
    expect(all(element, '.slick-dots button')).toHaveLength(2);
    for (const arrow of ['.slick-next', '.slick-next', '.slick-prev', '.slick-prev']) {
      const before = current();
      find(element, arrow)!.click();
      // oxlint-disable-next-line no-await-in-loop -- one click after the other
      await vi.waitFor(() => {
        expect(current()).not.toBe(before);
      });
    }
  });

  const three = '<p>1</p><p>2</p><p>3</p>';
  const pause = (time: number) =>
    new Promise((resolve) => {
      setTimeout(resolve, time);
    });
  const row = (element: ContentCarousel) => find(element, '.slick-list')!.getBoundingClientRect();
  /** The number of the page's own slide at the start of the row. */
  const own = (element: ContentCarousel) =>
    [...element.children].findIndex(
      (slide) => Math.abs(slide.getBoundingClientRect().left - row(element).left) < 20,
    ) + 1;

  it('plays on from a slide to start at that never comes', async () => {
    // The test plays the slides itself, and one before it can have left the mouse anywhere
    const timer = vi.spyOn(window, 'setInterval');
    const tick = () => {
      const play = timer.mock.lastCall?.[0];
      expect(play).toBeTypeOf('function');
      (play as () => void)();
    };
    await userEvent.hover(document.body, { position: { x: 1, y: 700 } });
    const options = { autoplay: true, autoplaySpeed: 60_000, initialSlide: 3 };
    const element = await mount(options, 'type="passthrough"', three);
    const shows = (slide: number) =>
      vi.waitFor(
        () => {
          expect(own(element)).toBe(slide);
        },
        { timeout: 10_000 },
      );
    await shows(3);
    await vi.waitFor(() => {
      expect(timer).toHaveBeenLastCalledWith(expect.any(Function), 60_000);
    });
    for (const slide of [1, 2, 3]) {
      tick();
      // oxlint-disable-next-line no-await-in-loop -- one slide after the other
      await shows(slide);
    }
  });

  it.each([
    ['arrows', false],
    ['arrows', true],
    ['keys', false],
    ['keys', true],
  ])('goes back before the row moves (%s, infinite: %s)', async (way, infinite) => {
    const links = [1, 2, 3]
      .map((slide) => `<p class="slick-slide"><a href="#${slide}">${slide}</a></p>`)
      .join('');
    const element = await mount({ slidesToShow: 1, infinite }, 'type="passthrough"', links);
    await vi.waitFor(() => {
      expect(own(element)).toBe(1);
      expect(find(element, '.slick-next')).not.toBeNull();
    });
    element.querySelector('a')!.focus();
    // The arrows made the row narrower
    await pause(300);
    const start = offset(element)!;
    let furthest = 0;
    find(element, '.slick-list')!.addEventListener('scroll', () => {
      furthest = Math.max(furthest, Math.abs(offset(element)! - start));
    });
    const go = (arrow: string, key: string) => {
      if (way === 'arrows') {
        find(element, arrow)!.click();
      } else {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, composed: true });
        document.activeElement!.dispatchEvent(event);
      }
    };
    go('.slick-next', 'ArrowRight');
    await element.updateComplete;
    go('.slick-prev', 'ArrowLeft');
    await pause(1000);
    expect(own(element)).toBe(1);
    expect(offset(element)).toBeCloseTo(start, 0);
    expect(furthest).toBeLessThan(row(element).width / 2);
    expect(find(element, '[role=status]')?.textContent).toBe('Slide 1 of 3');
  });

  it.each(['arrow', 'wheel'])('stays where the user went when slides come (%s)', async (way) => {
    const options = { slidesToShow: 1, initialSlide: 4, infinite: false };
    const element = await mount(options, 'type="passthrough"', three);
    await vi.waitFor(() => {
      expect(own(element)).toBe(3);
    });
    // The arrows came with the slides, and made the row narrower
    await pause(200);
    if (way === 'arrow') {
      find(element, '.slick-prev')!.click();
    } else {
      const list = find(element, '.slick-list')!;
      list.dispatchEvent(new WheelEvent('wheel'));
      list.scrollBy({ left: -list.clientWidth, behavior: 'instant' });
    }
    await vi.waitFor(() => {
      expect(own(element)).toBe(2);
    });
    element.insertAdjacentHTML('beforeend', '<p>4</p><p>5</p><p>6</p>');
    await pause(400);
    expect(own(element)).toBe(2);
  });

  it('moves with its arrows, around both ends', async () => {
    const element = await mount({ slidesToShow: 3 });
    await vi.waitFor(() => {
      expect(find(element, '.slick-next')).not.toBeNull();
    });
    for (const [arrow, expected] of [
      ['.slick-prev', 5],
      ['.slick-prev', 4],
      ['.slick-next', 5],
      ['.slick-next', 1],
      ['.slick-next', 2],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one click after the other
      await userEvent.click(find(element, arrow)!);
      // oxlint-disable-next-line no-await-in-loop
      await vi.waitFor(() => {
        expect(find(element, '[role=status]')?.textContent).toBe(`Slide ${expected} of 5`);
        expect(first(element)).toBe(expected);
      });
    }
    expect(await axeViolations(element)).toEqual([]);
  });

  it('stops at its ends when it is not infinite, with one dot for each stop', async () => {
    const element = await mount({
      slidesToShow: 3,
      slidesToScroll: 3,
      infinite: false,
      dots: true,
    });
    await vi.waitFor(() => {
      expect(all(element, '.slick-dots button')).toHaveLength(2);
    });
    find(element, '.slick-prev')!.click();
    await element.updateComplete;
    expect(offset(element)).toBe(0);
    await userEvent.click(all(element, '.slick-dots button')[1]!);
    await vi.waitFor(() => {
      expect(find(element, '.slick-next')?.ariaDisabled).toBe('true');
    });
  });

  it('moves with the arrow keys, in the direction of the page', async () => {
    const element = await mount({ slidesToShow: 3 });
    await vi.waitFor(() => {
      expect(find(element, '.slick-list')?.tabIndex).toBe(0);
    });
    find(element, '.slick-list')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(find(element, '[role=status]')?.textContent).toBe('Slide 2 of 5');
    await userEvent.keyboard('{Control>}{ArrowRight}{/Control}{ArrowDown}');
    expect(find(element, '[role=status]')?.textContent).toBe('Slide 2 of 5');
    await userEvent.keyboard('{ArrowLeft}');
    expect(find(element, '[role=status]')?.textContent).toBe('Slide 1 of 5');
    element.style.direction = 'rtl';
    await userEvent.keyboard('{ArrowLeft}');
    expect(find(element, '[role=status]')?.textContent).toBe('Slide 2 of 5');
  });

  it('plays, pauses, and stays while the user is at it', async () => {
    // The pointer is where the test before left it
    await userEvent.hover(document.body, { position: { x: 1, y: 700 } });
    const element = await mount({ slidesToShow: 3, autoplay: true, autoplaySpeed: 1000 });
    await vi.waitFor(() => {
      expect(find(element, '.slick-autoplay')).not.toBeNull();
    });
    await vi.waitFor(
      () => {
        expect(first(element)).toBe(2);
      },
      { timeout: 3000 },
    );
    find(element, '.slick-autoplay')!.click();
    await element.updateComplete;
    expect(find(element, '.slick-autoplay')?.ariaLabel).toBe('Play the slides');
    find(element, '.slick-autoplay')!.click();
    find(element, '.slick-autoplay')!.focus();
    await element.updateComplete;
    // Lets a move that is under way end
    await new Promise((resolve) => setTimeout(resolve, 600));
    const before = offset(element);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(offset(element)).toBe(before);
  });

  it('shows cards of any kind', async () => {
    server.on(
      'GET',
      '/registry',
      json(
        registryOf(
          {
            fname: 'a',
            title: 'Picture',
            parameters: { iconUrl: { value: '/a.png', description: 'An A' } },
          },
          { fname: 'b', title: 'Text', description: 'Only text' },
        ),
      ),
    );
    const element = await mount({ slidesToShow: 2 });
    await vi.waitFor(() => {
      expect(all(element, '.slick-item').map(({ className }) => className)).toEqual([
        'slick-item has-image has-title',
        'slick-item has-title has-description',
      ]);
    });
    expect(find(element, '.slick-image')?.ariaHidden).toBe('true');
    expect(await axeViolations(element)).toEqual([]);
  });

  it('shows a feed item without a title by its picture, and no link that is not one', async () => {
    server.on(
      'GET',
      '/feed',
      text(`<rss><channel><item><description>Sunset</description>
          <enclosure url="/s.jpg" type="image/jpeg"/><link>javascript:void 0</link></item></channel></rss>`),
    );
    const element = await mount({ slidesToShow: 2 }, 'type="RSS" source="/feed"');
    await vi.waitFor(() => {
      expect(find(element, 'img')?.getAttribute('alt')).toBe('Sunset');
    });
    expect(find(element, 'a')?.hasAttribute('href')).toBe(false);
    element.slickOptions = {};
    await element.updateComplete;
    expect(find(element, '.slick-hero-text')?.textContent).toBe('Sunset');
    expect(find(element, 'a')?.hasAttribute('href')).toBe(false);
  });

  it('takes the pictures of another site from there', async () => {
    const item = (url: string) =>
      `<item><title>x</title><enclosure type="image/png" url="${url}"/></item>`;
    server.on(
      'GET',
      'https://news.test/feed/rss',
      text(
        `<rss><channel>${item('a.png')}${item('https://cdn.test/b.png')}${item(`${location.origin}/c.png`)}</channel></rss>`,
      ),
    );
    const element = await mount(
      { slidesToShow: 3 },
      'type="rss" source="https://news.test/feed/rss"',
    );
    await vi.waitFor(() => {
      expect(all(element, 'img').map((image) => image.getAttribute('src'))).toEqual([
        'https://news.test/feed/a.png',
        'https://cdn.test/b.png',
      ]);
    });
  });

  it('shows the title of a hero without a picture', async () => {
    server.on(
      'GET',
      '/feed',
      text('<rss><channel><item><title>News</title></item><item/></channel></rss>'),
    );
    const element = await mount({}, 'type="authenticated-rss" source="/feed"');
    await vi.waitFor(() => {
      expect(find(element, '.slick-hero-title')?.textContent).toBe('News');
    });
    expect(all(element, '.slick-hero-text')).toHaveLength(0);
  });

  it('starts at a slide, with slides of one width', async () => {
    const element = await mount({ slidesToShow: 3, initialSlide: 1, variableWidth: true });
    await vi.waitFor(() => {
      expect(first(element)).toBe(2);
    });
  });

  it('reports a type it does not know', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const element = await mount({}, 'type="atom"');
    expect(find(element, 'slot[name=empty]')?.textContent).toBe('no results found');
    expect(error).toHaveBeenCalledWith('content-carousel: type "atom" is not recognized');
    error.mockRestore();
  });

  it('explains a failure and tries again', async () => {
    server.on('GET', '/registry', text('not JSON'));
    const element = await mount({ slidesToShow: 3 });
    await vi.waitFor(() => {
      expect(find(element, '[role=alert]')).not.toBeNull();
    });
    server.on('GET', '/registry', json(apps(1)));
    await userEvent.click(find(element, '.retry')!);
    await vi.waitFor(() => {
      expect(all(element, '.slick-slide')).toHaveLength(1);
    });
    expect(find(element, '.slick-arrow')).toBeNull();
  });

  it('shows the elements of the page, also in a shadow root and as they come', async () => {
    const host = await fixture<ContentCarousel>('<div></div>');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<content-carousel type="passthrough" style="display: block; width: 600px"
        slick-options='{"slidesToShow": 2}'><p class="slick-item">One</p></content-carousel>`;
    const element = root.querySelector('content-carousel')!;
    await element.updateComplete;
    expect(root.adoptedStyleSheets).toHaveLength(1);
    for (const content of ['Two', 'Three']) {
      const slide = document.createElement('p');
      slide.textContent = content;
      element.append(slide);
    }
    await vi.waitFor(() => {
      expect(find(element, '.slick-next')).not.toBeNull();
    });
    window.dispatchEvent(new Event('resize'));
    await element.updateComplete;
    expect(root.adoptedStyleSheets).toHaveLength(1);
  });
});
