import type { ReactiveControllerHost } from 'lit';
import { ActorController } from './actor-controller';
import { createResourceMachine, type Load } from './resource.machine';

/**
 * Data an element reads from the portal: the resource machine, run for the element. The element
 * calls {@link request} on every update with what it wants, and only a change sends a request.
 */
export class ResourceController<TRequest extends object, TData> {
  readonly #actor: ActorController<ReturnType<typeof createResourceMachine<TRequest, TData>>>;
  #requested: string | undefined;

  constructor(host: ReactiveControllerHost & EventTarget, load: Load<TRequest, TData>) {
    const logged: Load<TRequest, TData> = async (request, signal) => {
      try {
        return await load(request, signal);
      } catch (error) {
        if (!signal.aborted) {
          // The message on the page does not say why
          console.error(error);
        }
        throw error;
      }
    };
    this.#actor = new ActorController(host, createResourceMachine(logged));
  }

  request(request: TRequest): void {
    const key = JSON.stringify(request);
    if (key !== this.#requested) {
      this.#requested = key;
      this.#actor.send({ type: 'load', request });
    }
  }

  reload(): void {
    this.#actor.send({ type: 'reload' });
  }

  /** Makes a change here that the portal has saved. */
  change(apply: (data: TData | undefined) => TData): void {
    this.#actor.send({ type: 'change', apply });
  }

  get data(): TData | undefined {
    return this.#actor.snapshot.context.data;
  }

  get isLoading(): boolean {
    return this.#actor.snapshot.matches('loading');
  }

  get problem() {
    return this.#actor.snapshot.context.problem;
  }
}
