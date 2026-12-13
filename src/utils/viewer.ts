import type { Attachment } from '@/domain/chat/apis/chat.dto';

import { compareMessageId } from './messages.ts';

/** What the viewer pages through: completed photos and videos in registration order. Grid indexes count in it. */
export function viewerMedia(atts: Attachment[]): Attachment[] {
  return atts
    .filter((a) => a.status === 'COMPLETED' && (a.type === 'IMAGE' || a.type === 'VIDEO'))
    .sort((a, b) => compareMessageId(a.id, b.id));
}

/** `0:42`, `1:15`, `1:02:03`; whole seconds, rounded down. Anything not a positive number is `0:00`. */
export function formatDuration(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Whether a vertical drag released at `dy` (down is positive) with velocity `vy` closes the viewer: past 15% of the screen or flung down. Up never closes. */
export function shouldDismiss(dy: number, vy: number, height: number): boolean {
  'worklet';
  return dy > 0 && (dy > height * 0.15 || vy > 1000);
}
