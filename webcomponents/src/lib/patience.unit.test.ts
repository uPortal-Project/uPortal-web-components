import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { runAgain, startWork, TooLongError } from './patience';

/** Time in which the page does nothing else, so no timer runs. */
const work = (milliseconds: number) => vi.setSystemTime(Date.now() + milliseconds);
let now: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  now = vi.spyOn(performance, 'now').mockImplementation(() => Date.now());
});
afterEach(() => {
  // The next test has all of the time again
  vi.advanceTimersByTime(60_000);
  now.mockRestore();
  vi.useRealTimers();
});

it('ends work that takes too long', () => {
  const check = startWork();
  work(900);
  check();
  work(200);
  expect(check).toThrow(TooLongError);
});

it('shares the time of the page, and leaves some for real markup', () => {
  const first = startWork();
  work(5000);
  expect(first).toThrow(expect.objectContaining({ canRetry: false }));
  const next = startWork();
  work(10);
  next();
  work(20);
  expect(next).toThrow(expect.objectContaining({ canRetry: true }));
});

it('does not count one very long step for minutes', () => {
  const first = startWork();
  work(60_000);
  expect(first).toThrow(TooLongError);
  vi.advanceTimersByTime(1100);
  const next = startWork();
  work(900);
  next();
});

it('gives time back only while the page is idle', () => {
  const first = startWork();
  work(990);
  first();
  // Busy with something else
  work(5000);
  const next = startWork();
  work(30);
  expect(next).toThrow(TooLongError);
  vi.advanceTimersByTime(1100);
  const later = startWork();
  work(900);
  later();
});

it('runs work again once, one after the other, with a share of its own', () => {
  const runs: string[] = [];
  const error = new TooLongError(true);
  runAgain(error, () => runs.push('a'));
  runAgain(error, () => runs.push('b'));
  runAgain(new TooLongError(false), () => runs.push('c'));
  runAgain(new TypeError('other'), () => runs.push('d'));
  expect(runs).toEqual([]);
  vi.advanceTimersByTime(500);
  expect(runs).toEqual(['a']);
  vi.advanceTimersByTime(500);
  expect(runs).toEqual(['a', 'b']);
  // Others used all of the time
  const other = startWork();
  work(5000);
  expect(other).toThrow(TooLongError);
  const again = startWork(true);
  work(190);
  again();
  work(20);
  expect(again).toThrow(expect.objectContaining({ canRetry: false }));
});
