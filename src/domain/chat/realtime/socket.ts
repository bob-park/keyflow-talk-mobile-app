import type { ConnectionState } from '@/domain/chat/store/chat.state';

import { Client, ReconnectionTimeMode, type StompSubscription } from '@stomp/stompjs';

const BROKER_URL = 'wss://auth.keyflow-dev.com/api/v1/ws';

export interface ChatSocket {
  start(): void;
  stop(): void;
  /** Kept across reconnects and stop/start; the returned function drops it. */
  subscribe(destination: string, onMessage: (body: unknown) => void): () => void;
}

interface Subscription {
  destination: string;
  onMessage: (body: unknown) => void;
  live?: StompSubscription;
}

/**
 * One STOMP connection (DESK `realtime.rs`): a fresh `Authorization: Bearer` on every CONNECT, reconnects backing off
 * 1s → 30s, and a broker ERROR (a refused CONNECT) refreshes the token before the next attempt.
 */
export function createChatSocket(opts: {
  getToken(): string;
  refreshToken(): Promise<string>;
  onState(s: ConnectionState): void;
}): ChatSocket {
  const subs = new Map<number, Subscription>();
  let nextId = 0;
  let refreshFirst = false;

  const attach = (sub: Subscription) => {
    sub.live = client.subscribe(sub.destination, (frame) => {
      let body: unknown;
      try {
        body = JSON.parse(frame.body);
      } catch {
        console.warn(`realtime: unreadable body on ${sub.destination}`);
        return;
      }
      sub.onMessage(body);
    });
  };

  const client = new Client({
    brokerURL: BROKER_URL,
    // React Native's WebSocket mangles text frames with NULs; send binary and restore the trailing NUL on receive.
    forceBinaryWSFrames: true,
    appendMissingNULLonIncoming: true,
    heartbeatIncoming: 10_000,
    heartbeatOutgoing: 10_000,
    reconnectDelay: 1_000,
    maxReconnectDelay: 30_000,
    reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    // A link that hasn't reached CONNECTED in 15s is dropped and retried (DESK's connect and CONNECTED timeouts).
    connectionTimeout: 15_000,
    beforeConnect: async (c) => {
      if (refreshFirst) {
        refreshFirst = false;
        // A refused refresh signs out (AuthProvider), which stops this socket; never let it break the retry loop.
        await opts.refreshToken().catch(() => {});
      }
      c.connectHeaders = { Authorization: `Bearer ${opts.getToken()}` };
    },
    onConnect: () => {
      for (const sub of subs.values()) attach(sub);
      opts.onState('connected');
    },
    onStompError: (frame) => {
      console.warn(`realtime: STOMP ERROR ${frame.headers.message ?? ''}`);
      refreshFirst = true;
    },
    onWebSocketClose: () => {
      for (const sub of subs.values()) sub.live = undefined;
      if (client.active) opts.onState('reconnecting');
    },
  });

  return {
    start() {
      if (client.active) return;
      opts.onState('connecting');
      client.activate();
    },
    stop() {
      // Forced: iOS may suspend JS before a graceful DISCONNECT completes, and a later start() would wait on it.
      client.deactivate({ force: true });
    },
    subscribe(destination, onMessage) {
      const id = nextId++;
      const sub: Subscription = { destination, onMessage };
      subs.set(id, sub);
      if (client.connected) attach(sub);

      return () => {
        subs.delete(id);
        if (client.connected) sub.live?.unsubscribe();
      };
    },
  };
}
