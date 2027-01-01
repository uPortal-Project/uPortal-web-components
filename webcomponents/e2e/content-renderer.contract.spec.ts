import type { Page } from '@playwright/test';
import { TOKEN, USER_INFO } from './support/portal';
import { TEMPLATE_CONTEXT, TEMPLATES } from './support/templates';
import { expect, test } from './support/test';

const PORTLET = '/uPortal/api/v4-3/portlet/news.html';
const portlet = (page: Page) => page.locator('content-portlet-renderer');

test.describe('content-portlet-renderer', () => {
  test('shows the markup of a portlet, read as the current user', async ({ page, portal }) => {
    portal.on('GET', PORTLET, {
      contentType: 'text/html',
      body: `<h2 class="title">News</h2><ul><li>One &amp; two</li></ul>
        <table><tr><td>Cell</td></tr></table><img src="/icons/news.png" alt="Campus">
        <a href="/uPortal/p/news">More</a>`,
    });
    await portal.open({
      html: `<content-portlet-renderer portlet-html-url="${PORTLET}"></content-portlet-renderer>`,
      bundle: 'content',
    });
    await expect(portlet(page).getByRole('heading', { name: 'News' })).toHaveClass('title');
    await expect(portlet(page).getByRole('listitem')).toHaveText('One & two');
    await expect(portlet(page).getByRole('cell')).toHaveText('Cell');
    await expect(portlet(page).getByRole('img', { name: 'Campus' })).toBeVisible();
    expect(portal.requestsTo(PORTLET)[0]!.headers()['authorization']).toBe(`Bearer ${TOKEN}`);
    await portlet(page).getByRole('link', { name: 'More' }).click();
    await expect(page).toHaveURL('/uPortal/p/news');
  });

  test('sends no ID token in debug mode', async ({ page, portal }) => {
    portal.on('GET', '/news.html', { contentType: 'text/html', body: '<p>News</p>' });
    await portal.open({
      html: '<content-portlet-renderer debug="true" portlet-html-url="/news.html"></content-portlet-renderer>',
      bundle: 'content',
    });
    await expect(portlet(page).getByText('News')).toBeVisible();
    expect(portal.requestsTo(USER_INFO)).toHaveLength(0);
  });

  test('follows an address that the page changes', async ({ page, portal }) => {
    portal
      .on('GET', PORTLET, { contentType: 'text/html', body: '<p>News</p>' })
      .on('GET', '/other.html', { contentType: 'text/html', body: '<p>Other</p>' });
    await portal.open({
      html: `<content-portlet-renderer portlet-html-url="${PORTLET}"></content-portlet-renderer>`,
      bundle: 'content',
    });
    await expect(portlet(page).getByText('News')).toBeVisible();
    await portlet(page).evaluate((element) => {
      element.setAttribute('portlet-html-url', '/other.html');
    });
    await expect(portlet(page).getByText('Other')).toBeVisible();
    await expect(portlet(page).getByText('News')).toHaveCount(0);
  });
});

const TEMPLATE = `{{! a comment }}<h2>{{config.heading}}</h2>
  {{#if content.items}}<ol>
    {{#each content.items as |item index|}}
      <li class="{{#if @first}}first{{/if}}">{{index}}: {{item.name}} ({{../config.unit}})</li>
    {{else}}<li>none</li>{{/each}}
  </ol>{{else}}<p>Nothing for {{@root.[$root].tabContext}}</p>{{/if}}
  {{#with config.owner}}<p>By {{name}}{{#unless active}}, retired{{/unless}}</p>{{/with}}
  <p>{{lookup config.labels 'b'}} {{{config.markup}}} {{config.markup}}</p>`;
const CONFIG = {
  heading: 'My <items>',
  unit: 'each',
  owner: { name: 'Sam', active: false },
  labels: { a: 'Label A', b: 'Label B' },
  markup: '<strong>Bold</strong>',
  launchText: 'Launch it',
  links: [
    { title: 'Map', href: '/uPortal/p/map', target: '_self' },
    { title: 'Mail', href: 'https://mail.example.edu/', target: '_blank' },
  ],
};

test.describe('content-widget-renderer', () => {
  const widget = (page: Page) => page.locator('content-widget-renderer');
  /** A page gives the settings as a property. */
  const configure = (page: Page, config: object) =>
    widget(page).evaluate((element, value) => {
      Object.assign(element, { config: value });
    }, config);
  const html = (attributes: string, template = TEMPLATE) =>
    `<script>document.addEventListener('DOMContentLoaded', () => {
        const element = document.querySelector('content-widget-renderer');
        element.config = ${JSON.stringify(CONFIG).replaceAll('</', '<\\/')};
        element.setAttribute('template', ${JSON.stringify(template).replaceAll('</', '<\\/')});
      });</script>
      <content-widget-renderer ${attributes} template=" "></content-widget-renderer>`;

  test('fills a Handlebars template with its settings and data', async ({ page, portal }) => {
    portal.on('GET', '/items.json', { json: { items: [{ name: 'One' }, { name: '<Two>' }] } });
    await portal.open({ html: html('url="/items.json" type="home"'), bundle: 'content' });
    await expect(widget(page).getByRole('heading')).toHaveText('My <items>');
    await expect(widget(page).getByRole('listitem')).toHaveText([
      '0: One (each)',
      '1: <Two> (each)',
    ]);
    await expect(widget(page).getByRole('listitem').first()).toHaveClass('first');
    await expect(widget(page).getByText('By Sam, retired')).toBeVisible();
    await expect(widget(page).getByText('Label B')).toHaveText(
      'Label B Bold <strong>Bold</strong>',
    );
    await expect(widget(page).locator('strong')).toHaveText('Bold');
    expect(portal.requestsTo('/items.json')[0]!.headers()['authorization']).toBe(`Bearer ${TOKEN}`);
  });

  test('has the links of its settings', async ({ page, portal }) => {
    await portal.open({ html: html('type="home"'), bundle: 'content' });
    await expect(widget(page).getByText('Nothing for home')).toBeVisible();
    const map = widget(page).getByRole('link', { name: 'Launch Map' });
    await expect(map).toHaveText('Launch it');
    await expect(map).toHaveAttribute('href', '/uPortal/p/map');
    await expect(widget(page).getByRole('link', { name: 'Launch Mail' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(portal.requestsTo(USER_INFO)).toHaveLength(0);
    await configure(page, { ...CONFIG, heading: 'New', links: [] });
    await expect(widget(page).getByRole('heading')).toHaveText('New');
    await expect(widget(page).getByRole('link')).toHaveCount(0);
  });

  test('makes of each template what Handlebars 4.7.7 does', async ({ page, portal }) => {
    await portal.open({ html: html('type="home"', 'ready'), bundle: 'content' });
    await expect(widget(page).getByText('ready', { exact: true })).toBeVisible();
    await configure(page, TEMPLATE_CONTEXT.config);
    const made: (readonly [string, string])[] = [];
    for (const [template] of TEMPLATES) {
      made.push([
        template,
        await widget(page).evaluate(async (element, value) => {
          element.setAttribute('template', value);
          await new Promise((resolve) => setTimeout(resolve, 20));
          return element.shadowRoot!.querySelector('.widget > div')!.innerHTML;
        }, template),
      ]);
    }
    expect(made).toEqual(TEMPLATES);
  });
});
