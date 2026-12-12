import { createContext, useEffect, useMemo, useRef, useState } from 'react';

import { TokenResponse, fetchUserInfoAsync, makeRedirectUri, refreshAsync } from 'expo-auth-session';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';

import { useQueryClient } from '@tanstack/react-query';

import { deleteUserNotificationProvider } from '@/domain/notifications/apis/userNotification';
import { setAuthHandlers } from '@/shared/api/authHooks';
import dayjs from '@/shared/dayjs';
import { useStore } from '@/shared/store/rootStore';
import delay from '@/utils/delay';

const KEY_ID_TOKEN = 'idToken';
const KEY_ACCESS_TOKEN = 'accessToken';
const KEY_REFRESH_TOKEN = 'refreshToken';
const KEY_EXPIRED_AT = 'expiredAt';

WebBrowser.maybeCompleteAuthSession();

export type UserRole = 'ROLE_ADMIN' | 'ROLE_MANAGER' | 'ROLE_USER';

export interface User {
  id: string;
  userId: string;
  username: string;
  role: UserRole;
}

export interface UserInfo {
  sub: string;
  userId: string;
  name: string;
  email: string;
  role: UserRole;
}

const { host, clientId, clientSecret } = Constants.expoConfig?.extra?.auth ?? {};
const scheme = Constants.expoConfig?.scheme as string;

const END_SESSION_ENDPOINT = `${host}/connect/logout`;

export const discovery = {
  authorizationEndpoint: `${host}/oauth2/authorize`,
  tokenEndpoint: `${host}/oauth2/token`,
  revocationEndpoint: `${host}/oauth2/revoke`,
  userInfoEndpoint: `${host}/userinfo`,
};

export const redirectUri = makeRedirectUri({
  scheme,
  path: 'oauth/callback',
});

interface AuthContextProps {
  userinfo?: UserInfo;
  accessToken: string;
  refreshToken?: string;
  isLoggedIn: boolean;
  onLoggedIn: (token: TokenResponse) => void;
  onLogout: () => void;
}

export const AuthContext = createContext<AuthContextProps>({
  accessToken: '',
  isLoggedIn: false,
  onLoggedIn: () => {},
  onLogout: () => {},
});

export default function AuthProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  // state
  const [expiredAt, setExpiredAt] = useState<Date>();
  const [idToken, setIdToken] = useState<string>();
  const [accessToken, setAccessToken] = useState<string>('');
  const [refreshToken, setRefreshToken] = useState<string>();

  // refs let the shared api read tokens synchronously, ahead of the next render
  const accessTokenRef = useRef('');
  const refreshTokenRef = useRef<string | undefined>(undefined);
  const logoutRef = useRef<() => Promise<void>>(async () => {});
  // one refresh at a time for every caller (interval, ky 401 hook, chat socket): a rotated refresh token is single-use
  const refreshingRef = useRef<Promise<string> | null>(null);

  // store
  const userinfo = useStore((store) => store.userinfo);
  const isLoggedIn = useStore((store) => store.isLoggedIn);
  const loggedIn = useStore((store) => store.loggedIn);
  const loggedOut = useStore((store) => store.loggedOut);

  const userProviderId = useStore((store) => store.userProviderId);

  // queries
  const queryClient = useQueryClient();

  // useEffect
  useEffect(() => {
    loadAuth();
  }, []);

  useEffect(() => {
    if (!accessToken) {
      return;
    }

    // fetch user info
    fetchUserInfoAsync(
      {
        accessToken,
      },
      discovery,
    )
      .then((data) => {
        if (!data) {
          throw new Error('unauthorized');
        }

        return data as UserInfo;
      })
      .then(async (userinfo) => {
        loggedIn(userinfo);

        loadAuth();
      })
      .catch((err) => {
        console.error(err);
        refreshToken ? handleRefreshAccessToken().catch(() => {}) : handleLogout();
      });
  }, [accessToken, refreshToken]);

  useEffect(() => {
    if (!expiredAt) {
      return;
    }

    const intervalId = setInterval(() => {
      if (dayjs(expiredAt).subtract(10, 'minute').isBefore(dayjs())) {
        refreshToken && handleRefreshAccessToken().catch(() => {});
      }
    }, 1_000);

    return () => {
      intervalId && clearInterval(intervalId);
    };
  }, [expiredAt, refreshToken]);

  useEffect(() => {
    accessTokenRef.current = accessToken;
    refreshTokenRef.current = refreshToken;
  }, [accessToken, refreshToken]);

  useEffect(() => {
    logoutRef.current = handleLogout;
  });

  // handlers only read refs; registered while a refresh token exists, cleared on logout
  useEffect(() => {
    setAuthHandlers(
      refreshToken
        ? { getAccessToken: () => accessTokenRef.current, refreshAccessToken: handleRefreshAccessToken }
        : null,
    );
  }, [refreshToken]);

  useEffect(() => () => setAuthHandlers(null), []);

  const handleLogout = async () => {
    if (userinfo && userProviderId) {
      // a failed DELETE must never block logout
      await deleteUserNotificationProvider({ userUniqueId: userinfo.sub, userProviderId }).catch((err) =>
        console.error(err),
      );
    }

    const redirectUri = makeRedirectUri({
      scheme,
      path: 'login',
    });

    const endSessionUrl = `${END_SESSION_ENDPOINT}?id_token_hint=${idToken}&post_logout_redirect_uri=${redirectUri}`;

    await WebBrowser.openAuthSessionAsync(endSessionUrl, redirectUri, {
      preferEphemeralSession: true,
    }).then(async () => {
      await Promise.all([
        SecureStore.deleteItemAsync(KEY_ID_TOKEN),
        SecureStore.deleteItemAsync(KEY_ACCESS_TOKEN),
        SecureStore.deleteItemAsync(KEY_REFRESH_TOKEN),
        SecureStore.deleteItemAsync(KEY_EXPIRED_AT),
      ]).then(() => {
        loggedOut();
        setIdToken(undefined);
        setAccessToken('');
        setRefreshToken(undefined);
        setExpiredAt(undefined);
      });
    });
  };

  const handleRefreshAccessToken = (): Promise<string> => {
    refreshingRef.current ??= refreshAccessToken().finally(() => {
      refreshingRef.current = null;
    });

    return refreshingRef.current;
  };

  const refreshAccessToken = (): Promise<string> => {
    console.log('refresh token...');

    const refreshToken = refreshTokenRef.current;
    if (!refreshToken) {
      return Promise.reject(new Error('no refresh token'));
    }

    return refreshAsync({ refreshToken, clientId, clientSecret }, discovery)
      .then(async (data) => {
        accessTokenRef.current = data.accessToken;
        refreshTokenRef.current = data.refreshToken;

        await persistTokens(data);

        loadAuth();

        return data.accessToken;
      })
      .catch((err) => {
        console.error(err);

        // stop the shared api from refreshing again with the dead token while logging out
        setAuthHandlers(null);
        logoutRef.current();

        throw err;
      });
  };

  const loadAuth = () => {
    console.log('loaded auth...');

    Promise.all([
      SecureStore.getItemAsync(KEY_EXPIRED_AT).then((data) => {
        if (!data) {
          return;
        }

        return dayjs(data).toDate();
      }),
      SecureStore.getItemAsync(KEY_ID_TOKEN).then((data) => {
        if (!data) {
          return;
        }

        return data;
      }),
      SecureStore.getItemAsync(KEY_ACCESS_TOKEN).then((data) => {
        if (!data) {
          return;
        }

        return data;
      }),
      SecureStore.getItemAsync(KEY_REFRESH_TOKEN).then((data) => {
        if (!data) {
          return;
        }

        return data;
      }),
    ]).then(([expiredAt, idToken, accessToken, refreshToken]) => {
      setExpiredAt(expiredAt);
      setIdToken(idToken);
      setAccessToken(accessToken || '');
      setRefreshToken(refreshToken);
    });
  };

  const persistTokens = (token: TokenResponse) => {
    const unixtimestamp = (token.expiresIn || 0) + token.issuedAt;

    return Promise.all([
      SecureStore.setItemAsync(KEY_ID_TOKEN, token.idToken || ''),
      SecureStore.setItemAsync(KEY_ACCESS_TOKEN, token.accessToken),
      SecureStore.setItemAsync(KEY_REFRESH_TOKEN, token.refreshToken || ''),
      SecureStore.setItemAsync(KEY_EXPIRED_AT, dayjs.unix(unixtimestamp).toISOString()),
    ]).then(() => {
      setIdToken(token.idToken);
      setAccessToken(token.accessToken);
      setRefreshToken(token.refreshToken);
      setExpiredAt(dayjs.unix(unixtimestamp).toDate());
    });
  };

  // fresh login only: a token refresh must keep the query cache
  const handleLoggedIn = (token: TokenResponse) =>
    persistTokens(token).then(async () => {
      queryClient.clear();

      await delay(1_000);
    });

  // memorize
  const memorizeValue = useMemo<AuthContextProps>(
    () => ({
      isLoggedIn,
      userinfo,
      accessToken,
      refreshToken,
      onLoggedIn: handleLoggedIn,
      onLogout: handleLogout,
    }),
    [userinfo, accessToken, refreshToken, isLoggedIn],
  );

  return <AuthContext value={memorizeValue}>{children}</AuthContext>;
}
