import ky, { type AfterResponseHook, type BeforeRequestHook } from 'ky';

export interface AuthHandlers {
  getAccessToken(): string;
  refreshAccessToken(): Promise<string>;
}

let handlers: AuthHandlers | null = null;

export function setAuthHandlers(h: AuthHandlers | null): void {
  handlers = h;
}

/** The handlers registered while logged in, read at call time (the chat socket's token source). */
export function getAuthHandlers(): AuthHandlers | null {
  return handlers;
}

export function createAuthHooks(get: () => AuthHandlers | null): {
  beforeRequest: BeforeRequestHook[];
  afterResponse: AfterResponseHook[];
} {
  // concurrent 401s share one in-flight refresh
  let refreshing: Promise<string> | null = null;

  return {
    beforeRequest: [
      ({ request }) => {
        const token = get()?.getAccessToken();
        if (token && !request.headers.has('Authorization')) {
          request.headers.set('Authorization', `Bearer ${token}`);
        }
      },
    ],
    afterResponse: [
      async ({ request, response, retryCount }) => {
        const h = get();
        if (response.status !== 401 || retryCount > 0 || !h) return;

        refreshing ??= h.refreshAccessToken().finally(() => {
          refreshing = null;
        });
        const token = await refreshing;

        const headers = new Headers(request.headers);
        headers.set('Authorization', `Bearer ${token}`);
        return ky.retry({ request: new Request(request, { headers }), delay: 0 });
      },
    ],
  };
}

export const authHooks = createAuthHooks(() => handlers);
