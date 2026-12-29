import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID, randomBytes } from 'node:crypto';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { profilePhotoUpdate } from './public/photo-gallery.js';
import { profiles, scenes, detectSignals, weights, chooseCast as coreChooseCast, demoResponder, defaultProfile, normalizeProfile, planDelivery, replyRhythms, contactReason } from "./public/core.js";
import { AppError, parse, createOpenAIResponder, validateTurn } from "./supabase/functions/_shared/ai.js";

import { renderStoryText, ensureStory, advanceStory, interruptStory, storyView, storyContext, attentionLevel, storyTyping, parseWatch, touchWatch, renewWatch, leaveWatch } from './public/story.js';
import { scheduledTyping, QUIET } from './public/pacing.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = resolve(ROOT, 'public');
const cards = JSON.parse(readFileSync(resolve(ROOT, 'design/runtime_character_cards.v1.json'), 'utf8'));
const characters = Object.assign(Object.create(null), Object.fromEntries(cards.characters.map(c => [c.id, c])));
export const characterIds = Object.keys(characters);
const names = Object.fromEntries(characterIds.map(id => [id, characters[id].public_card.nickname]));

export { scenes, detectSignals, demoResponder, createOpenAIResponder, validateTurn };
export const chooseCast = (state, text, replySender = null) => coreChooseCast(state, text, replySender, names);
const uuid = prefix => `${prefix}_${randomUUID()}`;
const asText = (value, max = 1000) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const dayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());

export function createStore(path = ':memory:', { legacySeed = false } = {}) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, profile TEXT NOT NULL, aliases TEXT NOT NULL DEFAULT '{}', scene INTEGER NOT NULL DEFAULT 0, day INTEGER NOT NULL DEFAULT 1, turn_count INTEGER NOT NULL DEFAULT 0, last_auto_turn INTEGER NOT NULL DEFAULT -9, auto_count INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS threads(session_id TEXT NOT NULL, id TEXT NOT NULL, read_seq INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(session_id,id));
    CREATE TABLE IF NOT EXISTS messages(seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, session_id TEXT NOT NULL, thread_id TEXT NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'text', reply_to TEXT, created_at INTEGER NOT NULL, display_time TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS message_lookup ON messages(session_id,thread_id,seq);
    CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY, session_id TEXT NOT NULL, thread_id TEXT NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL, reply_to TEXT, deliver_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS outbox_due ON outbox(session_id,deliver_at);
    CREATE TABLE IF NOT EXISTS relations(session_id TEXT NOT NULL, character_id TEXT NOT NULL, familiarity INTEGER NOT NULL DEFAULT 0, interest INTEGER NOT NULL DEFAULT 0, evidence TEXT NOT NULL DEFAULT '[]', contacted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(session_id,character_id));
    CREATE TABLE IF NOT EXISTS turns(session_id TEXT NOT NULL, request_id TEXT NOT NULL, thread_id TEXT NOT NULL, user_message_id TEXT NOT NULL, status TEXT NOT NULL, result TEXT, PRIMARY KEY(session_id,request_id));
    CREATE TABLE IF NOT EXISTS usage(session_id TEXT NOT NULL, day TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(session_id,day));
    CREATE TABLE IF NOT EXISTS feedback(id TEXT PRIMARY KEY, session_id TEXT NOT NULL, favorite TEXT, note TEXT NOT NULL, created_at INTEGER NOT NULL);`);
  if (!db.prepare('PRAGMA table_info(sessions)').all().some(c => c.name === 'story')) db.exec("ALTER TABLE sessions ADD COLUMN story TEXT");
  // 입력 시작 시각과 도착 뒤의 여백. 기존 예약분은 비어 있어도 그대로 도착한다.
  const outboxColumns = db.prepare('PRAGMA table_info(outbox)').all().map(c => c.name);
  for (const column of ['typing_at', 'quiet_ms']) if (!outboxColumns.includes(column)) db.exec(`ALTER TABLE outbox ADD COLUMN ${column} INTEGER`);
  const sql = (query, ...args) => db.prepare(query).run(...args);
  const get = (query, ...args) => db.prepare(query).get(...args);
  const all = (query, ...args) => db.prepare(query).all(...args);
  function transaction(fn) { db.exec('BEGIN'); try { const value = fn(); db.exec('COMMIT'); return value; } catch (e) { db.exec('ROLLBACK'); throw e; } }
  function session(id) { const row = get('SELECT * FROM sessions WHERE id=?', id); return row ? { ...row, profile: normalizeProfile(parse(row.profile)), aliases: parse(row.aliases), story: parse(row.story, null) } : null; }
  function message(sid, thread, sender, text, { kind = 'text', replyTo = null, at = Date.now() } = {}) {
    const state = session(sid); const id = uuid('msg');
    const count = get('SELECT COUNT(*) AS n FROM messages WHERE session_id=? AND thread_id=?', sid, thread).n;
    const [h, m] = scenes[state.scene].time.split(':').map(Number);
    const minute = (h * 60 + m + Math.floor(count / 8)) % 1440;
    const time = legacySeed ? `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}` : new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Seoul', hour:'2-digit', minute:'2-digit' }).format(new Date(at));
    sql('INSERT OR IGNORE INTO threads(session_id,id) VALUES(?,?)', sid, thread);
    sql('INSERT INTO messages(id,session_id,thread_id,sender,text,kind,reply_to,created_at,display_time) VALUES(?,?,?,?,?,?,?,?,?)', id, sid, thread, sender, text, kind, replyTo, at, time);
    return get('SELECT * FROM messages WHERE id=?', id);
  }
  function seed(sid) { for (const [sender, text, kind] of scenes[session(sid).scene].seed) message(sid, 'group', sender, text, { kind: kind || 'text' }); }
  function createSession() {
    const id = `sess_${randomBytes(24).toString('hex')}`;
    sql('INSERT INTO sessions(id,profile,created_at) VALUES(?,?,?)', id, JSON.stringify(defaultProfile()), Date.now());
    for (const cid of characterIds) sql('INSERT INTO relations(session_id,character_id) VALUES(?,?)', id, cid);
    if (legacySeed) seed(id); else sql('INSERT OR IGNORE INTO threads(session_id,id) VALUES(?,?)', id, 'group');
    return session(id);
  }
  return { db, sql, get, all, transaction, session, message, seed, createSession };
}

export function buildModelContext({ store, sessionId, threadId, cast, text, replyTo, initiating = false }) {
  const state = store.session(sessionId);
  const groupHistory = store.all('SELECT id,sender,text FROM messages WHERE session_id=? AND thread_id=? ORDER BY seq DESC LIMIT 24', sessionId, 'group').reverse();
  const ownHistory = threadId === 'group' ? [] : store.all('SELECT id,sender,text FROM messages WHERE session_id=? AND thread_id=? ORDER BY seq DESC LIMIT 18', sessionId, threadId).reverse();
  const isPrivate = threadId !== 'group';
  return {
    scene: state.story ? storyView(state.story) : { ...scenes[state.scene], seed: undefined, day: state.day },
    story: state.story ? storyContext(state.story, cast, Object.fromEntries(cast.map(id => [id, attentionLevel(store.get('SELECT familiarity,interest FROM relations WHERE session_id=? AND character_id=?', sessionId, id))]))) : null,
    player: { nickname: state.profile.nickname, age: state.profile.age },
    channel: isPrivate ? '개인톡' : '단톡',
    initiating,
    contact_reason: initiating ? contactReason(cast[0], parse(store.get('SELECT evidence FROM relations WHERE session_id=? AND character_id=?', sessionId, cast[0])?.evidence, [])) : null,
    characters: cast.map(id => isPrivate ? {
      id, ...characters[id].public_card, conversation_persona: characters[id].conversation_persona, messaging: replyRhythms[id], private: characters[id].own_private_card,
      relationship:{familiarity:store.get('SELECT familiarity FROM relations WHERE session_id=? AND character_id=?',sessionId,id)?.familiarity ?? 0},
      shared_memories: parse(store.get('SELECT evidence FROM relations WHERE session_id=? AND character_id=?', sessionId, id)?.evidence, []),
    } : { id, ...characters[id].public_card, conversation_persona: characters[id].conversation_persona, messaging: replyRhythms[id], attraction:characters[id].own_private_card?.preferences?.attracted_to, courtship_pace:characters[id].own_private_card?.preferences?.attraction_pace }),
    group_history: groupHistory.map(m => ({ ...m, text: m.text.slice(0, 450) })),
    own_private_history: ownHistory.map(m => ({ ...m, text: m.text.slice(0, 600) })),
    user_message: text,
    reply_to: replyTo,
    reply_target: replyTo ? store.get('SELECT id,sender,text FROM messages WHERE session_id=? AND thread_id=? AND id=?', sessionId, threadId, replyTo) || null : null,
  };
}

export function createApp({ databasePath, store: providedStore, responder, mode, maxSessionCalls, maxDailyCalls, delivery = true, stories = true, now = Date.now, random = Math.random } = {}) {
  const dataDir = resolve(ROOT, process.env.DATA_DIR || 'data');
  if (!providedStore && !databasePath) mkdirSync(dataDir, { recursive: true });
  const store = providedStore || createStore(databasePath || resolve(dataDir, 'sheshe.sqlite'), { legacySeed:!stories });
  const isDemo = mode ? mode === 'demo' : process.env.DEMO_MODE === 'true' || !process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-6-luna';
  const respond = responder || (isDemo ? demoResponder : createOpenAIResponder({ apiKey: process.env.OPENAI_API_KEY, model }));
  const perSession = maxSessionCalls ?? Number(process.env.MAX_SESSION_CALLS || 100);
  const perDay = maxDailyCalls ?? Number(process.env.MAX_DAILY_CALLS || 6000);
  const locks = new Map();

  const sceneFor = state => stories ? storyView(state.story, now()) : { ...scenes[state.scene], seed: undefined, day: state.day };
  function publicCharacter(id, state) {
    const card = characters[id].public_card;
    return { id, nickname: card.nickname, displayName: state.aliases[id] || card.nickname, age: card.age, job: card.job,
      status: profiles[id][0], bio: profiles[id][1], presence: sceneFor(state).cast.includes(id) ? profiles[id][2] : '잠시 자리 비움',
      active: sceneFor(state).cast.includes(id), avatar: avatarPath(id), photos: (characters[id].photos || [`avatars/${id}.jpg`]).map(p=>`/${p}?v=17`),
    };
  }
  function flush(sid) {
    store.transaction(() => {
      let quiet=0;
      for (const m of store.all('SELECT * FROM outbox WHERE session_id=? AND deliver_at<=? ORDER BY deliver_at,id', sid, now())) {
        // 자리를 비운 사이 도착한 답장은 재접속 시각이 아니라 원래 도착 시각으로 남긴다.
        store.message(sid, m.thread_id, m.sender, m.text, { replyTo: m.reply_to, at: m.deliver_at });
        if(m.thread_id==='group')quiet=Math.max(quiet,m.quiet_ms || QUIET.afterReply);
        store.sql('DELETE FROM outbox WHERE id=?', m.id);
      }
      const story=store.session(sid).story;
      if(quiet && story && !story.finished) {story.nextAt=Math.max(story.nextAt,now()+quiet);store.sql('UPDATE sessions SET story=? WHERE id=?',JSON.stringify(story),sid);}
    });
  }
  const groupLog = sid => store.all("SELECT sender,text,created_at FROM messages WHERE session_id=? AND thread_id='group' ORDER BY seq",sid);
  const saveStory = (sid,story) => store.sql('UPDATE sessions SET story=? WHERE id=?',JSON.stringify(story),sid);
  // 자동 단톡은 '단톡 화면을 보고 있다'는 신호(watch)가 온 요청에서만 진행한다.
  // 일반 상태 조회·읽음 처리·프로필 저장·초기 접속은 여기까지 오지 않는다. 진행했으면 true.
  //   advance=false  보고 있다는 사실만 기록한다(메시지 전송 요청). 대사는 도착시키지 않는다.
  function watchStory(sid, watch, { advance = true } = {}) {
    if (!stories || !watch) return false;
    return store.transaction(() => {
      const state=store.session(sid);
      if (!state.profile.onboarded) return false;
      // 진행도가 없을 때는 저장된 단톡 이력을 먼저 확인한다. 이력이 있으면 환영을 다시 시작하지 않는다.
      const current=ensureStory(state.story,now(),()=>groupLog(sid));
      const seen=touchWatch(current,now(),state.profile.nickname,watch.viewer,watch.n);
      if (seen.stale) { if (current!==state.story) saveStory(sid,current); return false; } // 방을 떠난 뒤 늦게 도착한 신호
      let next={state:seen.state,messages:[]};
      if (advance && seen.advance) {
        const busyUntil=store.get("SELECT MAX(deliver_at) AS n FROM outbox WHERE session_id=? AND thread_id='group'",sid)?.n || 0;
        const pending=Boolean(store.get("SELECT 1 FROM turns t JOIN messages m ON m.id=t.user_message_id WHERE t.session_id=? AND t.thread_id='group' AND t.status='pending' AND m.created_at>?",sid,now()-90000));
        const recent=store.all("SELECT id,sender,text FROM messages WHERE session_id=? AND thread_id='group' ORDER BY seq DESC LIMIT 12",sid).reverse();
        next=advanceStory(seen.state,now(),state.profile.nickname,{busyUntil,pending,recent});
      }
      // 순번(line)은 이 저장과 같은 트랜잭션에서 메시지가 실제로 들어갈 때만 넘어간다.
      for (const m of next.messages) store.message(sid,'group',m.sender,m.text,{at:m.at,replyTo:m.reply_to});
      saveStory(sid,next.state);
      return true;
    });
  }
  // 진행도가 없거나 구버전이면 위치만 바로잡는다. 대사는 보내지 않는다.
  function settleStory(sid) {
    if (!stories) return;
    const state=store.session(sid);
    if (!state.profile.onboarded) return;
    const current=ensureStory(state.story,now(),()=>groupLog(sid));
    if (current!==state.story) saveStory(sid,current);
  }
  function leaveStory(sid, watch) {
    if (!stories || !watch) return;
    const next=leaveWatch(store.session(sid).story,now(),watch.viewer,watch.n);
    if (next) saveStory(sid,next);
  }
  function interrupt(sid,text) {
    if (!stories) return null;
    const state=store.session(sid);
    if (!state.story) return null;
    const next=interruptStory(state.story,now(),text);
    store.sql('UPDATE sessions SET story=? WHERE id=?',JSON.stringify(next.state),sid);
    return next.reply ? {messages:next.reply.map(([speaker,text])=>({speaker,text:renderStoryText(text,state.profile.nickname),reply_to:null})),target:next.attentionTarget} : null;
  }
  function enqueue(sid, threadId, messages, { prior = '', elapsed = 0 } = {}) {
    if (!delivery) {
      for (const m of messages) store.message(sid, threadId, m.speaker, m.text, { replyTo: m.reply_to });
      return;
    }
    const state = store.session(sid);
    for (const m of planDelivery(messages, stories ? sceneFor(state) : state.scene, { now: now(), random, prior, elapsed, nickname: state.profile.nickname })) {
      store.sql('INSERT INTO outbox(id,session_id,thread_id,sender,text,reply_to,deliver_at,typing_at,quiet_ms) VALUES(?,?,?,?,?,?,?,?,?)', uuid('out'), sid, threadId, m.speaker, m.text, m.reply_to, m.deliver_at, m.typing_at, m.quiet_ms);
    }
  }
  // 입력 중 구간은 실시간 입력 상태가 아니라 도착 일정에서 추정한 값이다. 인물과 시각만 내보내고 대사는 보내지 않는다.
  function typing(sid, state, watching) {
    const queued = store.all('SELECT thread_id AS threadId, sender, typing_at AS "from", deliver_at AS until FROM outbox WHERE session_id=? ORDER BY deliver_at,id', sid);
    const held = queued.some(m => m.threadId === 'group') || Boolean(store.get("SELECT 1 FROM turns t JOIN messages m ON m.id=t.user_message_id WHERE t.session_id=? AND t.thread_id='group' AND t.status='pending' AND m.created_at>?", sid, now()-90000));
    // 준비된 대화의 입력 중은 단톡을 보고 있는 화면에만 내보낸다.
    const next = stories && watching && !held && state.profile.onboarded ? storyTyping(state.story, state.profile.nickname) : null;
    return scheduledTyping([...queued, ...(next ? [{ threadId: 'group', auto: true, ...next }] : [])]);
  }
  // watch: 이 요청을 보낸 화면이 지금 단톡을 보고 있다는 신호 { viewer, n }. 없으면 자동 단톡은 진행하지 않는다.
  function snapshot(sid, watch = null) {
    flush(sid);
    const watching = watchStory(sid, watch);
    const state = store.session(sid);
    const messages = store.all('SELECT * FROM (SELECT * FROM messages WHERE session_id=? ORDER BY seq DESC LIMIT 1200) ORDER BY seq', sid);
    const threads = store.all('SELECT * FROM threads WHERE session_id=?', sid).map(thread => {
      const own = messages.filter(m => m.thread_id === thread.id);
      const last = own.at(-1);
      return { id: thread.id, kind: thread.id === 'group' ? 'group' : 'dm', characterId: thread.id === 'group' ? null : thread.id,
        readSeq: thread.read_seq, unread: own.filter(m => m.seq > thread.read_seq && m.sender !== 'user').length, lastMessage: last || null,
      };
    }).sort((a, b) => (a.id === 'group' ? -1 : b.id === 'group' ? 1 : (b.lastMessage?.seq || 0) - (a.lastMessage?.seq || 0)));
    const usage = store.get('SELECT calls FROM usage WHERE session_id=? AND day=?', sid, dayKey());
    return { profile: state.profile, aliases: state.aliases, characters: characterIds.map(id => publicCharacter(id, state)), threads, messages,
      scene: sceneFor(state),
      pendingReplies: [...store.all('SELECT thread_id AS threadId, MIN(deliver_at) AS deliverAt FROM outbox WHERE session_id=? GROUP BY thread_id', sid), ...(watching && state.story && !state.story.finished ? [{threadId:'group',deliverAt:state.story.nextAt,auto:true}] : [])],
      typing: typing(sid, state, watching), watching, now: now(),
      mode: isDemo ? 'demo' : 'live', remaining: Math.max(0, perSession - (usage?.calls || 0)),
    };
  }
  function reserve(sid) {
    const day = dayKey();
    store.transaction(() => {
      const used = store.get('SELECT calls FROM usage WHERE session_id=? AND day=?', sid, day)?.calls || 0;
      const total = store.get('SELECT SUM(calls) AS n FROM usage WHERE day=?', day)?.n || 0;
      if (used >= perSession) throw new AppError(429, '오늘 체험 대화를 다 나눴어. 내일 다시 만나자.', 'SESSION_LIMIT');
      if (total >= perDay) throw new AppError(429, '오늘의 전체 체험이 마감됐어. 내일 다시 만나자.', 'DAILY_LIMIT');
      store.sql('INSERT INTO usage(session_id,day,calls) VALUES(?,?,1) ON CONFLICT(session_id,day) DO UPDATE SET calls=calls+1', sid, day);
    });
  }
  async function generate(sid, context) {
    reserve(sid);
    const raw = await respond(context);
    store.sql('UPDATE usage SET input_tokens=input_tokens+?, output_tokens=output_tokens+? WHERE session_id=? AND day=?', Number(raw.usage?.input_tokens || 0), Number(raw.usage?.output_tokens || 0), sid, dayKey());
    return validateTurn(raw, context);
  }
  function updateRelations(sid, cast, signals, text, attentionTarget=null) {
    for (const id of cast) {
      const r = store.get('SELECT * FROM relations WHERE session_id=? AND character_id=?', sid, id);
      let points = signals.reduce((n, s) => n + (weights[id][s.trait] || 0), 0) + (id===attentionTarget ? 2 : 0);
      if (id === 'dongdong' && r.familiarity >= 3 && signals.some(s => s.trait === 'direct_interest')) {
        const previous = parse(r.evidence, []).filter(e => e.traits?.includes('direct_interest')).length;
        if (previous >= 1) points = -4;
      }
      const evidence = [...parse(r.evidence, []), { text: text.slice(0, 180), traits: signals.map(s => s.trait), value_evidence:signals.find(s => s.trait === `values_${id}`)?.evidence || null }].slice(-8);
      store.sql('UPDATE relations SET familiarity=familiarity+1, interest=?, evidence=? WHERE session_id=? AND character_id=?', Math.max(0, Math.min(30, r.interest + Math.max(-4, Math.min(3, points)))), JSON.stringify(evidence), sid, id);
    }
  }
  async function maybeContact(sid) {
    const state = store.session(sid);
    if (state.auto_count >= 2 || state.turn_count - state.last_auto_turn < 3) return;
    const eligible = store.all('SELECT * FROM relations WHERE session_id=? AND familiarity>=2 AND interest>=4 AND contacted=0 ORDER BY interest DESC, familiarity DESC', sid)
      .filter(r => r.character_id !== 'cell' && !store.get('SELECT id FROM threads WHERE session_id=? AND id=?', sid, r.character_id));
    const selected = eligible[0]; if (!selected) return;
    const id = selected.character_id;
    const context = buildModelContext({ store, sessionId: sid, threadId: id, cast: [id], text: '', replyTo: null, initiating: true });
    try {
      const turn = await generate(sid, context);
      enqueue(sid, id, turn.messages);
      store.sql('UPDATE relations SET contacted=1 WHERE session_id=? AND character_id=?', sid, id);
      store.sql('UPDATE sessions SET auto_count=auto_count+1,last_auto_turn=turn_count WHERE id=?', sid);
    } catch { /* A failed optional first DM never erases the successful group turn. */ }
  }
  async function sendMessage(sid, payload) {
    const threadId = asText(payload.threadId, 40);
    const text = asText(payload.text, 1000);
    const requestId = asText(payload.requestId, 100);
    if (!text) throw new AppError(400, '보낼 이야기를 적어줘.', 'EMPTY_MESSAGE');
    if (!requestId || !/^[a-zA-Z0-9_-]{8,100}$/.test(requestId)) throw new AppError(400, '메시지를 다시 보내줘.', 'INVALID_REQUEST');
    if (threadId !== 'group' && !characters[threadId]) throw new AppError(404, '대화방을 찾지 못했어.');
    const started = now();
    const watch = threadId === 'group' ? parseWatch(payload.watch) : null;
    flush(sid);
    // 전송은 준비된 대사를 진행시키지 않는다. 진행도만 바로잡고, 단톡을 보며 보낸 경우 보고 있던 시간으로 기록한다.
    settleStory(sid);
    watchStory(sid, watch, { advance: false });
    const prior = store.get('SELECT * FROM turns WHERE session_id=? AND request_id=?', sid, requestId);
    if (prior?.status === 'done') return snapshot(sid);
    let userMessage, scripted = null;
    if (prior) {
      userMessage = store.get('SELECT * FROM messages WHERE id=? AND session_id=?', prior.user_message_id, sid);
      if (!userMessage || prior.thread_id !== threadId || userMessage.text !== text) throw new AppError(409, '메시지 내용이 바뀌었어. 새로 보내줘.');
    } else {
      store.sql('DELETE FROM outbox WHERE session_id=? AND thread_id=?', sid, threadId);
      const reply = payload.replyTo ? store.get('SELECT id,sender FROM messages WHERE id=? AND session_id=? AND thread_id=?', asText(payload.replyTo, 100), sid, threadId) : null;
      if (threadId==='group') scripted=interrupt(sid,text);
      userMessage = store.message(sid, threadId, 'user', text, { replyTo: reply?.id || null });
      store.sql('INSERT INTO turns(session_id,request_id,thread_id,user_message_id,status) VALUES(?,?,?,?,?)', sid, requestId, threadId, userMessage.id, 'pending');
    }
    try {
      const state = store.session(sid);
      const replied = userMessage.reply_to ? store.get('SELECT sender FROM messages WHERE id=? AND session_id=?', userMessage.reply_to, sid)?.sender : null;
      const cast = threadId === 'group' ? chooseCast({ ...state, cast:stories ? sceneFor(state).cast : undefined }, text, replied) : [threadId];
      const context = buildModelContext({ store, sessionId: sid, threadId, cast, text, replyTo: userMessage.reply_to });
      const turn = scripted ? {messages:scripted.messages, signals:detectSignals(text)} : await generate(sid, context);
      store.transaction(() => {
        enqueue(sid, threadId, turn.messages, { prior: text, elapsed: now() - started });
        updateRelations(sid, [...new Set(turn.messages.map(m => m.speaker))], turn.signals, text, scripted?.target);
        store.sql('UPDATE sessions SET turn_count=turn_count+1 WHERE id=?', sid);
        store.sql('UPDATE turns SET status=? WHERE session_id=? AND request_id=?', 'done', sid, requestId);
      });
      if (threadId === 'group') await maybeContact(sid);
      // 답장을 기다리는 동안에도 방을 보고 있었다.
      if (stories && watch) { const story = store.session(sid).story, kept = story ? renewWatch(story, now(), watch.viewer, watch.n) : story; if (kept !== story) saveStory(sid, kept); }
      return snapshot(sid);
    } catch (error) {
      store.sql('UPDATE turns SET status=? WHERE session_id=? AND request_id=?', 'failed', sid, requestId);
      throw error;
    }
  }
  async function locked(sid, fn) {
    const previous = locks.get(sid) || Promise.resolve();
    const current = previous.catch(() => {}).then(fn); locks.set(sid, current);
    try { return await current; } finally { if (locks.get(sid) === current) locks.delete(sid); }
  }
  async function handler(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'");
    try {
      if (url.pathname.startsWith('/api/')) {
        if (req.method === 'POST' && req.headers.origin && req.headers.origin !== `http://${req.headers.host}` && req.headers.origin !== `https://${req.headers.host}` && req.headers.origin !== process.env.PUBLIC_ORIGIN) throw new AppError(403, '접근할 수 없는 요청이야.');
        const cookie = /(?:^|;\s*)sheshe_session=(sess_[a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
        const state = cookie && store.session(cookie) || store.createSession();
        // 같은 브라우저로 계속 들어오는 동안에는 만료를 미뤄 세션(대화)이 이어지게 한다.
        if (!cookie || cookie !== state.id || url.pathname === '/api/state') res.setHeader('Set-Cookie', `sheshe_session=${state.id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${req.socket.encrypted || process.env.COOKIE_SECURE === 'true' ? '; Secure' : ''}`);
        const sid = state.id;
        if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, snapshot(sid, url.searchParams.get('watch') === 'group' ? parseWatch({ viewer: url.searchParams.get('viewer'), n: url.searchParams.get('n') }) : null));
        if (req.method !== 'POST') throw new AppError(404, '찾을 수 없는 요청이야.');
        if (!String(req.headers['content-type']).startsWith('application/json')) throw new AppError(415, '요청 형식이 맞지 않아.');
        const body = await readBody(req);
        if (url.pathname === '/api/message') return json(res, 200, await locked(sid, () => sendMessage(sid, body)));
        return await locked(sid, () => {
          if (url.pathname === '/api/profile') {
            const nickname = asText(body.nickname, 16);
            if (!nickname) throw new AppError(400, '대화명을 한 글자 이상 적어줘.');
            const age = body.age === '' || body.age == null ? null : Number(body.age);
            if (age !== null && (!Number.isInteger(age) || age < 18 || age > 99)) throw new AppError(400, '성인만 참여할 수 있어. 나이를 확인해줘.');
            const photoUpdate = profilePhotoUpdate(body, state.profile);
            const profile = { ...store.session(sid).profile, nickname, age, status: asText(body.status, 80), ...photoUpdate, onboarded: true };
            store.sql('UPDATE sessions SET profile=? WHERE id=?', JSON.stringify(profile), sid);
          } else if (url.pathname === '/api/alias') {
            if (!characters[body.characterId]) throw new AppError(400, '친구를 찾을 수 없어.');
            const aliases = store.session(sid).aliases; const alias = asText(body.alias, 20);
            if (alias) aliases[body.characterId] = alias; else delete aliases[body.characterId];
            store.sql('UPDATE sessions SET aliases=? WHERE id=?', JSON.stringify(aliases), sid);
          } else if (url.pathname === '/api/thread') {
            if (!characters[body.characterId]) throw new AppError(404, '친구를 찾을 수 없어.');
            store.sql('INSERT OR IGNORE INTO threads(session_id,id) VALUES(?,?)', sid, body.characterId);
          } else if (url.pathname === '/api/read') {
            const latest = store.get('SELECT MAX(seq) AS n FROM messages WHERE session_id=? AND thread_id=?', sid, asText(body.threadId, 40))?.n || 0;
            const through = Number.isSafeInteger(body.throughSeq) ? Math.max(0, Math.min(body.throughSeq, latest)) : latest;
            store.sql('UPDATE threads SET read_seq=MAX(read_seq,?) WHERE session_id=? AND id=?', through, sid, asText(body.threadId, 40));
          } else if (url.pathname === '/api/leave') {
            // 단톡 화면을 떠났다(다른 화면·탭 숨김·종료). 이 탭의 기록만 지운다.
            leaveStory(sid, parseWatch(body));
          } else if (url.pathname === '/api/scene') {
            if (stories) throw new AppError(410,'대화는 시간에 따라 자연스럽게 이어져.','AUTOMATIC_STORY');
            store.sql('DELETE FROM outbox WHERE session_id=? AND thread_id=?', sid, 'group');
            const fresh = store.session(sid); const next = (fresh.scene + 1) % scenes.length;
            store.sql('UPDATE sessions SET scene=?,day=day+? WHERE id=?', next, next === 0 ? 1 : 0, sid); store.seed(sid);
          } else if (url.pathname === '/api/feedback') {
            const note = asText(body.note, 1500); if (!note) throw new AppError(400, '한마디만 적어줘.');
            const favorite = characters[body.favorite] ? body.favorite : null;
            store.sql('INSERT INTO feedback(id,session_id,favorite,note,created_at) VALUES(?,?,?,?,?)', uuid('feedback'), sid, favorite, note, Date.now());
            return json(res, 200, { ok: true });
          } else if (url.pathname === '/api/reset') {
            store.transaction(() => {
              for (const table of ['outbox', 'threads', 'messages', 'relations', 'turns']) store.sql(`DELETE FROM ${table} WHERE session_id=?`, sid);
              store.sql('UPDATE sessions SET scene=0,day=1,turn_count=0,last_auto_turn=-9,auto_count=0,story=NULL WHERE id=?', sid);
              for (const cid of characterIds) store.sql('INSERT INTO relations(session_id,character_id) VALUES(?,?)', sid, cid);
              if (!stories) store.seed(sid); else store.sql('INSERT INTO threads(session_id,id) VALUES(?,?)',sid,'group');
            });
          } else throw new AppError(404, '찾을 수 없는 요청이야.');
          return json(res, 200, snapshot(sid));
        });
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new AppError(405, '지원하지 않는 요청이야.');
      let pathname; try { pathname = decodeURIComponent(url.pathname); } catch { throw new AppError(400, '주소를 확인해줘.'); }
      if (pathname.includes('\0') || pathname.includes('\\') || pathname.split('/').some(p => p.startsWith('.'))) throw new AppError(404, '찾을 수 없는 페이지야.');
      if (pathname === '/') pathname = '/index.html';
      const path = resolve(PUBLIC, `.${pathname}`);
      if (!path.startsWith(PUBLIC + sep)) throw new AppError(404, '찾을 수 없는 페이지야.');
      const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }[extname(path)];
      if (!mime) throw new AppError(404, '찾을 수 없는 파일이야.');
      const bytes = await readFile(path).catch(() => { throw new AppError(404, '찾을 수 없는 파일이야.'); });
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': /\.(png|jpg|jpeg|webp)$/.test(path) ? 'public, max-age=86400' : 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (error) { return json(res, error.status || 500, { error: error.status ? error.message : '잠깐 문제가 생겼어. 다시 시도해줘.', code: error.code || 'ERROR' }); }
  }
  return { handler, store, snapshot, sendMessage, leave: (sid, watch) => leaveStory(sid, parseWatch(watch)), mode: isDemo ? 'demo' : 'live' };
}

function avatarPath(id) { for (const ext of ['png', 'webp', 'jpg', 'jpeg']) if (existsSync(resolve(PUBLIC, 'avatars', `${id}.${ext}`))) return `/avatars/${id}.${ext}?v=17`; return `/avatars/${id}.png`; }
function json(res, status, body) { if (res.writableEnded) return; res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); }
async function readBody(req) {
  let length = 0; const chunks = [];
  for await (const chunk of req) { length += chunk.length; if (length > 350000) throw new AppError(413, '내용이 너무 커. 조금 줄여줘.'); chunks.push(chunk); }
  try { const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error(); return body; } catch { throw new AppError(400, '요청 내용을 읽지 못했어.'); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApp(); const port = Number(process.env.PORT || 3000); const host = process.env.HOST || '0.0.0.0';
  http.createServer(app.handler).listen(port, host, () => {
    console.log(`sheshe · ${app.mode === 'demo' ? '데모 모드' : 'GPT-6 Luna 연결 모드'}\nLocal: http://localhost:${port}`);
    for (const nic of Object.values(networkInterfaces()).flat()) if (nic && nic.family === 'IPv4' && !nic.internal) console.log(`Network: http://${nic.address}:${port}`);
  });
}
