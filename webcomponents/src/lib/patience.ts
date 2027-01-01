/** The milliseconds of work on markup that a page has to spare; real markup takes a few. */
const PATIENCE = 1000;
/** What each piece of work gets when the others used that up. */
const LEAST = 20;
const TICK = 100;
/** What a piece of work gets for itself when it runs again. */
const SHARE = 200;
/** Between two pieces that run again, for the user. */
const PAUSE = 500;

let used = 0;
let isWaiting = false;

/** Gives time back while the page is idle: a tick that comes late, because of work, gives no more. */
function giveBack(): void {
  used = Math.max(0, used - TICK);
  isWaiting = used > 0;
  if (isWaiting) {
    setTimeout(giveBack, TICK);
  }
}

export class TooLongError extends Error {
  override name = 'TooLongError';
  /** Whether others used the time, so that it can work later. */
  readonly canRetry: boolean;

  constructor(canRetry: boolean) {
    super('markup takes too long to read; it may have many tags without an end');
    this.canRetry = canRetry;
  }
}

/** To call often during the work. Throws a {@link TooLongError} when that takes too long. */
export type Work = () => void;

/**
 * Starts a piece of work on markup. All the portlets of a page share the time for it. Work that runs
 * again has a share of its own, so that slow portlets do not keep it from the others.
 */
export function startWork(isAgain = false): Work {
  const start = performance.now();
  let last = start;
  return () => {
    const now = performance.now();
    const own = now - start;
    if (isAgain) {
      if (own > SHARE) {
        throw new TooLongError(false);
      }
      return;
    }
    // No more than all of it, so that one long step does not count for minutes
    used = Math.min(PATIENCE, used + now - last);
    last = now;
    if (!isWaiting) {
      isWaiting = true;
      setTimeout(giveBack, TICK);
    }
    if (used >= PATIENCE && own > LEAST) {
      throw new TooLongError(own < SHARE);
    }
  };
}

const queue: (() => void)[] = [];

function runNext(): void {
  queue[0]?.();
  queue.shift();
  if (queue.length > 0) {
    setTimeout(runNext, PAUSE);
  }
}

/** Runs work again later when it failed only because of others: once, and one after the other. */
export function runAgain(error: unknown, work: () => void): void {
  if (error instanceof TooLongError && error.canRetry) {
    queue.push(work);
    if (queue.length === 1) {
      setTimeout(runNext, PAUSE);
    }
  }
}
