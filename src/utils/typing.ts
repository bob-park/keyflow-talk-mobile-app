import { realClock } from './throttle.ts';
import type { Clock } from './throttle.ts';

/** A typing mark is dropped this long after its last `true`: the server keeps no state, so a lost `false` never comes. */
export const TYPING_EXPIRE_MS = 10_000;
/** While typing goes on, `true` is sent again this often, inside the receivers' expiry. */
export const TYPING_RESEND_MS = 4_000;
/** No keystroke for this long counts as having stopped. */
export const TYPING_IDLE_MS = 5_000;

/** Who is typing in a room: user id → when their last `true` arrived. */
export type TypingMap = Record<string, number>;

/**
 * The users still typing at `now`, the one who started first first: the map's own key order, since a resent `true`
 * rewrites the time in place. Sorting by the time would swap two typers on every resend.
 */
export function activeTypers(map: TypingMap | undefined, now: number): string[] {
  return Object.entries(map ?? {})
    .filter(([, at]) => now - at < TYPING_EXPIRE_MS)
    .map(([userId]) => userId);
}

export interface TypingSender {
  /** The composer text after a keystroke. */
  input: (text: string) => void;
  /** The message was sent, or the room is being left. */
  stop: () => void;
}

/**
 * Decides when to tell the room that I am typing: `true` on the first keystroke and every `TYPING_RESEND_MS` while it
 * goes on; `false` when the input empties, after `TYPING_IDLE_MS` of nothing, or on `stop`. Never a `false` without a
 * `true` before it.
 */
export function createTypingSender(send: (typing: boolean) => void, clock: Clock = realClock): TypingSender {
  let active = false;
  let sentAt = -Infinity;
  let cancelIdle: (() => void) | null = null;

  const stop = () => {
    cancelIdle?.();
    cancelIdle = null;
    if (!active) return;
    active = false;
    send(false);
  };

  return {
    input: (text) => {
      if (!text) {
        stop();
        return;
      }
      if (!active || clock.now() - sentAt >= TYPING_RESEND_MS) {
        active = true;
        sentAt = clock.now();
        send(true);
      }
      cancelIdle?.();
      cancelIdle = clock.schedule(stop, TYPING_IDLE_MS);
    },
    stop,
  };
}
