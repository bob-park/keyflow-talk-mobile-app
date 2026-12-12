import { UserRole } from '@/shared/providers/auth/AuthProvider';

interface UserRoleDetail {
  id: string;
  type: UserRole;
  description?: string;
}

interface UserDetail {
  id: string;
  userId: string;
  username: string;
  role: UserRoleDetail;
  email?: string;
  position?: { id: string; name: string; description?: string } | null;
  groups?: { id: string; isLeader: boolean; description?: string; group: { id: string; name: string } }[];
}

/** Mirrors DESK `user::UserSummary` (`schema-user-summary-response`). Nested objects pass through as-is. */
interface UserSummary {
  id: string;
  userId: string;
  username: string;
  email: string | null;
  role: { id: string; type: string; description?: string } | null;
  position: { id: string; name: string; description?: string } | null;
  groups: { id: string; isLeader: boolean; description?: string; group: { id: string; name?: string } }[];
}

export type { UserDetail, UserRoleDetail, UserSummary };
