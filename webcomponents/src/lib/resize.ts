import type { ReactiveControllerHost } from 'lit';

/**
 * Calls back when an element's size changes, while it is connected. The callback runs in the next
 * frame, because a change made while the browser reports sizes would make it report an error.
 */
export function onResize(host: ReactiveControllerHost & Element, callback: () => void): void {
  let frame = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(callback);
  });
  host.addController({
    hostConnected: () => {
      observer.observe(host);
    },
    hostDisconnected: () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
  });
}
