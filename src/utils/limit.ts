/** Runs at most `n` of the returned function's tasks at once; the rest wait in call order. */
export function createLimiter(n: number) {
  let active = 0;
  const queue: (() => void)[] = [];

  return async function limit<T>(task: () => Promise<T>): Promise<T> {
    // A finished task hands its slot straight to the next waiter, so `active` never overshoots.
    if (active >= n) await new Promise<void>((resolve) => queue.push(resolve));
    else active++;
    try {
      return await task();
    } finally {
      const next = queue.shift();
      if (next) next();
      else active--;
    }
  };
}
