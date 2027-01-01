import type { Locator, Page } from '@playwright/test';
import { gate, REGISTRY, TOKEN, USER_INFO } from './support/portal';
import { portlet, registry } from './support/registry';
import { expect, test } from './support/test';

/** uPortal-start's "favorites-carousel" portlet definition, with other slick options if given. */
const favorites = (slickOptions: object = {}) => `
    <section style="padding: 0 40px; background: #eee">
        <content-carousel type="portlet" source="${REGISTRY}?favorite=true"
            slick-options='${JSON.stringify({ slidesToShow: 6, infinite: true, arrows: true, dots: true, ...slickOptions })}'>
            <h3 slot="header">Favorites</h3>
            <div slot="empty">
                <h4>You don't have any favorites yet!</h4>
                <p>Use "Options &gt; Add to my favorites" to organize content here.</p>
            </div>
        </content-carousel>
    </section>`;

const many = Array.from({ length: 10 }, (_, index) =>
  portlet(`app-${index + 1}`, `App number ${index + 1}`, { iconUrl: `/icons/${index + 1}.png` }),
);

const rss = (items: string) => `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"
        xmlns:media="http://search.yahoo.com/mrss/">
        <channel>
            <title>Campus news</title>
            <link>https://news.example.edu/</link>
            <description>What happens on campus</description>
            ${items}
        </channel>
    </rss>`;

const CAFETERIA = `<item>
    <title>New cafeteria</title>
    <link>https://news.example.edu/cafeteria</link>
    <description>Open in Student Hall</description>
    <enclosure url="/news/cafeteria.jpg" length="5929" type="image/jpeg" />
</item>`;
const REGISTRATION = `<item>
    <title>Registration &amp; fees</title>
    <link>https://news.example.edu/registration?a=1&amp;b=2</link>
    <description>Opens on the first at 8:00</description>
</item>`;
const LIBRARY = `<item>
    <title>Library hours</title>
    <link>https://news.example.edu/library</link>
    <description>Open all night</description>
    <media:content url="/news/library.jpg" medium="image" />
</item>`;

const carousel = (page: Page) => page.locator('content-carousel');
const slide = (page: Page, title: string): Locator =>
  carousel(page).getByRole('link', { name: title, exact: true });
const next = (page: Page) => carousel(page).getByRole('button', { name: 'Next' });
const previous = (page: Page) => carousel(page).getByRole('button', { name: 'Previous' });

/** The titles of the slides fully in view, from left to right, once they stand still. */
function shown(page: Page): Promise<string[]> {
  return carousel(page).evaluate(async (element) => {
    const root = element.shadowRoot!;
    const inView = () => {
      const list = root.querySelector('.slick-list')?.getBoundingClientRect();
      return [...root.querySelectorAll('a.slick-title')]
        .map((link) => ({ link, box: link.getBoundingClientRect() }))
        .filter(
          ({ box }) =>
            list && box.width > 0 && box.left >= list.left - 1 && box.right <= list.right + 1,
        )
        .toSorted((a, b) => a.box.left - b.box.left)
        .map(({ link, box }) => ({ title: link.textContent.trim(), left: box.left }));
    };
    const pause = () => new Promise((resolve) => setTimeout(resolve, 100));
    let before = inView();
    for (;;) {
      await pause();
      const now = inView();
      if (JSON.stringify(now) === JSON.stringify(before)) {
        return now.map(({ title }) => title);
      }
      before = now;
    }
  });
}

const apps = (...numbers: number[]) => numbers.map((number) => `App number ${number}`);

test.describe('content-carousel with portlets', () => {
  test('shows each portlet with its title, icon and link', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, {
      json: registry({
        Apps: [
          portlet('courses', 'Courses', { iconUrl: '/icons/courses.png' }),
          portlet('mail', 'Mail', {
            iconUrl: '/icons/mail.png',
            alternativeMaximizedLink: 'https://mail.example.edu/',
          }),
        ],
      }),
    });
    await portal.open({ html: favorites(), bundle: 'content-carousel' });

    await expect(slide(page, 'Courses')).toBeInViewport();
    await expect(slide(page, 'Courses')).toHaveAttribute('href', '/uPortal/p/courses');
    await expect(slide(page, 'Courses')).toHaveAttribute('target', '_blank');
    await expect(slide(page, 'Courses')).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(slide(page, 'Mail')).toHaveAttribute('href', 'https://mail.example.edu/');
    await expect(carousel(page).locator('img[src="/icons/courses.png"]').first()).toBeVisible();
    await expect(carousel(page).getByText('Favorites', { exact: true }).last()).toBeVisible();
    await expect(carousel(page).getByText("You don't have any favorites yet!")).toBeHidden();
  });

  test('asks the registry as the current user', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
    await portal.open({ html: favorites(), bundle: 'content-carousel' });
    await expect(slide(page, 'App number 1')).toBeInViewport();

    expect(portal.requestsTo(USER_INFO)).toHaveLength(1);
    const [request, ...others] = portal.requestsTo(REGISTRY);
    expect(others).toHaveLength(0);
    expect(new URL(request!.url()).search).toBe('?favorite=true');
    expect(request!.headers()['authorization']).toBe(`Bearer ${TOKEN}`);
  });

  test('has no arrows when one portlet fits', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: registry({ Apps: many.slice(0, 1) }) });
    await portal.open({ html: favorites(), bundle: 'content-carousel' });
    await expect(slide(page, 'App number 1')).toBeInViewport();
    await expect(next(page)).toBeHidden();
    await expect(previous(page)).toBeHidden();
  });

  test('moves through many portlets with the arrows, around the end', async ({
    page,
    portal,
    isMobile,
  }) => {
    test.skip(isMobile, 'a phone shows fewer slides');
    portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
    await portal.open({ html: favorites({ slidesToShow: 3 }), bundle: 'content-carousel' });
    await expect.poll(() => shown(page)).toEqual(apps(1, 2, 3));
    await next(page).click();
    await expect.poll(() => shown(page)).toEqual(apps(2, 3, 4));
    await previous(page).click();
    await expect.poll(() => shown(page)).toEqual(apps(1, 2, 3));
    await previous(page).click();
    await expect.poll(() => shown(page)).toEqual(apps(10, 1, 2));
    await previous(page).click();
    await expect.poll(() => shown(page)).toEqual(apps(9, 10, 1));
    for (const first of [10, 1, 2]) {
      await next(page).click();
      await expect.poll(async () => (await shown(page))[0]).toBe(`App number ${first}`);
    }
  });

  test('stops at the ends when it is not infinite', async ({ page, portal, isMobile }) => {
    test.skip(isMobile, 'a phone shows fewer slides');
    portal.on('GET', REGISTRY, { json: registry({ Apps: many.slice(0, 4) }) });
    await portal.open({
      html: favorites({ slidesToShow: 3, infinite: false }),
      bundle: 'content-carousel',
    });
    await expect.poll(() => shown(page)).toEqual(apps(1, 2, 3));
    await expect(previous(page)).toHaveAttribute('aria-disabled', 'true');

    await next(page).click();
    await expect.poll(() => shown(page)).toEqual(apps(2, 3, 4));
    await expect(next(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(previous(page)).toHaveAttribute('aria-disabled', 'false');
  });

  test('goes to a slide with the dots', async ({ page, portal, isMobile }) => {
    test.skip(isMobile, 'a phone shows fewer slides');
    portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
    await portal.open({ html: favorites({ slidesToShow: 3 }), bundle: 'content-carousel' });
    const dots = carousel(page).locator('.slick-dots button');
    await dots.nth(4).click();
    await expect.poll(() => shown(page)).toEqual(apps(5, 6, 7));
    await dots.last().click();
    await expect.poll(() => shown(page)).toEqual(apps(10, 1, 2));
  });

  test('follows a mouse that drags it, around the end', async ({ page, portal, isMobile }) => {
    test.skip(isMobile, 'a phone has no mouse');
    portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
    await portal.open({ html: favorites({ slidesToShow: 3 }), bundle: 'content-carousel' });
    await expect.poll(() => shown(page)).toEqual(apps(1, 2, 3));
    const list = (await carousel(page).locator('.slick-list').boundingBox())!;
    const drag = async (from: number, to: number) => {
      const y = list.y + 60;
      await page.mouse.move(list.x + list.width * from, y);
      await page.mouse.down();
      await page.mouse.move(list.x + list.width * to, y, { steps: 10 });
      await page.mouse.up();
    };
    await drag(0.8, 0.5);
    await expect.poll(() => shown(page)).toEqual(apps(2, 3, 4));
    await drag(0.2, 0.5);
    await expect.poll(() => shown(page)).toEqual(apps(1, 2, 3));
    await drag(0.2, 0.5);
    await expect.poll(() => shown(page)).toEqual(apps(10, 1, 2));
    // A drag that starts and ends on links opens none
    await expect(page).toHaveURL(/render\.uP$/);
    expect(page.context().pages()).toHaveLength(1);
  });

  test('has no arrows or dots without the options', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
    await portal.open({
      html: favorites({ slidesToShow: 3, arrows: false, dots: false }),
      bundle: 'content-carousel',
    });
    await expect(slide(page, 'App number 1')).toBeInViewport();
    await expect(next(page)).toBeHidden();
    await expect(carousel(page).locator('.slick-dots button')).toHaveCount(0);
  });

  test('follows the responsive slick options', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
    await page.setViewportSize({ width: 600, height: 800 });
    await portal.open({
      html: favorites({
        responsive: [{ breakpoint: '768', settings: { slidesToShow: 2 } }],
      }),
      bundle: 'content-carousel',
    });
    await expect.poll(() => shown(page)).toEqual(apps(1, 2));
    await next(page).click();
    await expect.poll(() => shown(page)).toEqual(apps(2, 3));
  });

  test('is operated with the keyboard', async ({ page, portal, isMobile }) => {
    test.skip(isMobile, 'a phone shows fewer slides');
    portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
    await portal.open({ html: favorites({ slidesToShow: 3 }), bundle: 'content-carousel' });
    await expect.poll(() => shown(page)).toEqual(apps(1, 2, 3));

    await next(page).focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => shown(page)).toEqual(apps(2, 3, 4));
    await expect(next(page)).toBeFocused();
  });

  test('shows the empty slot for a user without favorites', async ({ page, portal }) => {
    portal.on('GET', REGISTRY, { json: { registry: { categories: [] } } });
    await portal.open({ html: favorites(), bundle: 'content-carousel' });
    await expect(
      carousel(page).getByText("You don't have any favorites yet!").last(),
    ).toBeVisible();
    await expect(carousel(page).getByRole('link')).toHaveCount(0);
  });

  test('shows the slides of a slow portal once they arrive', async ({ page, portal }) => {
    const answer = gate();
    portal.on('GET', REGISTRY, async () => {
      await answer.opened;
      return { json: registry({ Apps: many }) };
    });
    await portal.open({ html: favorites(), bundle: 'content-carousel' });
    await expect(carousel(page).getByText('Favorites', { exact: true }).last()).toBeVisible();
    await expect(carousel(page).getByRole('link')).toHaveCount(0);
    answer.open();
    await expect(slide(page, 'App number 1')).toBeInViewport();
  });

  for (const [name, path, status] of [
    ['the registry fails', REGISTRY, 500],
    ['nobody is signed in', USER_INFO, 401],
  ] as const) {
    test(`keeps its header, without slides, when ${name}`, async ({ page, portal }) => {
      portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
      portal.on('GET', path, { status });
      await portal.open({ html: favorites(), bundle: 'content-carousel' });
      await expect.poll(() => portal.requestsTo(path).length).toBe(1);
      await expect(carousel(page).getByText('Favorites', { exact: true }).last()).toBeVisible();
      await expect(carousel(page).getByRole('link')).toHaveCount(0);
    });
  }
});

test.describe('content-carousel with a feed', () => {
  const feed = (slickOptions: object, attributes = '') => `
        <section style="padding: 0 40px">
            <content-carousel type="rss" source="/news.rss" ${attributes}
                slick-options='${JSON.stringify(slickOptions)}'></content-carousel>
        </section>`;

  test('shows the items, with a description where there is no image', async ({
    page,
    portal,
    isMobile,
  }) => {
    test.skip(isMobile, 'a phone shows fewer slides');
    portal.on('GET', '/news.rss', {
      body: rss(CAFETERIA + REGISTRATION + LIBRARY),
      contentType: 'application/rss+xml',
    });
    await portal.open({ html: feed({ slidesToShow: 3 }), bundle: 'content-carousel' });

    await expect(slide(page, 'Registration & fees')).toHaveAttribute(
      'href',
      'https://news.example.edu/registration?a=1&b=2',
    );
    await expect(carousel(page).getByText('Opens on the first at 8:00')).toBeVisible();
    await expect(carousel(page).locator('img[src="/news/cafeteria.jpg"]')).toBeVisible();
    await expect(carousel(page).locator('img[src="/news/library.jpg"]')).toBeVisible();
    await expect(carousel(page).getByText('Open in Student Hall')).toBeHidden();
    expect(portal.requestsTo(USER_INFO)).toHaveLength(0);
    expect(portal.requestsTo('/news.rss')[0]!.headers()['authorization']).toBeUndefined();
  });

  test('shows one large image at a time as a hero', async ({ page, portal }) => {
    portal.on('GET', '/news.rss', { body: rss(CAFETERIA + REGISTRATION + LIBRARY) });
    await portal.open({
      html: feed(
        { slidesToShow: 1, infinite: true, arrows: true },
        'carousel-height="20rem" fit-to-container="true" text-align="right"',
      ),
      bundle: 'content-carousel',
    });
    const image = carousel(page).getByRole('img', {
      name: 'New cafeteria - Open in Student Hall',
    });
    await expect(image.first()).toBeInViewport();
    await expect(image.first()).toHaveCSS('height', '320px');
    const caption = carousel(page)
      .getByRole('link')
      .first()
      .getByText('New cafeteria - Open in Student Hall');
    await expect(caption).toBeInViewport();
    await expect(caption).toHaveCSS('text-align', 'right');
    await expect(
      carousel(page).getByText('Library hours - Open all night').first(),
    ).not.toBeInViewport();

    await next(page).click();
    await expect(
      carousel(page)
        .getByRole('link', { name: /Registration & fees/ })
        .first(),
    ).toBeInViewport();
    await expect(image.first()).not.toBeInViewport();
  });

  test('reads a feed with entities and prefixes that it does not declare', async ({
    page,
    portal,
  }) => {
    portal.on('GET', '/news.rss', {
      body: `<rss version="2.0"><channel><item><title>Fees&nbsp;due</title><link>/fees</link>
        <dc:creator>Bursar</dc:creator><media:content url="/news/fees.jpg"/></item></channel></rss>`,
    });
    await portal.open({ html: feed({ slidesToShow: 2 }), bundle: 'content-carousel' });
    await expect(slide(page, 'Fees due')).toBeInViewport();
    await expect(carousel(page).locator('img[src="/news/fees.jpg"]')).toBeVisible();
  });

  test('says when the feed has no items', async ({ page, portal }) => {
    portal.on('GET', '/news.rss', { body: rss('') });
    await portal.open({ html: feed({ slidesToShow: 3 }), bundle: 'content-carousel' });
    await expect(carousel(page).getByText('no results found')).toBeVisible();
  });

  test('reads a protected feed as the current user', async ({ page, portal }) => {
    portal.on('GET', '/news.rss', { body: rss(REGISTRATION) });
    await portal.open({
      html: `<content-carousel type="authenticated-rss" source="/news.rss"
                slick-options='{"slidesToShow": 3}'></content-carousel>`,
      bundle: 'content-carousel',
    });
    await expect(slide(page, 'Registration & fees')).toBeInViewport();
    expect(portal.requestsTo('/news.rss')[0]!.headers()['authorization']).toBe(`Bearer ${TOKEN}`);
  });
});

test('content-carousel shows the elements of the page as slides', async ({
  page,
  portal,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  const slides = Array.from(
    { length: 4 },
    (_, index) => `<div class="slick-item">Slide text ${index + 1}</div>`,
  ).join('');
  await portal.open({
    html: `<section style="padding: 0 40px">
            <content-carousel type="passthrough"
                slick-options='{"slidesToShow": 2, "infinite": false, "arrows": true}'>${slides}</content-carousel>
        </section>`,
    bundle: 'content-carousel',
  });
  // The old build copies the elements into its shadow root, so the last match is the shown one
  const text = (number: number) => carousel(page).getByText(`Slide text ${number}`).last();
  await expect(text(1)).toBeInViewport();
  await expect(text(2)).toBeInViewport();
  await expect(text(3)).not.toBeInViewport();
  await next(page).click();
  await expect(text(3)).toBeInViewport();
  await expect(text(1)).not.toBeInViewport();
});

test('content-carousel leaves the arrow keys to a field in a slide', async ({ page, portal }) => {
  await portal.open({
    html: `<content-carousel type="passthrough" slick-options='{"slidesToShow": 1}'>
      <div class="slick-item"><input value="hello" aria-label="Name"></div>
      <div class="slick-item">Second</div></content-carousel>`,
    bundle: 'content-carousel',
  });
  const field = page.getByLabel('Name').last();
  await field.click();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  expect(await field.evaluate((input: HTMLInputElement) => input.selectionStart)).toBe(1);
  await expect(field).toBeInViewport();
});

test('content-carousel fits the page’s own slides to it', async ({ page, portal, isMobile }) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  await portal.open({
    html: `<section style="padding: 0 40px"><content-carousel type="passthrough" fit-to-container="true"
        slick-options='{"slidesToShow": 2, "initialSlide": 1, "infinite": false}'>
      <div class="slick-item">One</div>
      <div class="slick-item"><a href="/a"><img src="/icons/a.png" alt="Wide"></a></div>
      <div class="slick-item">Three</div></content-carousel></section>`,
    bundle: 'content-carousel',
  });
  const text = (content: string) => carousel(page).getByText(content, { exact: true }).last();
  await expect(text('Three')).toBeInViewport();
  await expect(text('One')).not.toBeInViewport();
  const image = await carousel(page).getByAltText('Wide').last().boundingBox();
  expect(image!.width).toBeGreaterThan(400);
});
