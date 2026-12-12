import { createContext, useEffect, useMemo, useState } from 'react';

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
        refreshToken ? handleRefreshAccessToken(refreshToken).catch(() => {}) : handleLogout();
      });
  }, [accessToken, refreshToken]);

  useEffect(() => {
    if (!expiredAt) {
      return;
    }

    const intervalId = setInterval(() => {
      if (dayjs(expiredAt).subtract(10, 'minute').isBefore(dayjs())) {
        refreshToken && handleRefreshAccessToken(refreshToken).catch(() => {});
      }
    }, 1_000);

    return () => {
      intervalId && clearInterval(intervalId);
    };
  }, [expiredAt, refreshToken]);

  // re-registered on change so the shared api never sees a stale token or logout closure
  useEffect(() => {
    if (!accessToken || !refreshToken) {
      setAuthHandlers(null);
      return;
    }

    setAuthHandlers({
      getAccessToken: () => accessToken,
      refreshAccessToken: () => handleRefreshAccessToken(refreshToken),
    });
  }, [accessToken, refreshToken, idToken, userinfo, userProviderId]);

  useEffect(() => () => setAuthHandlers(null), []);

  const handleLogout = async () => {
    if (userinfo && userProviderId) {
      await deleteUserNotificationProvider({ userUniqueId: userinfo.sub, userProviderId });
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

  const handleRefreshAccessToken = (refreshToken: string): Promise<string> => {
    console.log('refresh token...');

    return refreshAsync({ refreshToken, clientId, clientSecret }, discovery)
      .then(async (data) => {
        await handleLoggedIn(data);

        loadAuth();

        return data.accessToken;
      })
      .catch((err) => {
        console.error(err);

        handleLogout();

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

  const handleLoggedIn = (token: TokenResponse) => {
    const unixtimestamp = (token.expiresIn || 0) + token.issuedAt;

    Promise.all([
      SecureStore.setItemAsync(KEY_ID_TOKEN, token.idToken || ''),
      SecureStore.setItemAsync(KEY_ACCESS_TOKEN, token.accessToken),
      SecureStore.setItemAsync(KEY_REFRESH_TOKEN, token.refreshToken || ''),
      SecureStore.setItemAsync(KEY_EXPIRED_AT, dayjs.unix(unixtimestamp).toISOString()),
    ]).then(async () => {
      setIdToken(token.idToken);
      setAccessToken(token.accessToken);
      setRefreshToken(token.refreshToken);
      setExpiredAt(dayjs.unix(unixtimestamp).toDate());

      queryClient.clear();

      await delay(1_000);
    });
  };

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
