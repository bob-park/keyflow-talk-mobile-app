import type { DownloadMap, DownloadState, UploadProgressMap } from '@/utils/attachments';
import type { ReplyTo } from '@/utils/reply';
import type { TypingMap } from '@/utils/typing';

type ConnectionState = 'connecting' | 'connected' | 'reconnecting';

interface UploadProgress {
  clientId: string;
  attachmentIndex: number;
  attachmentId: string;
  sent: number;
  total: number;
}

/** What belongs to the signed-in account; `resetChat` puts it back on sign-out. */
type ChatSession = Pick<
  ChatState,
  | 'selectedRoomId'
  | 'editingMessageId'
  | 'roomSearch'
  | 'connection'
  | 'uploads'
  | 'downloads'
  | 'drafts'
  | 'replies'
  | 'typing'
  | 'pinnedRoomIds'
>;

interface ChatState {
  selectedRoomId: string | null;
  selectRoom: (id: string | null) => void;
  /** Message being edited inline, if any. */
  editingMessageId: string | null;
  setEditing: (id: string | null) => void;
  /** The room list's search text. Here, not in the screen, so rotating between the phone list and the tablet sidebar keeps it. */
  roomSearch: string;
  setRoomSearch: (text: string) => void;
  connection: ConnectionState;
  setConnection: (connection: ConnectionState) => void;
  /** Upload progress by send `clientId`, then by key (see `progressFor`). */
  uploads: Record<string, UploadProgressMap>;
  setUploadProgress: (p: UploadProgress) => void;
  clearUpload: (clientId: string) => void;
  /** Attachments downloading for the share sheet, by attachment id. Not persisted. */
  downloads: DownloadMap;
  /** `null` forgets the attachment's download. */
  setDownload: (id: string, state: DownloadState | null) => void;
  /** Unsent composer text by room id, so switching rooms keeps it. */
  drafts: Record<string, string>;
  setDraft: (roomId: string, text: string) => void;
  /** The message being replied to, by room id; kept across room switches like the draft. */
  replies: Record<string, ReplyTo>;
  setReply: (roomId: string, reply: ReplyTo | null) => void;
  /** Other members typing right now, by room id; read through `activeTypers`. */
  typing: Record<string, TypingMap>;
  setTyping: (roomId: string, userId: string, at: number | null) => void;
  /** Forgets one room's typing marks, or every room's without an argument. */
  clearTyping: (roomId?: string) => void;
  /** Rooms pinned on this device, newest pin first. Persisted while signed in; `resetChat` clears them. */
  pinnedRoomIds: string[];
  setRoomPinned: (roomId: string, pinned: boolean) => void;
  /** Unpins rooms that are gone (deleted, or I'm out of them). */
  prunePinned: (ids: string[]) => void;
  /** Back to `chatSessionDefaults` (sign-out). */
  resetChat: () => void;
}

export type { ChatSession, ChatState, ConnectionState, UploadProgress };
