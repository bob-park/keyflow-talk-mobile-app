import { NotificationType, UserNotificationProvider } from '@/domain/notifications/apis/notifications.dto';
import api, { generateAuthHeader } from '@/shared/api';
import { AuthRequestHeader } from '@/shared/api/common.dto';

export async function getUserNotifications(
  { accessToken }: AuthRequestHeader,
  { userUniqueId }: { userUniqueId: string },
) {
  return api
    .get(`api/v2/users/${userUniqueId}/notification`, {
      headers: generateAuthHeader(accessToken),
    })
    .json<UserNotificationProvider[]>();
}

export async function createUserNotification(
  { accessToken }: AuthRequestHeader,
  {
    userUniqueId,
    type,
    notificationToken,
  }: {
    userUniqueId: string;
    type: NotificationType;
    notificationToken: string;
  },
) {
  return api
    .post(`api/v2/users/${userUniqueId}/notification`, {
      headers: generateAuthHeader(accessToken),
      json: { type, options: { token: notificationToken } },
    })
    .json<UserNotificationProvider>();
}

export async function updateUserNotificationProvider(
  { accessToken }: AuthRequestHeader,
  {
    userUniqueId,
    userProviderId,
    enabled,
  }: {
    userUniqueId: string;
    userProviderId: string;
    enabled: boolean;
  },
) {
  return api
    .put(`api/v2/users/${userUniqueId}/notification/${userProviderId}`, {
      headers: generateAuthHeader(accessToken),
      json: { enabled },
    })
    .json<UserNotificationProvider>();
}

export async function deleteUserNotificationProvider(
  { accessToken }: AuthRequestHeader,
  {
    userUniqueId,
    userProviderId,
  }: {
    userUniqueId: string;
    userProviderId: string;
  },
) {
  return api.delete(`api/v2/users/${userUniqueId}/notification/${userProviderId}`, {
    headers: generateAuthHeader(accessToken),
  });
}
