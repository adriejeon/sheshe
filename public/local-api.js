// 서버 없는 정적 배포(GitHub Pages)용 백엔드.
// server.mjs의 /api/* 와 같은 응답을 만들고, 대화는 이 브라우저의 localStorage에만 저장한다.
// 실제 AI 호출은 키를 숨길 서버가 필요하므로 여기서는 항상 데모 답장을 쓴다.
import { profiles, scenes, detectSignals, weights, chooseCast, demoResponder, defaultProfile, normalizeProfile, planDelivery } from './core.js';
import { renderStoryText, createStory, advanceStory, interruptStory, storyView } from './story.js';
import { cards } from './local-data.js';

const KEY = 'sheshe:state:v1';
const MAX_MESSAGES = 1500;
const ids = cards.map(c => c.id);
const byId = Object.fromEntries(cards.map(c => [c.id, c]));
const names = Object.fromEntries(cards.map(c => [c.id, c.nickname]));
const asText = (value, max = 1000) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const uid = prefix => `${prefix}_${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)}`;
const freshRelations = () => Object.fromEntries(ids.map(id => [id, { familiarity: 0, interest: 0, evidence: [], contacted: 0 }]));

function addMessage(s, thread, sender, text, { kind = 'text', replyTo = null } = {}) {
  const count = s.messages.filter(m => m.thread_id === thread).length;
  const time = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'}).format(new Date());
  if (!(thread in s.threads)) s.threads[thread] = 0;
  const message = { seq: ++s.seq, id: uid('msg'), thread_id: thread, sender, text, kind, reply_to: replyTo, created_at: Date.now(), display_time: time };
  s.messages.push(message);
  return message;
}
function fresh() {
  const s = { profile: defaultProfile(), aliases: {}, scene: 0, day: 1, turn_count: 0, last_auto_turn: -9, auto_count: 0, seq: 0, threads: {group:0}, messages: [], story:null, relations: freshRelations(), turns: [], feedback: [] };
  return s;
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.messages) && s.profile && s.threads && scenes[s.scene]) {
      s.profile=normalizeProfile(s.profile);
      for (const id of ids) s.relations[id] ||= { familiarity: 0, interest: 0, evidence: [], contacted: 0 };
      return s;
    }
  } catch { /* 깨진 저장분은 새로 시작한다. */ }
  const s = fresh(); save(s); return s;
}
function save(s) {
  if (s.messages.length > MAX_MESSAGES) s.messages = s.messages.slice(-MAX_MESSAGES);
  s.turns = s.turns.slice(-50);
  try { localStorage.setItem(KEY, JSON.stringify(s)); }
  catch {
    s.messages = s.messages.slice(-400);
    try { localStorage.setItem(KEY, JSON.stringify(s)); }
    catch { throw new Error('이 브라우저의 저장 공간이 부족해. 사진을 빼거나 대화를 초기화해줘.'); }
  }
}
function flush(s) {
  const queue = s.outbox || [];
  const due=queue.filter(m => m.deliver_at <= Date.now());
  if(due.some(m=>m.threadId==='group') && s.story && !s.story.finished)s.story.nextAt=Math.max(s.story.nextAt,Date.now()+18000);
  for (const m of due.sort((a,b) => a.deliver_at-b.deliver_at))
    addMessage(s, m.threadId, m.speaker, m.text, { replyTo: m.reply_to });
  s.outbox = queue.filter(m => m.deliver_at > Date.now());
}
function enqueue(s, threadId, messages) {
  s.outbox ||= [];
  s.outbox.push(...planDelivery(messages, storyView(s.story)).map(m => ({ ...m, threadId })));
}
function tickStory(s) {
  if(!s.profile.onboarded)return;
  const current=s.story || createStory(Date.now());
  const busyUntil=Math.max(0,...(s.outbox || []).filter(m=>m.threadId==='group').map(m=>m.deliver_at));
  const next=advanceStory(current,Date.now(),s.profile.nickname,{busyUntil});
  s.story=next.state;
  for(const m of next.messages)addMessage(s,'group',m.sender,m.text);
}
function snapshot(s) {
  flush(s);tickStory(s);save(s);
  const scene=storyView(s.story);const cast = scene.cast;
  const messages = s.messages.slice(-1200);
  const threads = Object.entries(s.threads).map(([id, readSeq]) => {
    const own = messages.filter(m => m.thread_id === id);
    return { id, readSeq, kind: id === 'group' ? 'group' : 'dm', characterId: id === 'group' ? null : id, unread: own.filter(m => m.seq > readSeq && m.sender !== 'user').length, lastMessage: own.at(-1) || null };
  }).sort((a, b) => (a.id === 'group' ? -1 : b.id === 'group' ? 1 : (b.lastMessage?.seq || 0) - (a.lastMessage?.seq || 0)));
  return {
    profile: s.profile, aliases: s.aliases,
    characters: ids.map(id => ({ id, nickname: byId[id].nickname, displayName: s.aliases[id] || byId[id].nickname, age: byId[id].age, job: byId[id].job,
      status: profiles[id][0], bio: profiles[id][1], presence: cast.includes(id) ? profiles[id][2] : '잠시 자리 비움', active: cast.includes(id), avatar: byId[id].avatar })),
    threads, messages, pendingReplies: [...(s.outbox || []).map(m => ({ threadId:m.threadId, deliverAt:m.deliver_at })), ...(s.story && !s.story.finished ? [{threadId:'group',deliverAt:s.story.nextAt}] : [])], scene, mode: 'demo', remaining: 100,
  };
}
function context(s, threadId, cast, text, replyTo, initiating = false) {
  return {
    channel: threadId === 'group' ? '단톡' : '개인톡', initiating,
    characters: cast.map(id => ({ id, nickname: byId[id].nickname, age: byId[id].age, job: byId[id].job })),
    group_history: s.messages.filter(m => m.thread_id === 'group').slice(-24),
    own_private_history: threadId === 'group' ? [] : s.messages.filter(m => m.thread_id === threadId).slice(-18),
    user_message: text, reply_to: replyTo,
  };
}
function updateRelations(s, cast, signals, text, attentionTarget=null) {
  for (const id of cast) {
    const r = s.relations[id];
    let points = signals.reduce((n, sig) => n + (weights[id][sig.trait] || 0), 0) + (id===attentionTarget ? 2 : 0);
    if (id === 'dongdong' && r.familiarity >= 3 && signals.some(sig => sig.trait === 'direct_interest') && r.evidence.some(e => e.traits?.includes('direct_interest'))) points = -4;
    r.evidence = [...r.evidence, { text: text.slice(0, 180), traits: signals.map(sig => sig.trait) }].slice(-8);
    r.familiarity += 1;
    r.interest = Math.max(0, Math.min(30, r.interest + Math.max(-4, Math.min(3, points))));
  }
}
function maybeContact(s) {
  if (s.auto_count >= 2 || s.turn_count - s.last_auto_turn < 3) return;
  const id = ids.filter(cid => cid !== 'cell' && !(cid in s.threads) && s.relations[cid].familiarity >= 2 && s.relations[cid].interest >= 4 && !s.relations[cid].contacted)
    .sort((a, b) => s.relations[b].interest - s.relations[a].interest || s.relations[b].familiarity - s.relations[a].familiarity)[0];
  if (!id) return;
  enqueue(s, id, demoResponder(context(s, id, [id], '', null, true)).messages);
  s.relations[id].contacted = 1; s.auto_count += 1; s.last_auto_turn = s.turn_count;
}
async function sendMessage(payload) {
  const threadId = asText(payload.threadId, 40), text = asText(payload.text, 1000), requestId = asText(payload.requestId, 100);
  if (!text) throw new Error('보낼 이야기를 적어줘.');
  if (threadId !== 'group' && !byId[threadId]) throw new Error('대화방을 찾지 못했어.');
  let s = load();
  if (s.turns.includes(requestId)) return snapshot(s);
  flush(s);tickStory(s);
  s.outbox = (s.outbox || []).filter(m => m.threadId !== threadId);
  const reply = payload.replyTo ? s.messages.find(m => m.id === payload.replyTo && m.thread_id === threadId) : null;
  const storyTurn=threadId==='group' && s.story ? interruptStory(s.story,Date.now(),text) : null;
  if(storyTurn)s.story=storyTurn.state;
  addMessage(s, threadId, 'user', text, { replyTo: reply?.id || null });
  s.turns.push(requestId); save(s);
  const cast = threadId === 'group' ? chooseCast({...s,cast:storyView(s.story).cast}, text, reply?.sender || null, names) : [threadId];
  const turn = storyTurn?.reply ? {messages:storyTurn.reply.map(([speaker,line])=>({speaker,text:renderStoryText(line,s.profile.nickname),reply_to:null})),signals:detectSignals(text)} : demoResponder(context(s, threadId, cast, text, reply?.id || null));
  enqueue(s, threadId, turn.messages);
  updateRelations(s, [...new Set(turn.messages.map(m => m.speaker))], turn.signals, text, storyTurn?.attentionTarget);
  s.turn_count += 1;
  if (threadId === 'group') maybeContact(s);
  save(s); return snapshot(s);
}

export async function handle(path, body) {
  if (path === 'state') return snapshot(load());
  if (path === 'message') return sendMessage(body || {});
  const s = load(); flush(s); body ||= {};
  if (path === 'profile') {
    const nickname = asText(body.nickname, 16);
    if (!nickname) throw new Error('대화명을 한 글자 이상 적어줘.');
    const age = body.age === '' || body.age == null ? null : Number(body.age);
    if (age !== null && (!Number.isInteger(age) || age < 18 || age > 99)) throw new Error('성인만 참여할 수 있어. 나이를 확인해줘.');
    const avatar = body.avatar == null ? s.profile.avatar : body.avatar;
    if (avatar && (typeof avatar !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(avatar) || avatar.length > 260000)) throw new Error('사진 크기가 너무 커. 다른 사진으로 골라줘.');
    s.profile = { ...s.profile, nickname, age, status: asText(body.status, 80), avatar, onboarded: true };
  } else if (path === 'alias') {
    if (!byId[body.characterId]) throw new Error('친구를 찾을 수 없어.');
    const alias = asText(body.alias, 20);
    if (alias) s.aliases[body.characterId] = alias; else delete s.aliases[body.characterId];
  } else if (path === 'thread') {
    if (!byId[body.characterId]) throw new Error('친구를 찾을 수 없어.');
    if (!(body.characterId in s.threads)) s.threads[body.characterId] = 0;
  } else if (path === 'read') {
    const id = asText(body.threadId, 40);
    if (id in s.threads) { const latest = s.messages.filter(m => m.thread_id === id).at(-1)?.seq || 0; s.threads[id] = Math.max(s.threads[id], Number.isSafeInteger(body.throughSeq) ? Math.max(0, Math.min(latest, body.throughSeq)) : latest); }
  } else if (path === 'scene') {
    throw new Error('대화는 시간에 따라 자연스럽게 이어져.');
  } else if (path === 'feedback') {
    const note = asText(body.note, 1500); if (!note) throw new Error('한마디만 적어줘.');
    s.feedback = [...(s.feedback || []), { favorite: byId[body.favorite] ? body.favorite : null, note, created_at: Date.now() }].slice(-20);
    save(s); return { ok: true };
  } else if (path === 'reset') {
    Object.assign(s, { scene: 0, day: 1, turn_count: 0, last_auto_turn: -9, auto_count: 0, threads: {group:0}, messages: [], story:null, outbox: [], relations: freshRelations(), turns: [] });

  } else throw new Error('찾을 수 없는 요청이야.');
  save(s); return snapshot(s);
}
