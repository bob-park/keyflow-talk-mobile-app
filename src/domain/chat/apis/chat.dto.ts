// Mirrors Rust `chat::model`. The REST server leaves `null` fields out (seen on members), unlike DESK's serde;
// members get them back in `withMemberNulls`.

/** Mirrors `schema-chat-room-response`. */
export interface ChatRoom {
  id: string;
  title: string;
  description: string | null;
  /** Only `list_rooms` fills it, with my own member; empty elsewhere. */
  members: ChatMember[];
  /** Only from `list_rooms`. `null`: no messages yet. */
  lastMessage: ChatMessage | null;
  /** Free-form JSON object; `project.id` links the room to a project. */
  metadata: { project?: { id: string }; [k: string]: unknown } | null;
  createdDate: string;
  createdBy: string;
  lastModifiedDate: string | null;
  lastModifiedBy: string | null;
}

/** Mirrors `schema-chat-room-message-attachment-response`. */
export interface Attachment {
  id: string;
  messageId: string;
  /** `null` only when the server sent the old `messageId` shape; the nested message's `attachments` is always empty. */
  message: ChatMessage | null;
  type: 'IMAGE' | 'VIDEO' | 'FILE';
  status: 'UPLOADING' | 'COMPLETED';
  originalFilename: string;
  fileSize: number;
  mimeType: string;
  /** Only when `COMPLETED`; valid for 10 minutes. */
  downloadUrl: string | null;
  createdDate: string;
  createdBy: string;
  lastModifiedDate: string | null;
  lastModifiedBy: string | null;
}

/** Mirrors `schema-chat-room-message-response`. Dates come without an offset; parse them with `parseServerDate`. */
export interface ChatMessage {
  /** Numeric string (Snowflake-like); compare with `compareMessageId`, not `<`. */
  id: string;
  roomId: string;
  type: 'TEXT' | 'FILE';
  /** `null` for system messages. */
  senderId: string | null;
  contents: string | null;
  metadata?: { clientId?: string; [k: string]: unknown } | null;
  deleted: boolean;
  attachments: Attachment[];
  createdDate: string;
  createdBy: string;
  lastModifiedDate: string | null;
  lastModifiedBy: string | null;
  /** Client-only: optimistic message not yet confirmed by the server. */
  pending?: boolean;
  /** Client-only: optimistic message whose send failed. */
  failed?: boolean;
  /** Client-only: the files an optimistic FILE message is uploading, kept so a retry can resend them. */
  localFiles?: LocalFile[];
  /** Client-only: a FILE draft resending the failed files of the message with this `clientId`. */
  retryOf?: string;
}

/** A file picked on the device, before upload. */
export interface LocalFile {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
}

/** Mirrors `schema-chat-room-member-response`. */
export interface ChatMember {
  id: string;
  roomId: string;
  userId: string;
  owner: boolean;
  muted: boolean;
  lastReadMessageId: string | null;
  joinedMessageId: string | null;
  joinAt: string;
  leftAt: string | null;
  /** Only in a typing `chat://member` event; `null` or missing elsewhere. */
  typing?: boolean | null;
  createdDate: string;
  createdBy: string;
  lastModifiedDate: string | null;
  lastModifiedBy: string | null;
}

/** Mirrors `schema-chat-room-message-send-request`. `contents` is required for `TEXT`. */
export interface SendMessage {
  type: ChatMessage['type'];
  contents?: string | null;
  metadata?: { clientId?: string; [k: string]: unknown } | null;
}

/** Mirrors `schema-chat-room-message-attachment-register-request`. */
export interface RegisterAttachment {
  originalFilename: string;
  fileSize: number;
  mimeType: string;
}
