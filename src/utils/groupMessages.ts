import type { ChatMessage } from '@/domain/chat/apis/chat.dto';

import { dayKey } from './dayDivider.ts';
import { parseServerDate } from './relativeTime.ts';

type Divider = { kind: 'divider'; day: string; date: Date };
type Group = {
  kind: 'group';
  senderId: string | null;
  mine: boolean;
  messages: ChatMessage[];
  /** The "read up to here" marker goes right above this group. */
  markerBefore?: boolean;
};
export type MessageBlock = Divider | Group;

const GROUP_GAP_MS = 5 * 60 * 1000;

/**
 * `msgs` must be ascending. Groups break on a sender change, a gap over 5 min, or a new day.
 * A message with an unreadable date stands alone and adds no divider. A group also starts at `markerBeforeId` (the
 * first unread message) and is flagged `markerBefore`.
 */
export function groupMessages(msgs: ChatMessage[], myId: string, markerBeforeId: string | null = null): MessageBlock[] {
  const blocks: MessageBlock[] = [];
  let group: Group | null = null;
  let lastDay = '';
  let lastTime = 0;

  for (const m of msgs) {
    const date = parseServerDate(m.createdDate);
    const time = date.getTime();
    const day = dayKey(date);
    if (day && day !== lastDay) {
      blocks.push({ kind: 'divider', day, date });
      group = null;
      lastDay = day;
    }
    // `!(… <= gap)` is also true when either time is NaN.
    const marked = m.id === markerBeforeId;
    if (marked || !group || group.senderId !== m.senderId || !(time - lastTime <= GROUP_GAP_MS)) {
      group = { kind: 'group', senderId: m.senderId, mine: m.senderId === myId, messages: [] };
      if (marked) group.markerBefore = true;
      blocks.push(group);
    }
    group.messages.push(m);
    lastTime = time;
  }
  return blocks;
}

/** Splits blocks into one section per day so each divider sticks only while its day is on screen. */
export function toDaySections(blocks: MessageBlock[]): { divider: Divider | null; groups: Group[] }[] {
  const sections: { divider: Divider | null; groups: Group[] }[] = [];
  for (const b of blocks) {
    if (b.kind === 'divider') sections.push({ divider: b, groups: [] });
    else if (sections.length === 0) sections.push({ divider: null, groups: [b] });
    else sections[sections.length - 1]?.groups.push(b);
  }
  return sections;
}

/** Stable across pending → sent (DESK `messageKey`), so a bubble doesn't remount when its server copy arrives. */
export const messageKey = (m: ChatMessage) => m.metadata?.clientId ?? m.id;

export type MessageRow =
  | { kind: 'divider'; key: string; date: Date }
  | { kind: 'marker'; key: string }
  | { kind: 'group'; key: string; group: Group };

/** One list row per divider and group, with the read marker as its own row above its group. */
export function messageRows(blocks: MessageBlock[]): MessageRow[] {
  return blocks.flatMap((b): MessageRow[] => {
    if (b.kind === 'divider') return [{ kind: 'divider', key: `day:${b.day}`, date: b.date }];
    // Keyed by the newest message: an older page only adds to a group's start, and FlashList keeps the view in place
    // by finding the top row's key again after the page lands.
    const last = b.messages[b.messages.length - 1];
    const row: MessageRow = { kind: 'group', key: last ? messageKey(last) : '', group: b };
    return b.markerBefore ? [{ kind: 'marker', key: 'marker' }, row] : [row];
  });
}
