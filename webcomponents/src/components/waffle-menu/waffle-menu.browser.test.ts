import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { userEvent } from 'vite-plus/test/browser';
import { axeViolations } from '../../test-support/axe';
import { FetchStub, json, text } from '../../test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../test-support/fixture';
import { registryOf } from '../../test-support/registry-data';
import type { WaffleMenu } from './waffle-menu';
import './waffle-menu';

const REGISTRY = '/uPortal/api/v4-3/dlm/portletRegistry.json';
let server: FetchStub;

beforeEach(() => {
  server = new FetchStub()
    .on('GET', '/uPortal/api/v5-1/userinfo', text('token'))
    .on('GET', REGISTRY, json(registryOf({ fname: 'map', title: 'Campus Map' })));
});
afterEach(cleanupFixtures);

const mount = (attributes = '') =>
  fixture<WaffleMenu>(`<waffle-menu style="width: 300px" ${attributes}></waffle-menu>`);
const find = (element: WaffleMenu, selector: string) =>
  element.renderRoot.querySelector<HTMLElement>(selector);
async function open(element: WaffleMenu) {
  await userEvent.click(find(element, '.waffle-trigger')!);
  await element.updateComplete;
}

describe('waffle-menu', () => {
  it('shows its entries after the portal answers', async () => {
    const element = await mount('truncate-length="3"');
    await open(element);
    await vi.waitFor(() => {
      expect(find(element, 'a')?.textContent.trim()).toBe('Camp...');
    });
    expect(find(element, 'a')?.title).toBe('Campus Map');
    expect(find(element, '.status')?.offsetHeight).toBe(0);
    expect(await axeViolations(element)).toEqual([]);
  });

  it('renders a header and a footer only when the page gives them', async () => {
    const element = await mount();
    await open(element);
    expect(find(element, '.waffle-dropdown-header')).toBeNull();
    const footer = document.createElement('p');
    footer.slot = 'footer';
    element.append(footer);
    await open(element);
    await open(element);
    expect(find(element, '.waffle-dropdown-footer')).not.toBeNull();
  });

  it.each([
    [500, 'This content could not be loaded.'],
    [401, 'Sign in to see this content.'],
  ])('explains a %s and tries again', async (status, message) => {
    server.on('GET', REGISTRY, text('', status));
    const element = await mount();
    await open(element);
    await vi.waitFor(() => {
      expect(find(element, '[role=alert] p')?.textContent).toBe(message);
    });
    server.on('GET', REGISTRY, json(registryOf()));
    await userEvent.click(find(element, '.retry')!);
    await vi.waitFor(() => {
      expect(find(element, '[role=status]')?.textContent).toBe('There are no applications here.');
    });
    expect(element.shadowRoot?.activeElement).toBe(find(element, '.waffle-trigger'));
  });

  it('closes on Escape and on a click or a focus outside, not on other keys', async () => {
    const element = await mount();
    const outside = document.createElement('button');
    outside.textContent = 'Outside';
    element.after(outside);
    const isOpen = () => find(element, '#menu') !== null;

    await userEvent.keyboard('{Escape}');
    await open(element);
    await userEvent.keyboard('a');
    expect(isOpen()).toBe(true);
    await userEvent.keyboard('{Escape}');
    await element.updateComplete;
    expect(isOpen()).toBe(false);

    await open(element);
    document.body.click();
    await element.updateComplete;
    expect(isOpen()).toBe(false);

    await open(element);
    outside.focus();
    await element.updateComplete;
    expect(isOpen()).toBe(false);
  });

  it('stops listening to the page when it is removed', async () => {
    const element = await mount();
    await open(element);
    element.remove();
    document.body.click();
    await element.updateComplete;
    expect(find(element, '#menu')).not.toBeNull();
  });
});
