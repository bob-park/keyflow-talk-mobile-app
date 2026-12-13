export interface Clock {
  now: () => number;
  /** Runs `fn` after `ms`; returns a cancel function. */
  schedule: (fn: () => void, ms: number) => () => void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  schedule: (fn, ms) => {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
};

/**
 * Leading + trailing throttle: the first `push` fires at once, later ones within `ms` collapse into one call with
 * the latest value at the end of the window. `flush` fires a pending value now; `cancel` drops it.
 */
export function createThrottle<T>(ms: number, fire: (value: T) => void, clock: Clock = realClock) {
  let last = -Infinity;
  let pending: { value: T } | null = null;
  let stop: (() => void) | null = null;

  const send = (value: T) => {
    last = clock.now();
    fire(value);
  };
  const clearTimer = () => {
    stop?.();
    stop = null;
  };

  return {
    push(value: T) {
      const wait = last + ms - clock.now();
      if (wait <= 0 && !stop) {
        send(value);
        return;
      }
      pending = { value };
      stop ??= clock.schedule(
        () => {
          stop = null;
          if (pending) send(pending.value);
          pending = null;
        },
        Math.max(wait, 0),
      );
    },
    flush() {
      clearTimer();
      if (pending) send(pending.value);
      pending = null;
    },
    cancel() {
      clearTimer();
      pending = null;
    },
  };
}
