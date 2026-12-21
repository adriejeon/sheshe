export function firstUnread(messages, thread) {
  if (!thread?.unread) return null;
  const own = messages.filter(m => m.thread_id === thread.id && m.sender !== 'user');
  return Number.isFinite(thread.readSeq)
    ? own.find(m => m.seq > thread.readSeq) || null
    : own.slice(-thread.unread)[0] || null;
}

export const nearBottom = el => !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80;
