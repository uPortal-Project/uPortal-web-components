/**
 * Model-based tests: @xstate/graph walks the resource machine and the favorite machine, and the real
 * `<esco-content-grid>` and `<esco-action-favorites>` replay each path in Chromium, answering their
 * REST calls as the path says. After every step the element must show what the machine's state
 * stands for, and axe must find nothing in the state the path reaches.
 */
import { getShortestPaths, getSimplePaths, type StatePath } from '@xstate/graph';
import type { LitElement } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { userEvent } from 'vite-plus/test/browser';
import type { AnyMachineSnapshot, EventObject } from 'xstate';
import { PortalError } from '../../lib/portal-api';
import type { Portlet } from '../../lib/registry';
import { createResourceMachine } from '../../state/resource.machine';
import { axeViolations } from '../../test-support/axe';
import { FetchStub, json, text } from '../../test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../test-support/fixture';
import { layoutOf, registryOf } from '../../test-support/registry-data';
import { loadPortlets, type ApiRequest } from './esco-api';
import { favoriteMachine } from './favorite.machine';
import './index';

const REGISTRY = '/registry';
const FAVORITES = '/uPortal/api/layout';
const MAP: Portlet = { fname: 'map', title: 'Map', categories: ['Tools'] };

let server: FetchStub;

/** The requests to an address, held until a step answers them. */
class Held {
  readonly #waiting: ((response: Response) => void)[] = [];

  constructor(method: string, path: string) {
    server.on(
      method,
      path,
      () =>
        new Promise((resolve) => {
          this.#waiting.push(resolve);
        }),
    );
  }

  async answer(response: Response): Promise<void> {
    await vi.waitFor(() => {
      expect(this.#waiting.length).toBeGreaterThan(0);
    });
    this.#waiting.shift()?.(response);
  }
}

beforeEach(() => {
  server = new FetchStub()
    .on('GET', '/uPortal/api/v5-1/userinfo', text('token'))
    .on('GET', '/uPortal/api/v4-3/dlm/layout.json', json(layoutOf()));
});
afterEach(cleanupFixtures);

const describePath = <S extends AnyMachineSnapshot, E extends EventObject>(path: StatePath<S, E>) =>
  `${JSON.stringify(path.state.value)} after ${
    path.steps
      .slice(1)
      .map(({ event }) => event.type.replace('xstate.', ''))
      .join(' > ') || 'connecting'
  }`;

/** Replays the steps after the first, which is the initial state, and checks each. */
async function walk<S extends AnyMachineSnapshot, E extends EventObject>(
  path: StatePath<S, E>,
  replay: (event: E) => Promise<void>,
  check: (snapshot: S) => void,
) {
  for (const step of path.steps.slice(1)) {
    // oxlint-disable-next-line no-await-in-loop -- each step follows the one before
    await replay(step.event);
    // oxlint-disable-next-line no-await-in-loop
    await vi.waitFor(() => {
      check(step.state);
    });
  }
}

function find(element: LitElement, selector: string): HTMLElement | null {
  return element.renderRoot.querySelector(selector);
}

describe('the resource machine, in esco-content-grid', () => {
  const machine = createResourceMachine<ApiRequest, Portlet[]>(loadPortlets);
  type Resource = StatePath<ReturnType<typeof machine.getInitialSnapshot>, EventObject>;

  const outcomes = (id: 'load' | 'refresh') => [
    { type: `xstate.done.actor.${id}`, output: [MAP] },
    { type: `xstate.done.actor.${id}`, output: [] },
    { type: `xstate.error.actor.${id}`, error: new PortalError('failed', '500') },
    { type: `xstate.error.actor.${id}`, error: new PortalError('signed-out', '401') },
  ];
  const events = [
    { type: 'load', request: { url: REGISTRY, userInfoUrl: undefined } },
    { type: 'reload' },
    ...outcomes('load'),
    ...outcomes('refresh'),
  ];
  const paths = getShortestPaths(machine, {
    events: ((snapshot: AnyMachineSnapshot) =>
      // The element asks once when it connects; the user reloads where there is something to reload
      snapshot.matches('idle') ? events.slice(0, 1) : events.slice(1)) as never,
    serializeState: ({ value, context }) => JSON.stringify([value, context.data, context.problem]),
  }) as unknown as Resource[];

  it('reaches every state', () => {
    expect(new Set(paths.map(({ state }) => state.value))).toEqual(
      new Set(['idle', 'loading', 'ready', 'refreshing', 'failed']),
    );
  });

  it.each(
    paths
      .filter(({ steps }) => steps.length > 1)
      .map((path) => [describePath(path), path] as const),
  )('shows %s', async (_name, path) => {
    const registry = new Held('GET', REGISTRY);
    const element = await fixture<LitElement>(
      `<esco-content-grid portlet-api-url="${REGISTRY}"></esco-content-grid>`,
    );
    await walk(
      path,
      async (event) => {
        const { type, output, error } = event as EventObject & {
          output?: Portlet[];
          error?: PortalError;
        };
        if (output) {
          await registry.answer(json(registryOf(...output)));
        } else if (error) {
          await registry.answer(text('', error.kind === 'signed-out' ? 401 : 500));
        } else if (type === 'reload') {
          const retry = find(element, '.retry');
          if (retry) {
            await userEvent.click(retry);
          } else {
            window.dispatchEvent(new CustomEvent('gridFavoritesUpdated', { detail: 'other' }));
          }
        }
      },
      ({ value, context }) => {
        const shown = {
          status: find(element, '[role=status]')?.textContent,
          problem: find(element, '[role=alert] p')?.textContent,
          cards: element.renderRoot.querySelectorAll('esco-portlet-card').length,
        };
        const { data, problem } = context;
        expect(shown).toEqual({
          status:
            value === 'loading'
              ? 'Loading…'
              : data?.length === 0
                ? 'There are no services here.'
                : '',
          problem:
            problem &&
            {
              failed: 'This content could not be loaded.',
              'signed-out': 'Sign in to see this content.',
            }[problem],
          cards: data?.length ?? 0,
        });
      },
    );
    expect(await axeViolations(element)).toEqual([]);
  });
});

describe('the favorite machine, in esco-action-favorites', () => {
  let channel = 0;
  const paths = getSimplePaths(favoriteMachine, {
    events: [
      { type: 'toggle', saving: Promise.resolve() },
      { type: 'xstate.done.actor.save' },
      { type: 'xstate.error.actor.save', error: new Error('500') },
    ] as never,
    serializeState: ({ value }) => JSON.stringify(value) as never,
  });

  it('reaches every state', () => {
    expect(new Set(paths.map(({ state }) => state.value))).toEqual(
      new Set(['idle', 'saving', 'failed']),
    );
  });

  it.each(paths.map((path) => [describePath(path), path] as const))(
    'shows %s',
    async (_name, path) => {
      const favorites = new Held('POST', FAVORITES);
      const element = await fixture<LitElement>(
        // A portlet of its own, because a save that no step answers stays under way
        `<esco-action-favorites chan-id="${++channel}" fname="map"></esco-action-favorites>`,
      );
      const saved = vi.fn();
      element.addEventListener('is-favorite', (event) => {
        saved((event as CustomEvent).detail);
      });
      await walk(
        path,
        async (event) => {
          if (event.type === 'toggle') {
            const before = server.requestsTo(FAVORITES).length;
            find(element, 'button')?.click();
            // A save goes on after its element is gone: it must not reach the next test
            await vi.waitFor(() => {
              expect(server.requestsTo(FAVORITES)).toHaveLength(before + 1);
            });
          } else {
            await favorites.answer(
              (event as EventObject).type.includes('done') ? json({}) : text('', 500),
            );
          }
        },
        (snapshot) => {
          expect(find(element, 'button')?.ariaDisabled).toBe(
            snapshot.matches('saving') ? 'true' : null,
          );
          expect(find(element, '[role=alert]')?.textContent).toBe(
            snapshot.matches('failed') ? 'Not saved. Try again.' : undefined,
          );
        },
      );
      const succeeded = path.steps.some(({ event }) =>
        (event as EventObject).type.includes('done'),
      );
      expect(saved.mock.calls).toEqual(succeeded ? [[[true]]] : []);
      expect(await axeViolations(element)).toEqual([]);
    },
  );
});
