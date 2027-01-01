/**
 * The states of a favorite button, as an XState machine.
 *
 * ```
 * idle      "toggle" waits for a save that the element started
 * saving    the portal has not answered (busy); more clicks do nothing
 * failed    the portal refused; the button is as it was, and "toggle" tries again
 * ```
 *
 * The machine only waits for the save. The save goes on without it, so that a card that leaves the
 * page meanwhile, as when the user searches, neither loses the change nor sends it twice.
 */
import { assign, fromPromise, setup } from 'xstate';

export type FavoriteEvent = { type: 'toggle'; saving: Promise<void> };

export const favoriteMachine = setup({
  // oxlint-disable-next-line typescript/no-unnecessary-type-assertion, typescript/no-unsafe-type-assertion -- XState reads the machine's types from it
  types: {} as { context: { saving: Promise<void> }; events: FavoriteEvent },
  actors: { save: fromPromise<void, Promise<void>>(({ input }) => input) },
  actions: { remember: assign({ saving: ({ event }) => event.saving }) },
}).createMachine({
  id: 'favorite',
  context: { saving: Promise.resolve() },
  initial: 'idle',
  states: {
    idle: { on: { toggle: { target: 'saving', actions: 'remember' } } },
    saving: {
      invoke: {
        id: 'save',
        src: 'save',
        input: ({ context }) => context.saving,
        onDone: 'idle',
        onError: 'failed',
      },
    },
    failed: { on: { toggle: { target: 'saving', actions: 'remember' } } },
  },
});
