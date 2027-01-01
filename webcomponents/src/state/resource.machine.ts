/**
 * The states of data that a component reads from the portal, as an XState machine.
 *
 * ```
 * idle         before the element asks
 * loading      nothing to show yet
 * ready        `data` is what the portal answered
 * refreshing   `data` is still shown while it is read again
 * failed       `problem` says why; "reload" tries again
 * ```
 *
 * `load` starts over for another request, such as another address. An answer to an earlier request
 * is ignored, because leaving the state stops the actor that waits for it. When a refresh fails, the
 * data stays as it was.
 */
import { assign, fromPromise, setup } from 'xstate';
import { problemKind, type ProblemKind } from '../lib/portal-api';

export type Load<TRequest, TData> = (request: TRequest, signal: AbortSignal) => Promise<TData>;

export interface ResourceContext<TRequest, TData> {
  request: TRequest | undefined;
  data: TData | undefined;
  problem: ProblemKind | undefined;
}

export type ResourceEvent<TRequest, TData> =
  | { type: 'load'; request: TRequest }
  | { type: 'reload' }
  /** The portal saved a change to the data. `apply` makes it here too, and may be repeated. */
  | { type: 'change'; apply: (data: TData | undefined) => TData };

export function createResourceMachine<TRequest, TData>(load: Load<TRequest, TData>) {
  return setup({
    // oxlint-disable-next-line typescript/no-unnecessary-type-assertion, typescript/no-unsafe-type-assertion -- XState reads the machine's types from it
    types: {} as {
      context: ResourceContext<TRequest, TData>;
      events: ResourceEvent<TRequest, TData>;
    },
    actors: {
      load: fromPromise<TData, { request: TRequest | undefined }>(({ input, signal }) =>
        // The states that load are only entered after a request
        load(input.request!, signal),
      ),
    },
  }).createMachine({
    id: 'resource',
    context: { request: undefined, data: undefined, problem: undefined },
    initial: 'idle',
    on: {
      load: {
        target: '.loading',
        actions: assign({
          request: ({ event }) => event.request,
          data: undefined,
          problem: undefined,
        }),
      },
    },
    states: {
      idle: {},
      loading: {
        on: {
          change: {
            target: 'refreshing',
            actions: assign(({ context, event }) => ({
              data: event.apply(context.data),
              problem: undefined,
            })),
          },
        },
        invoke: {
          id: 'load',
          src: 'load',
          input: ({ context }) => ({ request: context.request }),
          onDone: { target: 'ready', actions: assign({ data: ({ event }) => event.output }) },
          onError: {
            target: 'failed',
            actions: assign({ problem: ({ event }) => problemKind(event.error) }),
          },
        },
      },
      ready: {
        on: {
          reload: 'refreshing',
          change: {
            actions: assign(({ context, event }) => ({
              data: event.apply(context.data),
              problem: undefined,
            })),
          },
        },
      },
      refreshing: {
        on: {
          // The answer under way can be older than what happened now: ask again
          reload: { target: 'refreshing', reenter: true },
          change: {
            target: 'refreshing',
            reenter: true,
            actions: assign(({ context, event }) => ({
              data: event.apply(context.data),
              problem: undefined,
            })),
          },
        },
        invoke: {
          id: 'refresh',
          src: 'load',
          input: ({ context }) => ({ request: context.request }),
          onDone: { target: 'ready', actions: assign({ data: ({ event }) => event.output }) },
          onError: 'ready',
        },
      },
      failed: {
        on: {
          reload: { target: 'loading', actions: assign({ problem: undefined }) },
          change: {
            target: 'ready',
            actions: assign(({ context, event }) => ({
              data: event.apply(context.data),
              problem: undefined,
            })),
          },
        },
      },
    },
  });
}
