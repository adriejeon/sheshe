// server.mjs의 /api/* 동작을 Postgres(sheshe_* 함수) 위에서 그대로 수행한다.
// 런타임에 의존하지 않는다: rpc(fn, args)와 respond(context)만 주입받는다.
// userId는 반드시 검증된 토큰에서 온 값이어야 한다(http.js 참고). 본문 값은 신뢰하지 않는다.
import { AppError, validateTurn } from './ai.js';
import { profilePhotoUpdate } from './generated/photo-gallery.js';
import { profiles, scenes, weights, detectSignals, chooseCast, defaultProfile, normalizeProfile, planDelivery, replyRhythms, contactReason } from './generated/core.js';

import { renderStoryText, ensureStory, validStory, advanceStory, interruptStory, storyView, storyContext, attentionLevel, storyTyping, parseWatch, touchWatch, renewWatch, leaveWatch } from './generated/story.js';
import { scheduledTyping } from './generated/pacing.js';

const asText = (value, max = 1000) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const times = scenes.map(s => s.time);
const seedItems = index => scenes[index].seed.map(([sender, text, kind]) => ({ sender, text, kind: kind || 'text' }));

export function createEngine({ rpc, respond, cards, mode = 'demo', perUser = 100, perDay = 6000, sleep = ms => new Promise(r => setTimeout(r, ms)), busyWaits = 30, delivery = true, stories = true, now = Date.now, random = Math.random }) {
  const characters = Object.assign(Object.create(null), Object.fromEntries(cards.map(c => [c.id, c])));
  const characterIds = cards.map(c => c.id);
  const names = Object.fromEntries(cards.map(c => [c.id, c.public_card.nickname]));
  const ensure = userId => rpc('sheshe_ensure_session', { p_user: userId, p_profile: defaultProfile(), p_characters: characterIds, p_seed: stories ? [] : seedItems(0), p_times: times });

  const sceneFor = state => stories ? storyView(state.story,now()) : { ...scenes[state.scene],seed:undefined,day:state.day };
  // 자동 단톡은 '단톡 화면을 보고 있다'는 신호(watch: { viewer, n })가 온 요청에서만 진행한다.
  // 일반 상태 조회·읽음 처리·프로필 저장·초기 접속에서는 진행도를 읽기만 한다(status.watching=false).
  //   advance=false  보고 있다는 사실만 기록한다(메시지 전송 요청). 대사는 도착시키지 않는다.
  // 상태 비교와 메시지 삽입은 sheshe_story_save 한 트랜잭션이라 여러 탭이 동시에 와도 한 대사는 한 번만 저장된다.
  async function tickStory(userId, watch = null, { advance = true, settle = false } = {}) {
    if (!stories) return null;
    for (let attempt = 0; ; attempt++) {
      const status=await rpc('sheshe_story_status',{p_user:userId});
      status.watching=false;
      if(!status.profile.onboarded || !watch && !settle)return status;
      // 진행도가 없으면 저장된 단톡 이력을 먼저 읽는다. 이력이 있으면 환영을 다시 시작하지 않는다.
      // 명시적으로 빈 recent는 단톡 이력이 없다는 서버 확인이다. 구버전 DB와 기존 이력의 복원은 유지한다.
      const history=validStory(status.story) || Array.isArray(status.recent) && status.recent.length===0
        ? [] : (await rpc('sheshe_snapshot',{p_user:userId})).messages.filter(m=>m.thread_id==='group');
      const current=ensureStory(status.story,now(),()=>history);
      const seen=watch ? touchWatch(current,now(),status.profile.nickname,watch.viewer,watch.n) : {state:current,stale:true,advance:false};
      // status.recent(최근 단톡 메시지)는 20261223020000_story_presence.sql 이후에만 온다. 없으면 답장 연결 대신 이름을 넣은 문장을 쓴다.
      const next=advance && seen.advance ? advanceStory(seen.state,now(),status.profile.nickname,{busyUntil:status.busyUntil,pending:status.pending,recent:status.recent || null}) : {state:seen.state,messages:[]};
      if(JSON.stringify(next.state)===JSON.stringify(status.story)) return status;
      if(await rpc('sheshe_story_save',{p_user:userId,p_expected:status.story,p_next:next.state,p_messages:next.messages})) {
        status.story=next.state;status.watching=!seen.stale;
        return status;
      }
      // 다른 요청이 먼저 진행도를 바꿨다. 한 번만 다시 읽어 맞춘다. 그래도 어긋나면 이번 요청은 진행하지 않는다.
      if(attempt>=1) { const fresh=await rpc('sheshe_story_status',{p_user:userId}); fresh.watching=false; return fresh; }
    }
  }
  async function editWatch(userId, change) {
    if(!stories)return;
    for(let i=0;i<2;i++) {
      const status=await rpc('sheshe_story_status',{p_user:userId});
      const next=status.story ? change(status.story) : null;
      if(!next || next===status.story)return;
      if(await rpc('sheshe_story_save',{p_user:userId,p_expected:status.story,p_next:next,p_messages:[],p_interrupt:true}))return;
    }
  }
  async function interrupt(userId,text) {
    if(!stories)return null;
    for(let i=0;i<3;i++) {
      const status=await rpc('sheshe_story_status',{p_user:userId});if(!validStory(status.story))return null;
      const next=interruptStory(status.story,now(),text);
      if(await rpc('sheshe_story_save',{p_user:userId,p_expected:status.story,p_next:next.state,p_messages:[],p_interrupt:true}))
        return next.reply ? {messages:next.reply.map(([speaker,text])=>({speaker,text:renderStoryText(text,status.profile.nickname),reply_to:null})),target:next.attentionTarget} : null;
    }
    throw new AppError(409,'대화를 한 번 더 확인해줘.','STORY_BUSY');
  }
  async function snapshot(userId, watch = null) {
    await rpc('sheshe_flush_outbox', { p_user: userId });
    const status = await tickStory(userId, watch);
    const watching = Boolean(status?.watching);
    // 두 조회는 대화 진행을 저장한 뒤의 독립적인 읽기다. 왕복을 차례로 기다리지 않는다.
    const [data, queued] = await Promise.all([
      rpc('sheshe_snapshot', { p_user: userId }),
      rpc('sheshe_pending_replies', { p_user: userId }),
    ]);
    const state = data.session; const cast = sceneFor(state).cast; const messages = data.messages;
    const threads = data.threads.map(thread => {
      const own = messages.filter(m => m.thread_id === thread.id);
      return { id: thread.id, kind: thread.id === 'group' ? 'group' : 'dm', characterId: thread.id === 'group' ? null : thread.id,
        readSeq: thread.read_seq, unread: own.filter(m => m.seq > thread.read_seq && m.sender !== 'user').length, lastMessage: own.at(-1) || null };
    }).sort((a, b) => (a.id === 'group' ? -1 : b.id === 'group' ? 1 : (b.lastMessage?.seq || 0) - (a.lastMessage?.seq || 0)));
    // 방마다 가장 먼저 도착할 예약 한 건: 도착 시각과, 있으면 인물·입력 시작 시각(대사 내용은 가져오지 않는다).
    // 입력 중 구간은 실시간 입력 상태가 아니라 도착 일정에서 추정한 값이다.
    const held = queued.some(m => m.threadId === 'group') || Boolean(status?.pending);
    const profile = normalizeProfile(state.profile);
    // 준비된 대화의 입력 중과 다음 도착 시각은 단톡을 보고 있는 화면에만 내보낸다.
    const nextLine = stories && watching && !held && profile.onboarded && validStory(state.story) ? storyTyping(state.story, profile.nickname) : null;
    return { profile, aliases: state.aliases,
      characters: characterIds.map(id => { const card = characters[id].public_card; return { id, nickname: card.nickname, displayName: state.aliases[id] || card.nickname, age: card.age, job: card.job,
        status: profiles[id][0], bio: profiles[id][1], presence: cast.includes(id) ? profiles[id][2] : '잠시 자리 비움', active: cast.includes(id), avatar: characters[id].avatar, photos: characters[id].photos || [characters[id].avatar] }; }),
      pendingReplies: [...queued.map(m => ({ threadId:m.threadId, deliverAt:m.deliverAt })), ...(watching && validStory(state.story) && !state.story.finished ? [{threadId:'group',deliverAt:state.story.nextAt,auto:true}] : [])],
      typing: scheduledTyping([...queued.map(m => ({ threadId:m.threadId, sender:m.sender, from:m.typingAt, until:m.deliverAt })), ...(nextLine ? [{ threadId:'group', auto:true, ...nextLine }] : [])]), watching, now: now(),
      threads, messages, scene: sceneFor(state),
      mode, remaining: Math.max(0, perUser - (data.calls || 0)),
    };
  }

  function buildContext(state, threadId, cast, text, replyTo, history, initiating = false) {
    const isPrivate = threadId !== 'group';
    return {
      scene: sceneFor(state),
      story: stories ? storyContext(state.story,cast,Object.fromEntries(cast.map(id=>[id,attentionLevel(history.relations[id])]))) : null,
      player: { nickname: state.profile.nickname, age: state.profile.age },
      channel: isPrivate ? '개인톡' : '단톡', initiating,
      contact_reason: initiating ? contactReason(cast[0],history.relations[cast[0]]?.evidence || []) : null,
      characters: cast.map(id => isPrivate
        ? { id, ...characters[id].public_card, conversation_persona: characters[id].conversation_persona, messaging: replyRhythms[id], private: characters[id].own_private_card, relationship:{familiarity:history.relations[id]?.familiarity ?? 0}, shared_memories: history.relations[id]?.evidence || [] }
        : { id, ...characters[id].public_card, conversation_persona: characters[id].conversation_persona, messaging: replyRhythms[id], attraction:characters[id].own_private_card?.preferences?.attracted_to, courtship_pace:characters[id].own_private_card?.preferences?.attraction_pace }),
      group_history: history.group_history.map(m => ({ ...m, text: m.text.slice(0, 450) })),
      own_private_history: history.own_history.map(m => ({ ...m, text: m.text.slice(0, 600) })),
      user_message: text, reply_to: replyTo,
      reply_target: history.reply_target || null,
    };
  }

  // prior: 답장이 읽을 사용자 발언, elapsed: 이미 생성에 쓴 시간(대기를 중복해 더하지 않는다).
  const outgoing = (messages, state, { prior = '', elapsed = 0 } = {}) => (delivery ? planDelivery(messages, stories ? sceneFor(state) : state.scene, { now: now(), random, prior, elapsed, nickname: state.profile?.nickname || '' }) : messages)
    .map(m => ({ sender: m.speaker, text: m.text, reply_to: m.reply_to, ...(m.deliver_at ? { deliver_at: m.deliver_at, typing_at: m.typing_at, quiet_ms: m.quiet_ms } : {}) }));

  async function generate(userId, context) {
    const reserved = await rpc('sheshe_reserve_call', { p_user: userId, p_per_user: perUser, p_per_day: perDay });
    if (reserved === 'session_limit') throw new AppError(429, '오늘 체험 대화를 다 나눴어. 내일 다시 만나자.', 'SESSION_LIMIT');
    if (reserved === 'daily_limit') throw new AppError(429, '오늘의 전체 체험이 마감됐어. 내일 다시 만나자.', 'DAILY_LIMIT');
    if (reserved !== 'ok') throw new Error('reserve');
    const raw = await respond(context);
    await rpc('sheshe_record_usage', { p_user: userId, p_input: Number(raw.usage?.input_tokens || 0), p_output: Number(raw.usage?.output_tokens || 0) });
    return validateTurn(raw, context);
  }

  function relationUpdates(speakers, signals, text, relations, attentionTarget=null) {
    return speakers.map(id => {
      const r = relations[id] || { familiarity: 0, interest: 0, evidence: [] };
      let delta = signals.reduce((n, s) => n + (weights[id][s.trait] || 0), 0) + (id===attentionTarget ? 2 : 0);
      if (id === 'dongdong' && r.familiarity >= 3 && signals.some(s => s.trait === 'direct_interest') && r.evidence.some(e => e.traits?.includes('direct_interest'))) delta = -4;
      return { id, delta: Math.max(-4, Math.min(3, delta)), entry: { text: text.slice(0, 180), traits: signals.map(s => s.trait), value_evidence:signals.find(s => s.trait === `values_${id}`)?.evidence || null } };
    });
  }

  async function maybeContact(userId, state) {
    try {
      const id = await rpc('sheshe_contact_candidate', { p_user: userId, p_excluded: ['cell'] });
      if (!id || !characters[id]) return;
      const history = await rpc('sheshe_context', { p_user: userId, p_thread: id, p_cast: [id] });
      const turn = await generate(userId, buildContext(state, id, [id], '', null, history, true));
      await rpc('sheshe_auto_contact', { p_user: userId, p_character: id, p_messages: outgoing(turn.messages, state), p_times: times });
    } catch { /* 선택적인 선톡 실패가 이미 성공한 단톡 턴을 지우지 않는다. */ }
  }

  async function sendMessage(userId, state, payload) {
    const threadId = asText(payload.threadId, 40), text = asText(payload.text, 1000), requestId = asText(payload.requestId, 100);
    if (!text) throw new AppError(400, '보낼 이야기를 적어줘.', 'EMPTY_MESSAGE');
    if (!requestId || !/^[a-zA-Z0-9_-]{8,100}$/.test(requestId)) throw new AppError(400, '메시지를 다시 보내줘.', 'INVALID_REQUEST');
    if (threadId !== 'group' && !characters[threadId]) throw new AppError(404, '대화방을 찾지 못했어.');
    const begin = () => rpc('sheshe_begin_turn', { p_user: userId, p_request_id: requestId, p_thread: threadId, p_text: text, p_reply_to: payload.replyTo ? asText(payload.replyTo, 100) : null, p_times: times });
    const started = now();
    let turnState = await begin();
    // 같은 요청이 이미 처리 중이면 끝날 때까지 기다린다(AI를 한 번만 호출).
    for (let i = 0; turnState.status === 'busy' && i < busyWaits; i++) { await sleep(1000); turnState = await begin(); }
    if (turnState.status === 'done') return snapshot(userId);
    if (turnState.status === 'conflict') throw new AppError(409, '메시지 내용이 바뀌었어. 새로 보내줘.');
    if (turnState.status !== 'run') throw new AppError(409, '메시지를 다시 보내줘.', 'TURN_BUSY');
    try {
      const scripted=threadId==='group' ? await interrupt(userId,text) : null;
      if(stories)state={...state,...await rpc('sheshe_story_status',{p_user:userId})};
      const cast = scripted ? [...new Set(scripted.messages.map(m=>m.speaker))] : threadId === 'group' ? chooseCast({...state,cast:stories ? sceneFor(state).cast : undefined}, text, turnState.reply_sender || null, names) : [threadId];
      const history = await rpc('sheshe_context', { p_user: userId, p_thread: threadId, p_cast: cast });
      history.reply_target = turnState.reply_target || null;
      const turn = scripted ? {messages:scripted.messages,signals:detectSignals(text)} : await generate(userId, buildContext(state, threadId, cast, text, turnState.reply_to || null, history));
      await rpc('sheshe_complete_turn', { p_user: userId, p_request_id: requestId, p_thread: threadId,
        p_messages: outgoing(turn.messages, state, { prior: text, elapsed: now() - started }),
        p_relations: relationUpdates([...new Set(turn.messages.map(m => m.speaker))], turn.signals, text, history.relations, scripted?.target), p_times: times });
    } catch (error) {
      await rpc('sheshe_fail_turn', { p_user: userId, p_request_id: requestId }).catch(() => {});
      throw error;
    }
    if (threadId === 'group') await maybeContact(userId, state);
    // 답장을 기다리는 동안에도 방을 보고 있었다.
    const watch = threadId === 'group' ? parseWatch(payload.watch) : null;
    if (watch) await editWatch(userId, story => renewWatch(story, now(), watch.viewer, watch.n)).catch(() => {});
    return snapshot(userId);
  }

  // query: GET 주소의 질의 값. 상태 조회에 watch=group&viewer=…&n=… 이 있으면 단톡을 보고 있는 화면의 요청이다.
  async function handle(userId, method, path, body = {}, query = {}) {
    if (!userId) throw new AppError(401, '연결을 확인해줘.', 'UNAUTHORIZED');
    const state = await ensure(userId);
    if (method === 'GET' && path === 'state') return snapshot(userId, query?.watch === 'group' ? parseWatch(query) : null);
    await rpc('sheshe_flush_outbox', { p_user: userId });
    if (method !== 'POST') throw new AppError(404, '찾을 수 없는 요청이야.');
    if (path === 'message') {
      // 앱 업데이트 뒤 첫 요청이 전송이어도 구버전 관계 기억을 생성 문맥에 넣지 않는다.
      // 전송은 준비된 대사를 진행시키지 않는다. 진행도만 바로잡고, 단톡을 보며 보낸 경우 보고 있던 시간으로 기록한다.
      await tickStory(userId, body.threadId === 'group' ? parseWatch(body.watch) : null, { advance: false, settle: true });
      return sendMessage(userId, state, body);
    }
    if (path === 'profile') {
      const nickname = asText(body.nickname, 16);
      if (!nickname) throw new AppError(400, '대화명을 한 글자 이상 적어줘.');
      const age = body.age === '' || body.age == null ? null : Number(body.age);
      if (age !== null && (!Number.isInteger(age) || age < 18 || age > 99)) throw new AppError(400, '성인만 참여할 수 있어. 나이를 확인해줘.');
      let photoUpdate;
      try { photoUpdate = profilePhotoUpdate(body, state.profile); } catch (error) { throw new AppError(400, error.message); }
      await rpc('sheshe_set_profile', { p_user: userId, p_profile: { ...state.profile, nickname, age, status: asText(body.status, 80), ...photoUpdate, onboarded: true } });
    } else if (path === 'alias') {
      if (typeof body.characterId !== 'string' || !characters[body.characterId]) throw new AppError(400, '친구를 찾을 수 없어.');
      await rpc('sheshe_set_alias', { p_user: userId, p_character: body.characterId, p_alias: asText(body.alias, 20) });
    } else if (path === 'thread') {
      if (typeof body.characterId !== 'string' || !characters[body.characterId]) throw new AppError(404, '친구를 찾을 수 없어.');
      await rpc('sheshe_open_thread', { p_user: userId, p_thread: body.characterId });
    } else if (path === 'read') {
      if (Number.isSafeInteger(body.throughSeq)) await rpc('sheshe_mark_read_through', { p_user: userId, p_thread: asText(body.threadId, 40), p_through: body.throughSeq });
      else await rpc('sheshe_mark_read', { p_user: userId, p_thread: asText(body.threadId, 40) });
    } else if (path === 'leave') {
      // 단톡 화면을 떠났다(다른 화면·탭 숨김·종료). 이 탭의 기록만 지운다.
      const watch = parseWatch(body);
      if (watch) await editWatch(userId, story => leaveWatch(story, now(), watch.viewer, watch.n));
    } else if (path === 'scene') {
      if(stories)throw new AppError(410,'대화는 시간에 따라 자연스럽게 이어져.','AUTOMATIC_STORY');
      const next = (state.scene + 1) % scenes.length;
      await rpc('sheshe_advance_scene', { p_user: userId, p_from: state.scene, p_next: next, p_day_inc: next === 0 ? 1 : 0, p_seed: seedItems(next), p_times: times });
    } else if (path === 'feedback') {
      const note = asText(body.note, 1500); if (!note) throw new AppError(400, '한마디만 적어줘.');
      await rpc('sheshe_add_feedback', { p_user: userId, p_favorite: typeof body.favorite === 'string' && characters[body.favorite] ? body.favorite : null, p_note: note });
      return { ok: true };
    } else if (path === 'reset') {
      await rpc('sheshe_reset', { p_user: userId, p_characters: characterIds, p_seed: stories ? [] : seedItems(0), p_times: times });
    } else throw new AppError(404, '찾을 수 없는 요청이야.');
    return snapshot(userId);
  }

  return { handle, snapshot };
}
