import type { Page } from '@playwright/test';
import { gate, REGISTRY } from './support/portal';
import { portlet, registry } from './support/registry';
import { axeViolations, expect, test } from './support/test';

const favorites = (slickOptions: object = {}, attributes = '') => `
    <section style="padding: 0 40px; background: #eee">
        <content-carousel type="portlet" source="${REGISTRY}" ${attributes}
            slick-options='${JSON.stringify({ slidesToShow: 3, dots: true, ...slickOptions })}'>
            <h2 slot="header">Favorites</h2>
            <p slot="empty">You don't have any favorites yet!</p>
        </content-carousel>
        <a href="/uPortal/p/after">After</a>
    </section>`;
const many = Array.from({ length: 7 }, (_, index) =>
  portlet(`app-${index + 1}`, `App number ${index + 1}`, { iconUrl: `/icons/${index + 1}.png` }),
);
const feed = (items: string) =>
  `<rss version="2.0"><channel><title>News</title>${items}</channel></rss>`;

const carousel = (page: Page) => page.locator('content-carousel');
const slide = (page: Page, number: number) =>
  carousel(page).getByRole('link', { name: `App number ${number}`, exact: true });
const button = (page: Page, name: string) => carousel(page).getByRole('button', { name });

test('content-carousel is accessible with many slides', async ({ page, portal }) => {
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites(), bundle: 'content-carousel' });
  await expect(slide(page, 1)).toBeInViewport();
  expect(await axeViolations(page, 'content-carousel')).toEqual([]);
  await expect(button(page, 'Slide 1 of 7')).toHaveAttribute('aria-current', 'true');
  await button(page, 'Next').click();
  await expect(button(page, 'Slide 2 of 7')).toHaveAttribute('aria-current', 'true');
  await expect(carousel(page).getByRole('status')).toHaveText('Slide 2 of 7');
  expect(await axeViolations(page, 'content-carousel')).toEqual([]);
});

test('content-carousel is accessible as a hero', async ({ page, portal }) => {
  portal.on('GET', '/news.rss', {
    body: feed(`<item><title>One</title><link>/one</link><description>First</description>
          <enclosure url="/one.jpg" type="image/jpeg"/></item>
        <item><title>Two</title><link>/two</link></item>`),
  });
  await portal.open({
    html: `<content-carousel type="rss" source="/news.rss" carousel-height="200px"
            fit-to-container="true"></content-carousel>`,
    bundle: 'content-carousel',
  });
  await expect(carousel(page).getByRole('link', { name: 'One - First' })).toBeInViewport();
  expect(await axeViolations(page, 'content-carousel')).toEqual([]);
});

test('content-carousel says that it is loading, then shows its empty slot', async ({
  page,
  portal,
}) => {
  const answer = gate();
  portal.on('GET', REGISTRY, async () => {
    await answer.opened;
    return { json: { registry: {} } };
  });
  await portal.open({ html: favorites(), bundle: 'content-carousel' });
  await expect(carousel(page).getByRole('status')).toHaveText('Loading…');
  await expect(page.getByText("You don't have any favorites yet!")).toBeHidden();
  expect(await axeViolations(page, 'content-carousel')).toEqual([]);
  answer.open();
  await expect(page.getByText("You don't have any favorites yet!")).toBeVisible();
  expect(await axeViolations(page, 'content-carousel')).toEqual([]);
});

test('content-carousel takes its heading and empty text from attributes', async ({
  page,
  portal,
}) => {
  // As the portal's Web Component portlets place it, which have no content for the slots
  portal.on('GET', REGISTRY, { json: { registry: {} } });
  await portal.open({
    html: `<content-carousel type="portlet" source="${REGISTRY}" heading="Favorites" heading-level="2"
        empty-text="You don't have any favorites yet!"></content-carousel>`,
    bundle: 'content-carousel',
  });
  await expect(carousel(page).getByRole('heading', { name: 'Favorites', level: 2 })).toBeVisible();
  await expect(carousel(page).getByText("You don't have any favorites yet!")).toBeVisible();
  expect(await axeViolations(page, 'content-carousel')).toEqual([]);
});

test('content-carousel prefers the slots to the attributes', async ({ page, portal }) => {
  portal.on('GET', REGISTRY, { json: { registry: {} } });
  await portal.open({
    html: favorites({}, 'heading="Attribute" empty-text="Attribute"'),
    bundle: 'content-carousel',
  });
  await expect(page.getByText("You don't have any favorites yet!")).toBeVisible();
  for (const text of await carousel(page).getByText('Attribute').all()) {
    await expect(text).toBeHidden();
  }
});

test('content-carousel can try again after a failure', async ({ page, portal }) => {
  portal.on('GET', REGISTRY, { status: 500 });
  await portal.open({ html: favorites(), bundle: 'content-carousel' });
  await expect(carousel(page).getByRole('alert')).toContainText(
    'This content could not be loaded.',
  );
  // A failure does not say that the user has no favorites
  await expect(page.getByText("You don't have any favorites yet!")).toBeHidden();
  expect(await axeViolations(page, 'content-carousel')).toEqual([]);
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await button(page, 'Try again').click();
  await expect(slide(page, 1)).toBeInViewport();
});

test('content-carousel brings the slide with the focus into view', async ({
  page,
  portal,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  test.skip(browserName === 'webkit', 'Safari leaves links out of the tab order by default');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites(), bundle: 'content-carousel' });
  await slide(page, 3).focus();
  await page.keyboard.press('Tab');
  await expect(slide(page, 4)).toBeFocused();
  await expect(slide(page, 4)).toBeInViewport({ ratio: 1 });

  // One stop for each slide, though its picture is a link as well
  await slide(page, 1).focus();
  await page.keyboard.press('Tab');
  await expect(slide(page, 2)).toBeFocused();
});

test('content-carousel moves with the arrow keys', async ({ page, portal, isMobile }) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites(), bundle: 'content-carousel' });
  await carousel(page).getByRole('group', { name: 'Slides' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(slide(page, 5)).toBeInViewport({ ratio: 1 });
  await expect(slide(page, 2)).not.toBeInViewport();
  await page.keyboard.press('ArrowLeft');
  await expect(slide(page, 2)).toBeInViewport({ ratio: 1 });
});

test('content-carousel runs from right to left', async ({ page, portal, isMobile }) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: `<div dir="rtl">${favorites()}</div>`, bundle: 'content-carousel' });
  await expect(slide(page, 3)).toBeInViewport({ ratio: 1 });
  const [first, second] = [await slide(page, 1).boundingBox(), await slide(page, 2).boundingBox()];
  expect(first!.x).toBeGreaterThan(second!.x);
  await button(page, 'Next').click();
  await expect(slide(page, 4)).toBeInViewport({ ratio: 1 });
  await expect(slide(page, 1)).not.toBeInViewport();
  await button(page, 'Previous').click();
  await expect(slide(page, 1)).toBeInViewport({ ratio: 1 });
});

test('content-carousel scrolls slidesToScroll slides at a time', async ({
  page,
  portal,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites({ slidesToScroll: 3 }), bundle: 'content-carousel' });
  await expect(carousel(page).locator('.slick-dots button')).toHaveCount(3);
  await button(page, 'Next').click();
  await expect(slide(page, 6)).toBeInViewport({ ratio: 1 });
  await expect(slide(page, 3)).not.toBeInViewport();
});

test('content-carousel does not animate when the user wants less motion', async ({
  page,
  portal,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({
    html: favorites({ autoplay: true, autoplaySpeed: 1000 }),
    bundle: 'content-carousel',
  });
  await expect(slide(page, 1)).toBeInViewport();
  const moved = await carousel(page).evaluate((element) => {
    const root = element.shadowRoot!;
    const list = root.querySelector('.slick-list')!;
    root.querySelector<HTMLElement>('.slick-next')!.click();
    return list.scrollLeft;
  });
  expect(moved).toBeGreaterThan(100);
  // The slides do not start to move by themselves either
  await page.waitForTimeout(1500);
  expect(
    await carousel(page).evaluate(
      (element) => element.shadowRoot!.querySelector('.slick-list')!.scrollLeft,
    ),
  ).toBe(moved);
});

test('content-carousel plays by itself until the user pauses it', async ({ page, portal }) => {
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({
    html: favorites({ autoplay: true, autoplaySpeed: 1000 }),
    bundle: 'content-carousel',
  });
  await expect(button(page, 'Slide 2 of 7')).toHaveAttribute('aria-current', 'true');
  expect(await axeViolations(page, 'content-carousel')).toEqual([]);
  await button(page, 'Pause the slides').click();
  await page.getByRole('link', { name: 'After' }).focus();
  await page.mouse.move(0, 0);
  const current = carousel(page).locator('.slick-dots button[aria-current="true"]');
  const paused = await current.getAttribute('aria-label');
  await page.waitForTimeout(1500);
  await expect(current).toHaveAttribute('aria-label', paused!);
  await expect(button(page, 'Play the slides')).toBeVisible();
});

test('content-carousel shows a description with markup as text', async ({ page, portal }) => {
  portal.on('GET', '/news.rss', {
    body: feed(`<item><title>Fees &amp; dates</title><link>/fees</link>
        <description>&lt;p&gt;Pay &lt;b&gt;by Friday&lt;/b&gt;.&lt;/p&gt;&lt;p&gt;Questions &amp;amp; answers&lt;/p&gt;</description></item>`),
  });
  await portal.open({
    html: `<content-carousel type="rss" source="/news.rss" slick-options='{"slidesToShow": 2}'></content-carousel>`,
    bundle: 'content-carousel',
  });
  const description = carousel(page).locator('.slick-item-description');
  await expect(description).toHaveText('Pay by Friday. Questions & answers');
  await expect(description.locator('*')).toHaveCount(0);
});

test('content-carousel starts at initialSlide', async ({ page, portal, isMobile }) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites({ initialSlide: 2 }), bundle: 'content-carousel' });
  await expect(slide(page, 5)).toBeInViewport({ ratio: 1 });
  await expect(slide(page, 2)).not.toBeInViewport();
});

test('content-carousel styles the page’s own cards', async ({ page, portal }) => {
  await portal.open({
    html: `<content-carousel type="passthrough" slick-options='{"slidesToShow": 2}'>
        <div class="slick-item has-image has-title"><img class="slick-image" src="/a.png" alt="">
          <span class="slick-title">Own card</span></div>
        <div class="slick-item">Second</div>
      </content-carousel>`,
    css: ':root { --cc-title-bgcolor: rgb(1, 2, 3); --cc-title-fg-color: white }',
    bundle: 'content-carousel',
  });
  await expect(page.getByText('Own card')).toHaveCSS('background-color', 'rgb(1, 2, 3)');
  await expect(page.locator('.slick-image')).toHaveCSS('height', '160px');
  await expect(button(page, 'Next')).toHaveCount(0);
});

test('content-carousel takes the focus along when the arrow keys move its slides', async ({
  page,
  portal,
}) => {
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites(), bundle: 'content-carousel' });
  await slide(page, 1).focus();
  await page.keyboard.press('ArrowRight');
  await expect(slide(page, 2)).toBeFocused();
  await expect(slide(page, 2)).toBeInViewport({ ratio: 1 });
});

test('content-carousel keeps the focus when the user tries again', async ({ page, portal }) => {
  portal.on('GET', REGISTRY, { status: 500 });
  await portal.open({ html: favorites(), bundle: 'content-carousel' });
  await button(page, 'Try again').focus();
  await page.keyboard.press('Enter');
  await expect(carousel(page).locator('.slick-container')).toBeFocused();
  await expect(button(page, 'Try again')).toBeVisible();
});

test('content-carousel starts right after it was hidden', async ({ page, portal, isMobile }) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({
    html: `<div id="tab" hidden>${favorites({ initialSlide: 2 })}</div>`,
    bundle: 'content-carousel',
  });
  await expect(slide(page, 1)).toHaveCount(0);
  await expect.poll(() => portal.requestsTo(REGISTRY).length).toBe(1);
  await page.locator('#tab').evaluate((tab) => {
    tab.removeAttribute('hidden');
  });
  await expect(button(page, 'Slide 3 of 7')).toHaveAttribute('aria-current', 'true');
  await expect(slide(page, 5)).toBeInViewport({ ratio: 1 });
  await expect(slide(page, 2)).not.toBeInViewport();
});

test('content-carousel counts the slides of the page as they come and go', async ({
  page,
  portal,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  await portal.open({
    html: `<content-carousel type="passthrough" slick-options='{"slidesToShow": 2, "dots": true}'>
      <style>.x { color: red }</style><div class="slick-item">One</div><div class="slick-item">Two<br>lines</div>
      <div hidden>Never</div><div class="slick-item">Three</div></content-carousel>`,
    bundle: 'content-carousel',
  });
  await expect(button(page, 'Slide 1 of 3')).toBeVisible();
  const heights = await page
    .locator('content-carousel > .slick-item')
    .evaluateAll((slides) => slides.map((element) => (element as HTMLElement).offsetHeight));
  expect(new Set(heights).size).toBe(1);
  await carousel(page).evaluate((element) => {
    element.replaceChildren();
  });
  await expect(carousel(page).getByRole('button')).toHaveCount(0);
});

test('content-carousel can be scrolled with a mouse when it has no buttons', async ({
  page,
  portal,
  browserName,
}) => {
  test.skip(browserName === 'firefox', 'Playwright hides the scrollbars of Firefox');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({
    html: favorites({ arrows: false, dots: false }),
    bundle: 'content-carousel',
  });
  await expect(slide(page, 1)).toBeInViewport();
  await expect(carousel(page).locator('.slick-list')).toHaveCSS('scrollbar-width', 'thin');
});

test('content-carousel waits while the pointer is on it', async ({ page, portal, isMobile }) => {
  test.skip(isMobile, 'a phone has no pointer');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({
    html: favorites({ autoplay: true, autoplaySpeed: 2000 }),
    bundle: 'content-carousel',
  });
  await expect(slide(page, 1)).toBeAttached();
  await carousel(page).locator('.slick-list').hover();
  // It can have moved before the pointer came
  await page.waitForTimeout(1000);
  const waiting = await current(page);
  await page.waitForTimeout(3000);
  expect(await current(page)).toBe(waiting);
  await page.mouse.move(0, 600);
  await expect.poll(() => current(page)).not.toBe(waiting);
});

test('content-carousel goes around in circles, forward and back', async ({ page, portal }) => {
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites({ slidesToShow: 2 }), bundle: 'content-carousel' });
  await expect(slide(page, 1)).toBeInViewport({ ratio: 1 });
  // More clicks than one row has slides, faster than the slides move
  for (let click = 0; click < 9; click++) {
    await button(page, 'Next').click();
  }
  await expect(button(page, 'Slide 3 of 7')).toHaveAttribute('aria-current', 'true');
  await expect(slide(page, 3)).toBeInViewport({ ratio: 1 });
  await expect(slide(page, 4)).toBeInViewport({ ratio: 1 });
  for (let click = 0; click < 5; click++) {
    await button(page, 'Previous').click();
  }
  await expect(slide(page, 5)).toBeInViewport({ ratio: 1 });
  await expect(slide(page, 6)).toBeInViewport({ ratio: 1 });
  // Each slide is there once for a screen reader
  await expect(
    carousel(page).getByRole('listitem').filter({ hasText: 'App number 5' }),
  ).toHaveCount(1);
});

test('content-carousel goes around without moving when the user wants less motion', async ({
  page,
  portal,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites({ slidesToShow: 2 }), bundle: 'content-carousel' });
  await expect(slide(page, 1)).toBeInViewport({ ratio: 1 });
  const at = await carousel(page).evaluate((element) => {
    const root = element.shadowRoot!;
    root.querySelector<HTMLElement>('.slick-prev')!.click();
    const list = root.querySelector('.slick-list')!.getBoundingClientRect();
    const last = [...root.querySelectorAll('.slick-slide')].at(-1)!.getBoundingClientRect();
    return last.left - list.left;
  });
  expect(at).toBeGreaterThanOrEqual(0);
  expect(at).toBeLessThan(20);
});

test('content-carousel follows a finger, around the end', async ({
  page,
  portal,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'only Chromium can play a swipe');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites({ slidesToShow: 2 }), bundle: 'content-carousel' });
  await expect(slide(page, 1)).toBeInViewport({ ratio: 1 });
  const box = (await carousel(page).locator('.slick-list').boundingBox())!;
  const session = await page.context().newCDPSession(page);
  const swipe = async (distance: number) => {
    const y = box.y + 60;
    const from = box.x + box.width / 2 - distance / 2;
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x === undefined ? [] : [{ x, y }],
      });
    await touch('touchStart', from);
    for (let step = 1; step <= 10; step++) {
      await touch('touchMove', from + (distance * step) / 10);
      await page.waitForTimeout(16);
    }
    // Still for a moment, so that the row is not thrown
    await page.waitForTimeout(150);
    await touch('touchEnd');
  };
  await swipe(-box.width / 2);
  await expect(button(page, 'Slide 2 of 7')).toHaveAttribute('aria-current', 'true');
  await swipe(box.width / 2);
  await expect(button(page, 'Slide 1 of 7')).toHaveAttribute('aria-current', 'true');
  await swipe(box.width / 2);
  await expect(button(page, 'Slide 7 of 7')).toHaveAttribute('aria-current', 'true');
  await expect(slide(page, 7)).toBeInViewport({ ratio: 1 });
  await expect(slide(page, 1)).toBeInViewport({ ratio: 1 });
});

test('content-carousel can keep the mouse from dragging it', async ({ page, portal, isMobile }) => {
  test.skip(isMobile, 'a phone has no mouse');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites({ draggable: false }), bundle: 'content-carousel' });
  await expect(slide(page, 1)).toBeInViewport({ ratio: 1 });
  const box = (await carousel(page).locator('.slick-list').boundingBox())!;
  await page.mouse.move(box.x + 500, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 200, { steps: 5 });
  await page.mouse.up();
  await expect(slide(page, 1)).toBeInViewport({ ratio: 1 });
});

test('content-carousel stays with its slide when the window changes', async ({
  page,
  portal,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites(), bundle: 'content-carousel' });
  await expect(slide(page, 1)).toBeInViewport();
  await button(page, 'Previous').click();
  await expect(slide(page, 7)).toBeInViewport({ ratio: 1 });
  for (const width of [700, 420, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(slide(page, 7)).toBeInViewport({ ratio: 0.95 });
    await expect(button(page, 'Slide 7 of 7')).toHaveAttribute('aria-current', 'true');
  }
});

/** Six slides of the page itself, 200 pixels high. */
const own = (style = '', options: object = {}) => `<style>.own { height: 200px; ${style} }</style>
  <content-carousel type="passthrough" slick-options='${JSON.stringify({ slidesToShow: 3, dots: true, ...options })}'>${[
    1, 2, 3, 4, 5, 6,
  ]
    .map((number) => `<div class="own" id="own-${number}">Own ${number} <button>B</button></div>`)
    .join('')}</content-carousel>`;
const current = (page: Page) =>
  carousel(page).locator('.slick-dots button[aria-current="true"]').getAttribute('aria-label');
/** Where a slide starts, from the start of the row, with its margin. */
const startOf = (page: Page, number: number) =>
  carousel(page).evaluate((element, id) => {
    const list = element.shadowRoot!.querySelector('.slick-list')!.getBoundingClientRect();
    return document.querySelector(id)!.getBoundingClientRect().left - list.left;
  }, `#own-${number}`);

test('content-carousel keeps its slide while the window is resized fast', async ({
  page,
  portal,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  for (const infinite of [true, false]) {
    await portal.open({ html: favorites({ infinite, dots: true }), bundle: 'content-carousel' });
    await expect(slide(page, 1)).toBeInViewport();
    await carousel(page).locator('.slick-dots button').nth(3).click();
    await expect.poll(() => current(page)).toBe('Slide 4 of 7');
    await expect(slide(page, 4)).toBeInViewport({ ratio: 1 });
    for (const width of [900, 700, 1100, 1280]) {
      await page.setViewportSize({ width, height: 720 });
    }
    await page.waitForTimeout(400);
    expect(await current(page)).toBe('Slide 4 of 7');
    await expect(slide(page, 4)).toBeInViewport({ ratio: 1 });
    await expect(slide(page, 3)).not.toBeInViewport();
  }
});

test('content-carousel counts each press of an arrow key on a link', async ({
  page,
  portal,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites(), bundle: 'content-carousel' });
  await slide(page, 1).focus();
  for (let press = 0; press < 4; press++) {
    await page.keyboard.press('ArrowRight', { delay: 20 });
  }
  await expect(slide(page, 5)).toBeFocused();
  await expect.poll(() => current(page)).toBe('Slide 5 of 7');
  await expect(slide(page, 5)).toBeInViewport({ ratio: 1 });
});

test('content-carousel loops slides that have a transition or are scaled', async ({
  page,
  portal,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  for (const [style, scale] of [
    ['transition: all 0.3s', 1],
    ['', 1.5],
    ['', 0.8],
  ] as const) {
    await portal.open({
      html: `<div style="zoom: ${scale}; width: 900px">${own(style)}</div>`,
      bundle: 'content-carousel',
    });
    await expect.poll(() => current(page)).toBe('Slide 1 of 6');
    expect(Math.abs((await startOf(page, 1)) - 10 * scale)).toBeLessThan(3);
    await button(page, 'Previous').click();
    await expect.poll(() => current(page)).toBe('Slide 6 of 6');
    await expect.poll(async () => Math.abs((await startOf(page, 6)) - 10 * scale)).toBeLessThan(3);
    expect(await startOf(page, 1)).toBeGreaterThan(await startOf(page, 6));
  }
});

test('content-carousel gives a slide back as it was', async ({ page, portal, isMobile }) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  await portal.open({
    html: `${own('transition: all 0.1s')}<div id="elsewhere"></div>`,
    bundle: 'content-carousel',
  });
  await expect.poll(() => current(page)).toBe('Slide 1 of 6');
  await page.evaluate(() => {
    document.querySelector('#elsewhere')!.append(document.querySelector('#own-2')!);
  });
  await expect.poll(() => page.locator('#own-2').evaluate((moved) => moved.style.cssText)).toBe('');
  await expect(button(page, 'Slide 1 of 5')).toBeVisible();
});

test('content-carousel waits for the slide to start at', async ({ page, portal, isMobile }) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  await portal.open({
    html: `<content-carousel type="passthrough"
      slick-options='{"slidesToShow": 2, "dots": true, "initialSlide": 2}'></content-carousel>`,
    bundle: 'content-carousel',
  });
  await carousel(page).evaluate(async (element) => {
    for (let number = 1; number <= 6; number++) {
      const added = document.createElement('div');
      added.textContent = `Own ${number}`;
      element.append(added);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
  });
  await expect.poll(() => current(page)).toBe('Slide 3 of 6');
});

test('content-carousel leaves the mouse to controls in a slide, and lets go of it', async ({
  page,
  portal,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone has no mouse');
  await portal.open({ html: own(), bundle: 'content-carousel' });
  await expect.poll(() => current(page)).toBe('Slide 1 of 6');
  const list = (await carousel(page).locator('.slick-list').boundingBox())!;
  const drag = async (x: number, y: number, to: { x: number; y: number }) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
  };
  const control = (await page.locator('#own-2 button').boundingBox())!;
  await drag(control.x + 5, control.y + 5, { x: control.x - 300, y: control.y + 5 });
  expect(await startOf(page, 1)).toBeCloseTo(10, 0);

  // Released outside of the carousel, it does not follow the mouse any more
  await drag(list.x + 700, list.y + 150, { x: list.x + 400, y: 700 });
  await expect.poll(() => current(page)).toBe('Slide 2 of 6');
  await expect.poll(async () => Math.round(await startOf(page, 2))).toBe(10);
  await page.mouse.move(list.x + 100, list.y + 150);
  await page.mouse.move(list.x + 600, list.y + 150, { steps: 5 });
  expect(Math.round(await startOf(page, 2))).toBe(10);
});

test('content-carousel works in a browser that does not tell when a scroll ends', async ({
  page,
  portal,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  await page.addInitScript(() => {
    for (const prototype of [
      Element.prototype,
      HTMLElement.prototype,
      Document.prototype,
      Window.prototype,
    ]) {
      Reflect.deleteProperty(prototype, 'onscrollend');
    }
    globalThis.addEventListener(
      'scrollend',
      (event) => {
        event.stopImmediatePropagation();
      },
      { capture: true },
    );
  });
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({ html: favorites(), bundle: 'content-carousel' });
  await expect(slide(page, 1)).toBeInViewport();
  for (let click = 0; click < 9; click++) {
    await button(page, 'Next').click();
  }
  await expect.poll(() => current(page)).toBe('Slide 3 of 7');
  await expect(slide(page, 3)).toBeInViewport({ ratio: 1 });
  await expect(slide(page, 5)).toBeInViewport({ ratio: 1 });
});

test('content-carousel keeps its place while it is hidden', async ({ page, portal, isMobile }) => {
  test.skip(isMobile, 'a phone shows fewer slides');
  portal.on('GET', REGISTRY, { json: registry({ Apps: many }) });
  await portal.open({
    html: `<div id="tab">${favorites()}</div>`,
    bundle: 'content-carousel',
  });
  await expect(slide(page, 1)).toBeInViewport();
  await button(page, 'Next').click();
  await expect(slide(page, 4)).toBeInViewport({ ratio: 1 });
  await page.locator('#tab').evaluate((tab) => {
    tab.style.display = 'none';
  });
  await page.waitForTimeout(200);
  await page.locator('#tab').evaluate((tab) => {
    tab.style.display = '';
  });
  await expect(slide(page, 4)).toBeInViewport({ ratio: 1 });
  await expect(slide(page, 1)).not.toBeInViewport();
  await expect.poll(() => current(page)).toBe('Slide 2 of 7');
});

test('content-carousel does not distort a hero, and marks its dot with forced colors', async ({
  page,
  portal,
  browserName,
}) => {
  portal.on('GET', '/news.rss', {
    body: feed(
      '<item><title>One</title><enclosure url="/1.jpg" type="image/jpeg"/></item>'.repeat(2),
    ),
  });
  await portal.open({
    html: `<content-carousel type="rss" source="/news.rss" carousel-height="200px"
      slick-options='{"dots": true}'></content-carousel>`,
    bundle: 'content-carousel',
  });
  await expect(carousel(page).getByRole('img').first()).toHaveCSS('object-fit', 'cover');
  test.skip(browserName === 'webkit', 'Safari has no forced colors');
  await page.emulateMedia({ forcedColors: 'active' });
  const colors = await carousel(page)
    .locator('.slick-dots button')
    .evaluateAll((dots) => dots.map((dot) => getComputedStyle(dot, '::before').backgroundColor));
  expect(new Set(colors).size).toBe(2);
});

test('content-carousel goes back to a default that a script takes away', async ({
  page,
  portal,
}) => {
  portal.on('GET', REGISTRY, { json: { registry: {} } });
  await portal.open({ html: favorites({}, 'heading="A"'), bundle: 'content-carousel' });
  await expect(page.getByText("You don't have any favorites yet!")).toBeVisible();
  const height = await carousel(page).evaluate(async (element) => {
    Object.assign(element, { carouselHeight: undefined, slickOptions: null });
    await (element as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete;
    return (element as HTMLElement & { carouselHeight: string }).carouselHeight;
  });
  expect(height).toBe('auto');
});
