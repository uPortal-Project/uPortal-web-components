import { describe, expect, it } from 'vite-plus/test';
import { createActor, waitFor } from 'xstate';
import { favoriteMachine } from '../components/esco/favorite.machine';
import { PortalError } from '../lib/portal-api';
import { createResourceMachine } from './resource.machine';

/** A load that the test answers. */
function controlled() {
  const calls: {
    request: string;
    signal: AbortSignal;
    resolve: (data: string) => void;
    reject: (error: unknown) => void;
  }[] = [];
  const load = (request: string, signal: AbortSignal) =>
    new Promise<string>((resolve, reject) => {
      calls.push({ request, signal, resolve, reject });
    });
  const actor = createActor(createResourceMachine(load)).start();
  return { calls, actor };
}

describe('the resource machine', () => {
  it('loads what it is asked for', async () => {
    const { calls, actor } = controlled();
    expect(actor.getSnapshot().value).toBe('idle');
    actor.send({ type: 'reload' });
    expect(actor.getSnapshot().value).toBe('idle');
    actor.send({ type: 'load', request: '/a' });
    expect(actor.getSnapshot().value).toBe('loading');
    calls[0]?.resolve('A');
    const { context } = await waitFor(actor, (snapshot) => snapshot.matches('ready'));
    expect(context.data).toBe('A');
  });

  it('ignores the answer to an earlier request', async () => {
    const { calls, actor } = controlled();
    actor.send({ type: 'load', request: '/a' });
    actor.send({ type: 'load', request: '/b' });
    expect(calls[0]?.signal.aborted).toBe(true);
    calls[0]?.resolve('A');
    calls[1]?.resolve('B');
    const { context } = await waitFor(actor, (snapshot) => snapshot.matches('ready'));
    expect(context.data).toBe('B');
  });

  it('says why it failed, and tries again', async () => {
    const { calls, actor } = controlled();
    actor.send({ type: 'load', request: '/a' });
    calls[0]?.reject(new PortalError('signed-out', '401'));
    const failed = await waitFor(actor, (snapshot) => snapshot.matches('failed'));
    expect(failed.context.problem).toBe('signed-out');
    actor.send({ type: 'reload' });
    expect(actor.getSnapshot().value).toBe('loading');
    expect(actor.getSnapshot().context.problem).toBeUndefined();
    expect(calls[1]?.request).toBe('/a');
  });

  it('keeps its data while it reads it again, also when that fails', async () => {
    const { calls, actor } = controlled();
    actor.send({ type: 'load', request: '/a' });
    calls[0]?.resolve('A');
    await waitFor(actor, (snapshot) => snapshot.matches('ready'));
    actor.send({ type: 'reload' });
    expect(actor.getSnapshot().value).toBe('refreshing');
    expect(actor.getSnapshot().context.data).toBe('A');
    calls[1]?.reject(new Error('down'));
    await waitFor(actor, (snapshot) => snapshot.matches('ready'));
    expect(actor.getSnapshot().context.data).toBe('A');

    actor.send({ type: 'reload' });
    actor.send({ type: 'change', apply: () => 'own' });
    // The answer that was under way is older than the change
    expect(calls[2]?.signal.aborted).toBe(true);
    expect(actor.getSnapshot().context.data).toBe('own');
    calls[2]?.resolve('old');
    calls[3]?.resolve('A2');
    await waitFor(actor, (snapshot) => snapshot.matches('ready'));
    expect(actor.getSnapshot().context.data).toBe('A2');
    actor.send({ type: 'change', apply: (data) => `${data} and own` });
    expect(actor.getSnapshot().context.data).toBe('A2 and own');
  });

  it('reads once more when it is told to while it reads again', async () => {
    const { calls, actor } = controlled();
    actor.send({ type: 'load', request: '/a' });
    calls[0]?.resolve('A');
    await waitFor(actor, (snapshot) => snapshot.matches('ready'));
    actor.send({ type: 'reload' });
    actor.send({ type: 'reload' });
    calls[1]?.resolve('old');
    calls[2]?.resolve('new');
    await waitFor(actor, (snapshot) => snapshot.matches('ready'));
    expect(actor.getSnapshot().context.data).toBe('new');
  });

  it('shows a change before it has data, and after a failure', async () => {
    const { calls, actor } = controlled();
    actor.send({ type: 'load', request: '/a' });
    actor.send({ type: 'change', apply: (data) => data ?? 'own' });
    expect(actor.getSnapshot().value).toBe('refreshing');
    expect(actor.getSnapshot().context.data).toBe('own');
    expect(calls).toHaveLength(2);

    actor.send({ type: 'load', request: '/b' });
    calls[2]?.reject(new Error('down'));
    await waitFor(actor, (snapshot) => snapshot.matches('failed'));
    actor.send({ type: 'change', apply: (data) => data ?? 'own' });
    expect(actor.getSnapshot().value).toBe('ready');
    expect(actor.getSnapshot().context).toMatchObject({ data: 'own', problem: undefined });
  });
});

describe('the favorite machine', () => {
  it('waits for a save, and can try again after a failure', async () => {
    const actor = createActor(favoriteMachine).start();
    actor.send({ type: 'toggle', saving: Promise.reject(new Error('500')) });
    expect(actor.getSnapshot().value).toBe('saving');
    await waitFor(actor, (snapshot) => snapshot.matches('failed'));
    actor.send({ type: 'toggle', saving: Promise.resolve() });
    actor.send({
      type: 'toggle',
      saving: Promise.reject(new Error('ignored')).catch(() => undefined),
    });
    await waitFor(actor, (snapshot) => snapshot.matches('idle'));
  });
});
