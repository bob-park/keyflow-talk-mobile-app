import { useMemo } from 'react';

import { queryOptions, useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import type { DefaultError, InfiniteData } from '@tanstack/react-query';

import { getUserSummary, searchUsers } from '@/domain/users/apis/userSummary';
import type { UserSummary } from '@/domain/users/apis/users.dto';
import type { Paged } from '@/shared/api/common.dto';
import { nextUserPage } from '@/utils/users';

const TEN_MINUTES = 10 * 60 * 1000;
const NO_USERS: UserSummary[] = [];

export function userSummaryQuery(id: string) {
  return queryOptions({
    queryKey: ['user', 'summary', id],
    queryFn: () => getUserSummary(id),
    staleTime: TEN_MINUTES,
  });
}

export function useUserSummary(id: string) {
  const { data, isLoading } = useQuery(userSummaryQuery(id));

  return { summary: data, isLoading };
}

/** `useUserSummary` for each id, in order, sharing its cache. */
export function useUserSummaries(ids: string[]) {
  return useQueries({ queries: ids.map((id) => userSummaryQuery(id)) }).map((q) => ({
    summary: q.data,
    isLoading: q.isLoading,
  }));
}

// shortcut: the server matches hashed names exactly, so partial names find no one; fix it server-side, not here.
/** Users whose name matches `username`, a server page (25) at a time. Idle until there is something to search. */
export function useUserSearch(username: string) {
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useInfiniteQuery<
    Paged<UserSummary>,
    DefaultError,
    InfiniteData<Paged<UserSummary>, number>,
    string[],
    number
  >({
    queryKey: ['user', 'search', username],
    queryFn: ({ pageParam }) => searchUsers(username, pageParam),
    initialPageParam: 0,
    getNextPageParam: nextUserPage,
    enabled: username.trim().length >= 1,
  });

  // memorize
  const users = useMemo(() => data?.pages.flatMap((p) => p.content) ?? NO_USERS, [data]);

  return {
    users,
    isLoading,
    error,
    hasMore: hasNextPage,
    isLoadingMore: isFetchingNextPage,
    loadMore: fetchNextPage,
    // A failed first page starts over; a failed later page tries that page again.
    retry: () => {
      data ? fetchNextPage() : refetch();
    },
  };
}
