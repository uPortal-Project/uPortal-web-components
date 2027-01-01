import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { userEvent } from 'vite-plus/test/browser';
import { axeViolations } from '../../test-support/axe';
import { FetchStub, json } from '../../test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../test-support/fixture';
import type { SidebarNav } from './sidebar-nav';
import './sidebar-nav';

const topic = (title: string, ...links: unknown[]) => ({ title, links });
let server: FetchStub;

beforeEach(() => {
  server = new FetchStub().on(
    'GET',
    '/links.json',
    json({
      topics: [
        topic(
          'Students',
          { title: 'Grades', url: '/grades' },
          { title: 'Library', url: '/library' },
        ),
        topic('Staff', { title: 'Payroll', url: '/payroll' }),
      ],
    }),
  );
});
afterEach(cleanupFixtures);

const mount = (attributes = 'link-data-url="/links.json"') =>
  fixture<SidebarNav>(`<sidebar-nav ${attributes}></sidebar-nav>`);
const all = (element: SidebarNav, selector: string) => [
  ...element.renderRoot.querySelectorAll<HTMLElement>(selector),
];
const titles = (element: SidebarNav) =>
  all(element, '.header').map(({ textContent }) => textContent.trim());
const loaded = async (element: SidebarNav, count = 2) => {
  await vi.waitFor(() => {
    expect(all(element, '.header')).toHaveLength(count);
  });
};

describe('sidebar-nav', () => {
  it('keeps the links of a closed topic from the keyboard', async () => {
    const element = await mount();
    await loaded(element);
    const focused = () => element.shadowRoot!.activeElement?.textContent.trim();
    all(element, '.header')[0]!.focus();
    await userEvent.keyboard('{Tab}');
    expect(focused()).toBe('Staff');
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}{Enter}');
    expect(all(element, '.header')[0]!.ariaExpanded).toBe('true');
    await userEvent.keyboard('{Tab}');
    expect(focused()).toBe('Grades');
    expect(await axeViolations(element)).toEqual([]);
  });

  it('shows titles as text, and no address that a link may not have', async () => {
    server.on(
      'GET',
      '/links.json',
      json({
        topics: [
          topic(
            '<b>Bold</b>',
            { title: 'Bad', url: 'javascript:alert(1)' },
            { url: '/untitled' },
            5,
          ),
          { title: 2024 },
          {},
          null,
        ],
      }),
    );
    const element = await mount();
    await loaded(element, 3);
    expect(titles(element)).toEqual(['<b>Bold</b>', '2024', 'Links']);
    expect(all(element, 'a').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Bad', null],
      ['/untitled', '/untitled'],
    ]);
  });

  it('has a name of its own, for a page with two', async () => {
    const element = await mount('link-data-url="/links.json" label="Staff links"');
    expect(all(element, 'nav')[0]!.ariaLabel).toBe('Staff links');
  });

  it('says that there is nothing', async () => {
    server.on('GET', '/links.json', json({}));
    const element = await mount();
    await vi.waitFor(() => {
      expect(all(element, '[role=status]')[0]!.textContent).toBe('There are no links here.');
    });
  });

  it('can try again after a failure', async () => {
    server.on('GET', '/links.json', json([]));
    const element = await mount();
    await vi.waitFor(() => {
      expect(all(element, '[role=alert]')).toHaveLength(1);
    });
    expect(await axeViolations(element)).toEqual([]);
    server.on('GET', '/links.json', json({ topics: [topic('Back')] }));
    all(element, '.retry')[0]!.click();
    await loaded(element, 1);
    expect(element.shadowRoot!.activeElement?.tagName).toBe('NAV');
  });

  it('follows an address that the page changes, with its topics closed', async () => {
    const element = await mount();
    await loaded(element);
    all(element, '.header')[0]!.click();
    server.on('GET', '/other.json', json({ topics: [topic('Other')] }));
    element.linkDataUrl = '/other.json';
    await loaded(element, 1);
    expect(titles(element)).toEqual(['Other']);
    expect(all(element, '.header')[0]!.ariaExpanded).toBe('false');
  });

  it('is empty without an address, and says so in the console', async () => {
    const logged = vi.spyOn(console, 'error').mockReturnValue();
    const element = await mount('');
    expect(element.renderRoot.childElementCount).toBe(0);
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });
});
