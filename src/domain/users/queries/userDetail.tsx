import { use } from 'react';

import { useQuery } from '@tanstack/react-query';

import { getUserDetail } from '@/domain/users/apis/users';
import { AuthContext } from '@/shared/providers/auth/AuthProvider';

export function useUserDetail(id?: string) {
  // context
  const { accessToken } = use(AuthContext);

  // queries
  const { data, isLoading } = useQuery({
    queryKey: ['users', id, 'detail'],
    queryFn: () => getUserDetail(id!, { accessToken }),
    enabled: !!id,
  });

  return { user: data, isLoading };
}
