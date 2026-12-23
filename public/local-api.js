// 서버 없는 정적 배포(GitHub Pages)용 백엔드.
// server.mjs의 /api/* 와 같은 응답을 만들고, 대화는 이 브라우저의 localStorage에만 저장한다.
// 실제 AI 호출은 키를 숨길 서버가 필요하므로 여기서는 항상 데모 답장을 쓴다.
import { profiles, scenes, detectSignals, weights, chooseCast, demoResponder, defaultProfile, normalizeProfile, planDelivery } from './core.js';
import { renderStoryText, ensureStory, validStory, advanceStory, interruptStory, storyView, storyTyping, parseWatch, touchWatch, renewWatch, leaveWatch } from './story.js';
import { scheduledTyping, QUIET } from './pacing.js';
import { cards } from './local-data.js';
import { profilePhotoUpdate } from './photo-gallery.js';

const KEY = 'sheshe:state:v1';
const MAX_MESSAGES = 1500;
const ids = cards.map(c => c.id);
const byId = Object.fromEntries(cards.map(c => [c.id, c]));
const names = Object.fromEntries(cards.map(c => [c.id, c.nickname]));
const asText = (value, max = 1000) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const uid = prefix => `${prefix}_${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)}`;
const freshRelations = () => Object.fromEntries(ids.map(id => [id, { familiarity: 0, interest: 0, evidence: [], contacted: 0 }]));

function addMessage(s, thread, sender, text, { kind = 'text', replyTo = null, at = Date.now() } = {}) {
  const time = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'}).format(new Date(at));
  if (!(thread in s.threads)) s.threads[thread] = 0;
  const message = { seq: ++s.seq, id: uid('msg'), thread_id: thread, sender, text, kind, reply_to: replyTo, created_at: at, display_time: time };
  s.messages.push(message);
  return message;
}
function fresh() {
  const s = { profile: defaultProfile(), aliases: {}, scene: 0, day: 1, turn_count: 0, last_auto_turn: -9, auto_count: 0, seq: 0, threads: {group:0}, messages: [], story:null, relations: freshRelations(), turns: [], feedback: [] };
  return s;
}
const plain = value => value && typeof value === 'object' && !Array.isArray(value);
// 저장분에 빠진 항목이 있어도 대화 이력이 있으면 버리지 않고 빈 항목만 채워 이어간다.
// (이전에는 항목 하나만 어긋나도 새 상태로 덮어써서 대화가 사라지고 처음부터 다시 시작했다.)
function repair(s) {
  s.messages = s.messages.filter(m => plain(m) && typeof m.text === 'string' && typeof m.thread_id === 'string');
  s.profile = normalizeProfile(plain(s.profile) ? s.profile : null);
  if (!plain(s.threads)) s.threads = {};
  for (const id of ['group', ...s.messages.map(m => m.thread_id)]) if (!(id in s.threads) && (id === 'group' || byId[id])) s.threads[id] = 0;
  if (!plain(s.relations)) s.relations = {};
  for (const id of ids) s.relations[id] ||= { familiarity: 0, interest: 0, evidence: [], contacted: 0 };
  if (!plain(s.aliases)) s.aliases = {};
  if (!Array.isArray(s.turns)) s.turns = [];
  if (!Array.isArray(s.outbox)) s.outbox = [];
  if (!scenes[s.scene]) s.scene = 0;
  for (const [key, value] of [['day', 1], ['turn_count', 0], ['last_auto_turn', -9], ['auto_count', 0]]) if (!Number.isFinite(s[key])) s[key] = value;
  s.seq = Math.max(Number(s.seq) || 0, ...s.messages.map(m => Number(m.seq) || 0));
  return s;
}
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { /* 저장소를 못 쓰는 환경 */ }
  if (raw) {
    try {
      const s = JSON.parse(raw);
      if (plain(s) && Array.isArray(s.messages)) return repair(s);
    } catch { /* 아래에서 원본을 보관한다. */ }
    // 읽을 수 없는 저장분은 지우지 않고 따로 남겨 둔 뒤 새로 시작한다.
    try { localStorage.setItem(`${KEY}:unreadable`, raw); } catch { /* 공간이 없으면 보관하지 못한다. */ }
  }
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
  const quiet=Math.max(0,...due.filter(m=>m.threadId==='group').map(m=>m.quiet_ms || QUIET.afterReply));
  if(quiet && s.story && !s.story.finished)s.story.nextAt=Math.max(s.story.nextAt,Date.now()+quiet);
  for (const m of due.sort((a,b) => a.deliver_at-b.deliver_at))
    addMessage(s, m.threadId, m.speaker, m.text, { replyTo: m.reply_to, at: m.deliver_at }); // 원래 도착 시각으로 남긴다.
  s.outbox = queue.filter(m => m.deliver_at > Date.now());
}
function enqueue(s, threadId, messages, prior = '') {
  s.outbox ||= [];
  s.outbox.push(...planDelivery(messages, storyView(s.story), { prior, nickname: s.profile.nickname }).map(m => ({ ...m, threadId })));
}
// 입력 중 구간은 도착 일정에서 추정한 값이다(실시간 입력 상태가 아니다). 인물과 시각만 화면으로 넘긴다.
function typing(s, watching) {
  const queued=[...(s.outbox || [])].sort((a,b)=>a.deliver_at-b.deliver_at).map(m=>({threadId:m.threadId,sender:m.speaker,from:m.typing_at,until:m.deliver_at}));
  // 준비된 대화의 입력 중은 단톡을 보고 있는 화면에만 내보낸다.
  const next=watching && s.profile.onboarded && !queued.some(m=>m.threadId==='group') ? storyTyping(s.story,s.profile.nickname) : null;
  return scheduledTyping([...queued,...(next ? [{threadId:'group',auto:true,...next}] : [])]);
}
// 자동 단톡은 '단톡 화면을 보고 있다'는 신호(watch)가 온 요청에서만 진행한다. 진행했으면 true.
// advance=false면 보고 있다는 사실만 기록한다(메시지 전송).
function watchStory(s, watch, advance = true) {
  if(!watch || !s.profile.onboarded)return false;
  // 진행도가 없으면 저장된 단톡 이력을 먼저 본다. 이력이 있으면 환영을 다시 시작하지 않는다.
  const current=ensureStory(s.story,Date.now(),()=>s.messages.filter(m=>m.thread_id==='group'));
  s.story=current;
  const seen=touchWatch(current,Date.now(),s.profile.nickname,watch.viewer,watch.n);
  if(seen.stale)return false; // 방을 떠난 뒤 늦게 도착한 신호
  s.story=seen.state;
  if(advance && seen.advance) {
    const busyUntil=Math.max(0,...(s.outbox || []).filter(m=>m.threadId==='group').map(m=>m.deliver_at));
    const next=advanceStory(seen.state,Date.now(),s.profile.nickname,{busyUntil,recent:s.messages.filter(m=>m.thread_id==='group').slice(-12)});
    s.story=next.state;
    for(const m of next.messages)addMessage(s,'group',m.sender,m.text,{replyTo:m.reply_to});
  }
  return true;
}
function settleStory(s) {
  if(s.profile.onboarded)s.story=ensureStory(s.story,Date.now(),()=>s.messages.filter(m=>m.thread_id==='group'));
}
function snapshot(s, watch = null) {
  flush(s);const watching=watchStory(s,watch);save(s);
  const scene=storyView(s.story);const cast = scene.cast;
  const messages = s.messages.slice(-1200);
  const threads = Object.entries(s.threads).map(([id, readSeq]) => {
    const own = messages.filter(m => m.thread_id === id);
    return { id, readSeq, kind: id === 'group' ? 'group' : 'dm', characterId: id === 'group' ? null : id, unread: own.filter(m => m.seq > readSeq && m.sender !== 'user').length, lastMessage: own.at(-1) || null };
  }).sort((a, b) => (a.id === 'group' ? -1 : b.id === 'group' ? 1 : (b.lastMessage?.seq || 0) - (a.lastMessage?.seq || 0)));
  return {
    profile: s.profile, aliases: s.aliases,
    characters: ids.map(id => ({ id, nickname: byId[id].nickname, displayName: s.aliases[id] || byId[id].nickname, age: byId[id].age, job: byId[id].job,
      status: profiles[id][0], bio: profiles[id][1], presence: cast.includes(id) ? profiles[id][2] : '잠시 자리 비움', active: cast.includes(id), avatar: byId[id].avatar, photos: byId[id].photos || [byId[id].avatar] })),
    threads, messages, pendingReplies: [...(s.outbox || []).map(m => ({ threadId:m.threadId, deliverAt:m.deliver_at })), ...(watching && s.story && !s.story.finished ? [{threadId:'group',deliverAt:s.story.nextAt,auto:true}] : [])], scene, typing: typing(s, watching), watching, now: Date.now(), mode: 'demo', remaining: 100,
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
  const watch = threadId === 'group' ? parseWatch(payload.watch) : null;
  // 전송은 준비된 대사를 진행시키지 않는다. 진행도만 바로잡고 보고 있던 시간으로 기록한다.
  flush(s);settleStory(s);watchStory(s,watch,false);
  s.outbox = (s.outbox || []).filter(m => m.threadId !== threadId);
  const reply = payload.replyTo ? s.messages.find(m => m.id === payload.replyTo && m.thread_id === threadId) : null;
  const storyTurn=threadId==='group' && validStory(s.story) ? interruptStory(s.story,Date.now(),text) : null;
  if(storyTurn)s.story=storyTurn.state;
  addMessage(s, threadId, 'user', text, { replyTo: reply?.id || null });
  s.turns.push(requestId); save(s);
  const cast = threadId === 'group' ? chooseCast({...s,cast:storyView(s.story).cast}, text, reply?.sender || null, names) : [threadId];
  const turn = storyTurn?.reply ? {messages:storyTurn.reply.map(([speaker,line])=>({speaker,text:renderStoryText(line,s.profile.nickname),reply_to:null})),signals:detectSignals(text)} : demoResponder(context(s, threadId, cast, text, reply?.id || null));
  enqueue(s, threadId, turn.messages, text);
  updateRelations(s, [...new Set(turn.messages.map(m => m.speaker))], turn.signals, text, storyTurn?.attentionTarget);
  s.turn_count += 1;
  if (threadId === 'group') maybeContact(s);
  if (watch && s.story) s.story = renewWatch(s.story, Date.now(), watch.viewer, watch.n);
  save(s); return snapshot(s);
}

// 여러 탭이 같은 저장분을 동시에 읽고 쓰면 한쪽 변경이 덮이거나 같은 대사가 두 번 만들어진다.
// 읽기→변경→저장을 탭 사이에서 한 번에 하나씩만 실행한다.
const exclusive = fn => globalThis.navigator?.locks?.request ? navigator.locks.request(`${KEY}:lock`, fn) : fn();
export const handle = (path, body, query) => exclusive(() => run(path, body, query));
async function run(path, body, query) {
  if (path === 'state') return snapshot(load(), query?.watch === 'group' ? parseWatch(query) : null);
  if (path === 'message') return sendMessage(body || {});
  const s = load(); flush(s); body ||= {};
  if (path === 'profile') {
    const nickname = asText(body.nickname, 16);
    if (!nickname) throw new Error('대화명을 한 글자 이상 적어줘.');
    const age = body.age === '' || body.age == null ? null : Number(body.age);
    if (age !== null && (!Number.isInteger(age) || age < 18 || age > 99)) throw new Error('성인만 참여할 수 있어. 나이를 확인해줘.');
    s.profile = { ...s.profile, nickname, age, status: asText(body.status, 80), ...profilePhotoUpdate(body, s.profile), onboarded: true };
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
  } else if (path === 'leave') {
    // 단톡 화면을 떠났다. 이 탭의 기록만 지운다.
    const watch = parseWatch(body), next = watch ? leaveWatch(s.story, Date.now(), watch.viewer, watch.n) : null;
    if (next) s.story = next;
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
