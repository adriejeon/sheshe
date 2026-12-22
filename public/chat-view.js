export function firstUnread(messages, thread) {
  if (!thread?.unread) return null;
  const own = messages.filter(m => m.thread_id === thread.id && m.sender !== 'user');
  return Number.isFinite(thread.readSeq)
    ? own.find(m => m.seq > thread.readSeq) || null
    : own.slice(-thread.unread)[0] || null;
}

export const nearBottom = el => !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80;

// Count visible characters, so emoji and combining marks never split in the middle.
export function profileInitials(nickname) {
  const text=String(nickname ?? '').trim();
  return Array.from(new Intl.Segmenter('ko',{granularity:'grapheme'}).segment(text),part=>part.segment).slice(0,2).join('');
}
