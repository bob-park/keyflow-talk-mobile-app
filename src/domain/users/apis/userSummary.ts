import type { UserSummary } from '@/domain/users/apis/users.dto';
import api, { toSearchParams } from '@/shared/api';
import type { Paged } from '@/shared/api/common.dto';

const SEARCH_PAGE_SIZE = 25;

export async function getUserSummary(id: string) {
  return api.get(`api/v1/users/${id}/summary`).json<UserSummary>();
}

/** A blank `username` leaves the filter out, so the server pages through everyone. */
export async function searchUsers(username: string, page = 0) {
  const searchParams = toSearchParams({ username: username.trim() || null, page, size: SEARCH_PAGE_SIZE });
  return api.get('api/v1/users/summaries', { searchParams }).json<Paged<UserSummary>>();
}

/** Isn't cached by the server; `UserAvatar` sends the access token with it. */
export function avatarUrl(id: string) {
  return `${process.env.EXPO_PUBLIC_API_HOST}/api/v1/users/${id}/avatar`;
}
