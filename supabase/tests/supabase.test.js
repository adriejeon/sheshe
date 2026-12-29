import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { fixture, send, requestId, watching } from './harness.js';
import { AppError, createOpenAIResponder } from '../functions/_shared/ai.js';
import { createHandler, parseOrigins, defaultOrigins } from '../functions/_shared/http.js';
import { generated } from '../../scripts/sync-functions.mjs';
import { scenes } from '../../public/core.js';
import { createStory, STORY_VERSION, episodes } from '../../public/story.js';
import { WATCH, QUIET } from '../../public/pacing.js';

const t = (name, fn) => Deno.test({ name, fn, sanitizeResources: false, sanitizeOps: false });
const status = async (promise, code) => { const error = await assertRejects(() => promise, AppError); assertEquals(error.status, code); return error; };
const userMessages = s => s.messages.filter(m => m.sender === 'user');

t('고정 시나리오 전체가 AI 호출·관계 변화 없이 저장되고 다음 자유 대화에 전달됨', async () => {
  let calls = 0, context;
  const f = await fixture({ mode: 'live', respond: async ctx => { calls++; context = ctx; return { messages: [{ speaker: ctx.characters[0].id, text: '아직 있어', reply_to: null }], signals: [] }; } });
  try {
    const user = await f.newUser(); let total = 0;
    for (let i = 0; i < scenes.length; i++) {
      const state = await f.engine.handle(user, i ? 'POST' : 'GET', i ? 'scene' : 'state', {});
      total += scenes[i].seed.length;
      assertEquals(state.scene.id, scenes[i].id); assertEquals(state.messages.length, total);
      assertEquals(userMessages(state).length, 0); assertEquals(state.remaining, 100); assertEquals(calls, 0);
    }
    const relations = await f.sql('select familiarity, interest from public.sheshe_relations');
    assert(relations.every(r => r.familiarity === 0 && r.interest === 0));
    await send(f.engine, user, '나도 아직 안 자'); assertEquals(calls, 1);
    assert(context.group_history.some(m => m.text === scenes.at(-1).seed.at(-1)[1]));
  } finally { await f.close(); }
});

t('첫 접속에 세션과 첫 장면이 한 번만 만들어지고 비공개 설정은 응답에 없음', async () => {
  const f = await fixture(); try {
    const user = await f.newUser();
    const [a, b] = await Promise.all([f.engine.handle(user, 'GET', 'state'), f.engine.handle(user, 'GET', 'state')]);
    assertEquals(a.characters.length, 10); assertEquals(a.mode, 'demo'); assertEquals(a.profile.onboarded, false);
    assertEquals(a.threads.map(x => x.id), ['group']); assert(a.messages.length > 0);
    assertEquals((await f.engine.handle(user, 'GET', 'state')).messages.length, a.messages.length);
    assertEquals(b.messages.length, a.messages.length);
    const text = JSON.stringify(a);
    for (const leak of ['own_private_card', 'romance_background', 'user_id', 'familiarity', 'interest']) assert(!text.includes(leak), leak);
  } finally { await f.close(); }
});

t('사용자별 대화 분리와 프로필·별명 저장, 입력 검증', async () => {
  const f = await fixture(); try {
    const a = await f.newUser(), b = await f.newUser();
    let s = await f.engine.handle(a, 'POST', 'profile', { nickname: '테스트', age: 30, status: '쉬는 중' });
    assertEquals(s.profile.nickname, '테스트'); assertEquals(s.profile.onboarded, true);
    s = await f.engine.handle(a, 'POST', 'alias', { characterId: 'momo', alias: '별명' });
    assertEquals(s.characters.find(c => c.id === 'momo').displayName, '별명');
    await send(f.engine, a, 'A만 아는 문장');
    const other = await f.engine.handle(b, 'GET', 'state');
    assertEquals(other.profile.onboarded, false); assert(!JSON.stringify(other).includes('A만 아는 문장')); assert(!JSON.stringify(other).includes('별명'));
    await status(f.engine.handle(a, 'POST', 'profile', { nickname: '테스트', age: 17 }), 400);
    await status(f.engine.handle(a, 'POST', 'thread', { characterId: 'constructor' }), 404);
    await status(f.engine.handle(a, 'POST', 'nope', {}), 404);
    await status(f.engine.handle(null, 'GET', 'state'), 401);
  } finally { await f.close(); }
});

t('메시지 전송: 답장 저장, 읽음 처리, 장면 넘기기, 초기화', async () => {
  const f = await fixture(); try {
    const user = await f.newUser();
    let s = await send(f.engine, user, '안녕 ㅋㅋ 오늘 출근했어');
    assertEquals(userMessages(s).length, 1); assert(s.messages.at(-1).sender !== 'user'); assert(s.threads[0].unread > 0);
    assert(/^\d\d:\d\d$/.test(s.messages.at(-1).display_time));
    s = await f.engine.handle(user, 'POST', 'read', { threadId: 'group' }); assertEquals(s.threads[0].unread, 0);
    s = await f.engine.handle(user, 'POST', 'thread', { characterId: 'momo' }); assert(s.threads.some(x => x.id === 'momo'));
    const before = s.scene.id; s = await f.engine.handle(user, 'POST', 'scene', {}); assert(s.scene.id !== before);
    assertEquals(await f.rpc('sheshe_advance_scene', { p_user: user, p_from: 0, p_next: 1, p_day_inc: 0, p_seed: [], p_times: ['10:00', '11:00', '12:00', '13:00'] }), false);
    s = await f.engine.handle(user, 'POST', 'reset', {}); assertEquals(userMessages(s).length, 0); assertEquals(s.threads.map(x => x.id), ['group']);
    assertEquals((await f.engine.handle(user, 'POST', 'feedback', { favorite: 'momo', note: '좋았어' })).ok, true);
    assertEquals((await f.sql('select favorite from public.sheshe_feedback')).length, 1);
  } finally { await f.close(); }
});

t('동시·반복 중복 요청은 AI를 한 번만 부르고 한 번만 저장', async () => {
  let calls = 0;
  const respond = async ctx => { calls++; await new Promise(r => setTimeout(r, 30)); return { messages: [{ speaker: ctx.characters[0].id, text: '반가워!', reply_to: null }], signals: [] }; };
  const f = await fixture({ respond }); try {
    const user = await f.newUser(); const body = { threadId: 'group', text: '안녕 친구들', requestId: requestId() };
    const [a, b] = await Promise.all([f.engine.handle(user, 'POST', 'message', body), f.engine.handle(user, 'POST', 'message', body)]);
    assertEquals(calls, 1); assertEquals(userMessages(a).length, 1); assertEquals(userMessages(b).length, 1);
    const again = await f.engine.handle(user, 'POST', 'message', body); assertEquals(calls, 1); assertEquals(userMessages(again).length, 1);
    // 이미 끝난 요청 ID는 기존 서버처럼 저장된 결과를 그대로 돌려준다.
    assertEquals(userMessages(await f.engine.handle(user, 'POST', 'message', { ...body, text: '다른 내용' })).length, 1); assertEquals(calls, 1);
    await status(f.engine.handle(user, 'POST', 'message', { threadId: 'group', text: '안녕', requestId: 'short' }), 400);
  } finally { await f.close(); }
});

t('AI 오류는 턴을 실패로 남기고, 재시도해도 사용자 메시지는 한 번만 저장', async () => {
  let fail = true, calls = 0;
  const respond = async ctx => { calls++; if (fail) throw new AppError(502, '실패', 'AI_UNAVAILABLE'); return { messages: [{ speaker: ctx.characters[0].id, text: '응', reply_to: null }], signals: [] }; };
  const f = await fixture({ respond }); try {
    const user = await f.newUser(); const body = { threadId: 'group', text: '들려?', requestId: requestId() };
    const error = await status(f.engine.handle(user, 'POST', 'message', body), 502); assertEquals(error.code, 'AI_UNAVAILABLE');
    assertEquals((await f.sql('select status from public.sheshe_turns'))[0].status, 'failed');
    assertEquals(userMessages(await f.engine.handle(user, 'GET', 'state')).length, 1);
    await status(f.engine.handle(user, 'POST', 'message', { ...body, text: '다른 내용' }), 409);
    fail = false; const s = await f.engine.handle(user, 'POST', 'message', body);
    assertEquals(userMessages(s).length, 1); assertEquals(s.messages.at(-1).text, '응'); assertEquals(calls, 2);
    // 잘못된 발화자만 돌려주면 빈 응답 오류
    const bad = await fixture({ respond: async () => ({ messages: [{ speaker: 'nobody', text: 'x', reply_to: null }], signals: [] }) });
    try { await status(send(bad.engine, await bad.newUser(), '안녕'), 502); } finally { await bad.close(); }
  } finally { await f.close(); }
});

t('사용자별 한도: 초과하면 429, 대화를 초기화해도 유지', async () => {
  const f = await fixture({ perUser: 2 }); try {
    const user = await f.newUser();
    await send(f.engine, user, '하나'); const s = await send(f.engine, user, '둘'); assertEquals(s.remaining, 0);
    assertEquals((await status(send(f.engine, user, '셋'), 429)).code, 'SESSION_LIMIT');
    await f.engine.handle(user, 'POST', 'reset', {});
    assertEquals((await status(send(f.engine, user, '넷'), 429)).code, 'SESSION_LIMIT');
    const other = await f.newUser(); assertEquals(userMessages(await send(f.engine, other, '다른 사람')).length, 1);
  } finally { await f.close(); }
});

t('전체 일일 한도: 익명 사용자를 새로 만들어도 우회되지 않음', async () => {
  const f = await fixture({ perUser: 2, perDay: 3 }); try {
    const a = await f.newUser(), b = await f.newUser();
    await send(f.engine, a, '1'); await send(f.engine, a, '2'); await send(f.engine, b, '3');
    assertEquals((await status(send(f.engine, b, '4'), 429)).code, 'DAILY_LIMIT');
    const fresh = await f.newUser(); assertEquals((await status(send(f.engine, fresh, '5'), 429)).code, 'DAILY_LIMIT');
    await f.sql('delete from auth.users where id = $1', [a]);
    assertEquals((await status(send(f.engine, await f.newUser(), '6'), 429)).code, 'DAILY_LIMIT');
    assertEquals((await f.sql('select calls from public.sheshe_usage_daily'))[0].calls, 3);
  } finally { await f.close(); }
});

t('한도 예약은 몰려도 정확히 한도만큼만 통과', async () => {
  const f = await fixture(); try {
    const users = await Promise.all(Array.from({ length: 6 }, () => f.newUser()));
    const results = await Promise.all(Array.from({ length: 30 }, (_, i) => f.rpc('sheshe_reserve_call', { p_user: users[i % 6], p_per_user: 3, p_per_day: 10 })));
    assertEquals(results.filter(r => r === 'ok').length, 10);
    const rows = await f.sql('select calls from public.sheshe_usage'); assert(rows.every(r => r.calls <= 3));
    assertEquals(rows.reduce((n, r) => n + r.calls, 0), 10);
  } finally { await f.close(); }
});

t('AI 입력: 개인톡은 본인 대화만, 단톡에는 비공개 카드가 없음', async () => {
  const seen = [];
  const respond = async ctx => { seen.push(ctx); return { messages: [{ speaker: ctx.characters[0].id, text: '응', reply_to: null }], signals: [] }; };
  const f = await fixture({ respond }); try {
    const a = await f.newUser(), b = await f.newUser();
    await send(f.engine, b, '다른 사람의 비밀', { threadId: 'momo' });
    await send(f.engine, a, '지민에게만 한 말', { threadId: 'joy' });
    await send(f.engine, a, '서연에게만 한 말', { threadId: 'momo' });
    const dm = JSON.stringify(seen.at(-1)); assertEquals(seen.at(-1).channel, '개인톡'); assert(seen.at(-1).characters[0].private);
    assertEquals(seen.at(-1).characters[0].relationship,{familiarity:0});
    assert(dm.includes('서연에게만 한 말')); assert(!dm.includes('지민에게만 한 말')); assert(!dm.includes('다른 사람의 비밀'));
    await send(f.engine,a,'이어서 얘기해도 돼?',{threadId:'momo'});
    assertEquals(seen.at(-1).characters[0].relationship,{familiarity:1});
    assert(seen.at(-1).own_private_history.some(m=>m.sender==='momo' && m.text==='응'));
    await send(f.engine, a, '단톡 인사');
    const group = seen.at(-1); assertEquals(group.channel, '단톡'); assertEquals(group.own_private_history, []);
    assert(group.characters.every(c => !c.private && !c.relationship)); assert(!JSON.stringify(group).includes('서연에게만 한 말'));
  } finally { await f.close(); }
});

t('RLS: 브라우저 역할은 자기 행만 읽고, 쓰기·내부 테이블·함수는 막힘', async () => {
  const f = await fixture(); try {
    const a = await f.newUser(), b = await f.newUser();
    await send(f.engine, a, 'A의 말'); await send(f.engine, b, 'B의 말');
    for (const table of ['sheshe_sessions', 'sheshe_threads', 'sheshe_messages']) {
      const rows = await f.as('authenticated', a, `select user_id from public.${table}`);
      assert(rows.length > 0, table); assert(rows.every(r => r.user_id === a), table);
      assertEquals((await f.as('authenticated', a, `select 1 from public.${table} where user_id = $1`, [b])).length, 0);
      await assertRejects(() => f.as('anon', null, `select 1 from public.${table}`), Error, 'permission denied');
    }
    for (const table of ['sheshe_relations', 'sheshe_turns', 'sheshe_usage', 'sheshe_usage_daily', 'sheshe_feedback'])
      await assertRejects(() => f.as('authenticated', a, `select 1 from public.${table}`), Error, 'permission denied');
    for (const write of [
      `insert into public.sheshe_messages (user_id, thread_id, sender, text, display_time) values ('${a}', 'group', 'momo', 'x', '00:00')`,
      `update public.sheshe_messages set text = 'x'`, `delete from public.sheshe_messages`,
      `update public.sheshe_sessions set turn_count = 0`, `update public.sheshe_usage set calls = 0`, `delete from public.sheshe_usage_daily`,
    ]) await assertRejects(() => f.as('authenticated', a, write), Error, 'permission denied');
    for (const call of [`select public.sheshe_snapshot('${b}')`, `select public.sheshe_reserve_call('${a}', 100, 100)`, `select public.sheshe_reset('${b}', '[]', '[]', '[]')`,
      `select public.sheshe_set_profile('${b}', '{}')`, `select public.sheshe_context('${b}', 'group', '[]')`])
      for (const role of ['authenticated', 'anon']) await assertRejects(() => f.as(role, a, call), Error, 'permission denied');
    const open = await f.sql(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'sheshe\\_%' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`);
    assertEquals(open, []);
    assertEquals((await f.sql(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'sheshe\\_%' and not relrowsecurity`)), []);
  } finally { await f.close(); }
});

t('HTTP: 인증·사용자 고정·CORS·본문 검사·오류 비노출', async () => {
  const f = await fixture(); try {
    const a = await f.newUser(), b = await f.newUser(); const tokens = { 'token-a': a, 'token-b': b }; const logs = [];
    const handler = createHandler({ engine: f.engine, verifyUser: async token => tokens[token] || null, log: (...x) => logs.push(x.join(' ')) });
    const origin = 'https://adriejeon.github.io'; const url = 'https://x.supabase.co/functions/v1/api/';
    const call = (path, { token, body, headers = {}, method } = {}) => handler(new Request(url + path, { method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { origin, ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }));
    assertEquals((await call('state')).status, 401); assertEquals((await call('state', { token: 'forged' })).status, 401);
    let res = await call('state', { token: 'token-a' }); assertEquals(res.status, 200); assertEquals(res.headers.get('access-control-allow-origin'), origin);
    // 본문에 다른 사용자 ID·사용량을 넣어도 토큰의 사용자에게만 적용된다.
    res = await call('profile', { token: 'token-a', body: { nickname: '에이', user_id: b, userId: b, remaining: 9999, calls: 0 } }); assertEquals(res.status, 200);
    assertEquals((await (await call('state', { token: 'token-b' })).json()).profile.onboarded, false);
    assertEquals((await (await call('state', { token: 'token-a' })).json()).profile.nickname, '에이');
    res = await call('state', { method: 'OPTIONS' }); assertEquals(res.status, 204); assert(res.headers.get('access-control-allow-headers').includes('authorization'));
    res = await call('state', { token: 'token-a', headers: { origin: 'https://evil.example' } }); assertEquals(res.status, 403); assertEquals(res.headers.get('access-control-allow-origin'), null);
    assertEquals((await call('state', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } })).status, 403);
    assertEquals((await call('profile', { token: 'token-a', body: 'x', headers: { 'content-type': 'text/plain' } })).status, 415);
    assertEquals((await call('profile', { token: 'token-a', body: '{' })).status, 400);
    assertEquals((await call('profile', { token: 'token-a', body: JSON.stringify({ nickname: 'a', pad: 'x'.repeat(360000) }) })).status, 413);
    const broken = createHandler({ engine: { handle: async () => { throw new Error('db secret-detail-123 ' + 'k'.repeat(200)); } }, verifyUser: async () => a, log: (...x) => logs.push(x.join(' ')) });
    res = await broken(new Request(url + 'state', { headers: { authorization: 'Bearer t' } })); assertEquals(res.status, 500);
    assert(!(await res.text()).includes('secret-detail')); assert(logs.at(-1).length < 120);
    assertEquals(parseOrigins(''), defaultOrigins); assertEquals(parseOrigins('https://a.example/, http://localhost:5173'), ['https://a.example', 'http://localhost:5173']);
  } finally { await f.close(); }
});

t('OpenAI 응답 오류 매핑(가짜 fetch, 실제 호출 없음)', async () => {
  const context = { channel: '단톡', characters: [{ id: 'momo' }], group_history: [], own_private_history: [], user_message: '안녕' };
  const responder = (statusCode, body) => { const seen = []; const r = createOpenAIResponder({ apiKey: 'test-key', fetchImpl: async (url, init) => { seen.push({ url, init }); return new Response(JSON.stringify(body), { status: statusCode }); } }); r.seen = seen; return r; };
  await status(responder(401, {})(context), 503); await status(responder(429, {})(context), 429); await status(responder(500, {})(context), 502);
  await status(responder(200, { status: 'incomplete', output: [] })(context), 502);
  await status(createOpenAIResponder({ apiKey: 'k', fetchImpl: async () => { throw new Error('network'); } })(context), 502);
  const ok = responder(200, { output: [{ content: [{ type: 'output_text', text: JSON.stringify({ messages: [{ speaker: 'momo', text: '안녕', reply_to: null }], signals: [] }) }] }], usage: { input_tokens: 3, output_tokens: 2 } });
  const turn = await ok(context); assertEquals(turn.messages[0].speaker, 'momo'); assertEquals(turn.usage.input_tokens, 3);
  const sent = JSON.parse(ok.seen[0].init.body); assertEquals(sent.store, false); assertEquals(ok.seen[0].init.headers.Authorization, 'Bearer test-key');
});

t('함수용 복사본(generated)이 원본과 같음', async () => {
  for (const [name, text] of Object.entries(generated()))
    assertEquals(await Deno.readTextFile(new URL(`../functions/_shared/generated/${name}`, import.meta.url)), text, `${name}: npm run sync:functions 필요`);
});

t('답장 대기열: 생성 시 노출하지 않고 도착할 때 순서·읽음·중복 방지를 지킴', async()=>{
  const f=await fixture({delivery:true,random:()=>0.5,respond:async()=>({messages:[{speaker:'joy',text:'첫 말풍선',reply_to:null},{speaker:'joy',text:'둘째 말풍선',reply_to:null}],signals:[]})});
  try {
    const user=await f.newUser();const body={threadId:'joy',text:'안녕',requestId:requestId()};
    let s=await f.engine.handle(user,'POST','message',body);
    assertEquals(s.messages.filter(m=>m.thread_id==='joy').length,1);
    assertEquals((await f.sql('select * from public.sheshe_outbox')).length,2);
    await f.engine.handle(user,'POST','message',body);
    assertEquals((await f.sql('select * from public.sheshe_outbox')).length,2);
    const through=s.messages.at(-1).seq;
    await f.sql("update public.sheshe_outbox set deliver_at=now()-interval '1 second' where id=(select min(id) from public.sheshe_outbox)");
    s=await f.engine.handle(user,'GET','state');assertEquals(s.messages.at(-1).text,'첫 말풍선');
    s=await f.engine.handle(user,'POST','read',{threadId:'joy',throughSeq:through});
    assertEquals(s.threads.find(t=>t.id==='joy').unread,1);
    await f.sql("update public.sheshe_outbox set deliver_at=now()-interval '1 second'");
    const results=await Promise.all([f.engine.handle(user,'GET','state'),f.engine.handle(user,'GET','state')]);
    for(const state of results)assertEquals(state.messages.filter(m=>m.text==='둘째 말풍선').length,1);
    assertEquals((await f.sql('select * from public.sheshe_outbox')).length,0);
    await assertRejects(()=>f.as('authenticated',user,'select * from public.sheshe_outbox'),Error,'permission denied');
    await assertRejects(()=>f.as('authenticated',user,`select public.sheshe_flush_outbox('${user}')`),Error,'permission denied');
  }finally{await f.close();}
});

t('입력 중 표시: 예약 답장의 인물·시각만 내보내고 도착·취소 때 사라지며 대사 내용은 나가지 않음',async()=>{
  let now=Date.now();
  const f=await fixture({delivery:true,now:()=>now,random:()=>0.5,respond:async()=>({messages:[{speaker:'joy',text:'비밀 답장 하나',reply_to:null},{speaker:'joy',text:'비밀 답장 둘',reply_to:null}],signals:[]})});
  try{
    const user=await f.newUser();
    let s=await f.engine.handle(user,'POST','message',{threadId:'joy',text:'안녕',requestId:requestId()});
    const items=(await f.sql('select item from public.sheshe_outbox order by deliver_at,id')).map(r=>r.item);assertEquals(items.length,2);
    assertEquals(s.typing,[{threadId:'joy',sender:'joy',from:items[0].typing_at,until:items[0].deliver_at}]);
    assert(items[0].typing_at>now);assert(items[1].typing_at>items[0].deliver_at);assertEquals(s.now,now);
    const pending=await f.rpc('sheshe_pending_replies',{p_user:user});
    assertEquals(Object.keys(pending[0]).sort(),['deliverAt','sender','threadId','typingAt']);
    assert(!JSON.stringify({pending,typing:s.typing,replies:s.pendingReplies,messages:s.messages}).includes('비밀 답장'));
    assertEquals(s.pendingReplies,[{threadId:'joy',deliverAt:items[0].deliver_at}]);
    // 첫 말풍선이 도착하면 다음 말풍선의 구간으로 넘어간다.
    await f.sql("update public.sheshe_outbox set deliver_at=now()-interval '1 second' where id=(select min(id) from public.sheshe_outbox)");
    s=await f.engine.handle(user,'GET','state');assertEquals(s.messages.at(-1).text,'비밀 답장 하나');
    assertEquals(s.typing,[{threadId:'joy',sender:'joy',from:items[1].typing_at,until:items[1].deliver_at}]);
    // 사용자가 다시 말하면 남은 예약과 그 표시가 취소되고 새 답장의 구간만 남는다.
    s=await f.engine.handle(user,'POST','message',{threadId:'joy',text:'잠깐',requestId:requestId()});
    assertEquals((await f.sql('select 1 from public.sheshe_outbox')).length,2);assertEquals(s.typing.length,1);assert(s.typing[0].from>now);
    await f.sql("update public.sheshe_outbox set deliver_at=now()-interval '1 second'");
    s=await f.engine.handle(user,'GET','state');assertEquals(s.typing,[]);assertEquals(s.pendingReplies,[]);
    assertEquals(s.messages.filter(m=>m.text==='비밀 답장 둘').length,1);
    // 이전 버전이 만든 예약(typing_at 없음)은 표시 없이 그대로 도착 예정으로 남는다.
    await f.sql(`insert into public.sheshe_outbox(user_id,thread_id,item,times,deliver_at) values($1,'joy','{"sender":"joy","text":"예전 예약"}','[]',now()+interval '1 hour')`,[user]);
    s=await f.engine.handle(user,'GET','state');assertEquals(s.typing,[]);assertEquals(s.pendingReplies.length,1);
    await f.engine.handle(user,'POST','reset',{});s=await f.engine.handle(user,'GET','state');assertEquals(s.typing,[]);
    await assertRejects(()=>f.as('authenticated',user,`select public.sheshe_pending_replies('${user}')`),Error,'permission denied');
  }finally{await f.close();}
});

t('입력 중 표시(단톡): 자동 대화는 다음 한 명만, 답장이 예약되면 그 인물만, 되물은 뒤에는 더 오래 쉼',async()=>{
  let now=Date.now();
  const f=await fixture({stories:true,delivery:true,now:()=>now,random:()=>0.5,mode:'live',respond:async ctx=>({messages:[{speaker:ctx.characters[0].id,text:'무슨 일 있었어?',reply_to:null}],signals:[]})});
  try{
    const user=await f.newUser();let s=await f.engine.handle(user,'GET','state');assertEquals(s.typing,[]); // 입장 전에는 아무도 입력하지 않는다
    s=await f.engine.handle(user,'POST','profile',{nickname:'민트',age:22});
    assertEquals(s.typing,[]);assertEquals(s.watching,false); // 단톡에 들어가기 전에는 준비된 대화의 입력 중이 없다
    const clock={get now(){return now},set now(v){now=v}};const w=watching(f.engine,user,clock);const next=async()=>(await f.rpc('sheshe_story_status',{p_user:user})).story.nextAt;
    s=await w.look();assertEquals(s.messages.length,0);assertEquals(s.watching,true);
    assertEquals(s.typing.length,1);assertEquals(s.typing[0].sender,'joy');assertEquals(s.typing[0].auto,true);assertEquals(s.typing[0].until,await next());assert(s.typing[0].until>=now+WATCH.lead[0]);
    s=await w.until(await next());assertEquals(s.messages.length,1);
    const story=(await f.rpc('sheshe_story_status',{p_user:user})).story;
    assertEquals(s.typing.length,1);assertEquals(s.typing[0].until,story.nextAt);assert(s.typing[0].from>=now+300);
    s=await send(f.engine,user,'오늘 좀 힘들었어',{watch:w.signal()});
    const item=(await f.sql('select item from public.sheshe_outbox'))[0].item;
    assertEquals(s.typing,[{threadId:'group',sender:item.sender,from:item.typing_at,until:item.deliver_at}]);assertEquals(item.quiet_ms,QUIET.afterQuestion);
    await f.sql("update public.sheshe_outbox set deliver_at=now()-interval '1 second'");
    s=await f.engine.handle(user,'GET','state');assertEquals(s.messages.at(-1).text,'무슨 일 있었어?');
    const after=(await f.rpc('sheshe_story_status',{p_user:user})).story;assert(after.nextAt>=Date.now()+QUIET.afterQuestion-2000,'되물은 뒤의 여백');
    assertEquals(s.messages.filter(m=>m.sender!=='user').length,2); // 준비된 대사가 답장을 추월하지 않음
  }finally{await f.close();}
});

t('추가 발언은 미도착 답장을 취소하고 초기화는 예약 답장도 비움',async()=>{
  let count=0;const seen=[];
  const f=await fixture({delivery:true,respond:async ctx=>{seen.push(ctx);return{messages:[{speaker:'joy',text:`대기 ${++count}`,reply_to:null}],signals:[]};}});
  try{
    const user=await f.newUser();await send(f.engine,user,'처음',{threadId:'joy'});await send(f.engine,user,'추가',{threadId:'joy'});
    const queue=await f.sql('select item from public.sheshe_outbox');assertEquals(queue.length,1);assertEquals(queue[0].item.text,'대기 2');
    assert(!JSON.stringify(seen.at(-1)).includes('대기 1'));
    await f.engine.handle(user,'POST','reset',{});assertEquals((await f.sql('select * from public.sheshe_outbox')).length,0);
  }finally{await f.close();}
});

t('실사용 자동 대화: 온보딩 뒤 시작·동시 조회 중복 방지·무료 인사·AI 자유 응답',async()=>{
  let now=Date.now(),calls=0,context;
  const f=await fixture({stories:true,now:()=>now,respond:async ctx=>{calls++;context=ctx;return {messages:[{speaker:ctx.characters[0].id,text:'무슨 일 있었어?',reply_to:null}],signals:[]};}});
  try{
    const user=await f.newUser();let s=await f.engine.handle(user,'GET','state');assertEquals(s.messages.length,0);assertEquals(s.threads.map(t=>t.id),['group']);
    s=await f.engine.handle(user,'POST','profile',{nickname:'하늘',age:23});assertEquals(s.messages.length,0);assertEquals(calls,0);
    now+=1200;
    // 단톡을 보지 않는 조회는 몇 번을 해도 시작하지 않는다
    for(const state of await Promise.all(Array.from({length:5},()=>f.engine.handle(user,'GET','state'))))assertEquals(state.messages.length,0);
    assertEquals((await f.rpc('sheshe_story_status',{p_user:user})).story,null);
    // 두 탭이 단톡을 보고 있을 때 같은 시각의 동시 조회는 한 줄만 만든다
    const clock={get now(){return now},set now(v){now=v}};const a=watching(f.engine,user,clock,'tab_test_000a'),b=watching(f.engine,user,clock,'tab_test_000b');
    await a.look();await b.look();const due=(await f.rpc('sheshe_story_status',{p_user:user})).story.nextAt;
    while(now+4000<due){now+=4000;await a.look();await b.look();}
    now=due;const snapshots=await Promise.all([a.look(),b.look(),a.look(),b.look(),a.look()]);
    for(const state of snapshots)assertEquals(state.messages.length,1);
    assertEquals(snapshots[0].messages[0].text,'어서와ㅋㅋ');assertEquals((await f.sql('select * from public.sheshe_messages')).length,1);
    s=await send(f.engine,user,'안녕!');assertEquals(calls,0);assertEquals(s.remaining,100);
    assert(s.messages.some(m=>m.sender==='joy'&&m.text==='안녕ㅋㅋ'));
    s=await send(f.engine,user,'오늘 힘들었어');assertEquals(calls,1);assert(context.story);assert(context.story.relationships.length>0);
    assert(!JSON.stringify(context.story).includes('우산 두 개'));assert(!JSON.stringify(s).includes('witnessed_memories'));
    assertEquals((await status(f.engine.handle(user,'POST','scene',{}),410)).code,'AUTOMATIC_STORY');
    await f.engine.handle(user,'POST','reset',{});s=await f.engine.handle(user,'GET','state');assertEquals(s.messages.length,0);
    await assertRejects(()=>f.as('authenticated',user,`select public.sheshe_story_status('${user}')`),Error,'permission denied');
  }finally{await f.close();}
});

t('자동 대화 저장은 이전 진행 상태를 비교하고 생성 답장이 대기 중이면 추월하지 않음',async()=>{
  let now=Date.now();const f=await fixture({stories:true,delivery:true,now:()=>now,random:()=>0.5});
  try{
    const user=await f.newUser();await f.engine.handle(user,'POST','profile',{nickname:'민트',age:22});
    const clock={get now(){return now},set now(v){now=v}};const w=watching(f.engine,user,clock);await w.look();
    const old=(await f.rpc('sheshe_story_status',{p_user:user})).story;
    await w.until(old.nextAt);assertEquals((await f.sql('select 1 from public.sheshe_messages')).length,1);
    const stale=await f.rpc('sheshe_story_save',{p_user:user,p_expected:old,p_next:old,p_messages:[{sender:'joy',text:'중복되면 안 됨',at:now}]});assertEquals(stale,false);
    await send(f.engine,user,'안녕!');const paused=await f.rpc('sheshe_story_status',{p_user:user});assert(paused.busyUntil>now);
    const blocked=await f.rpc('sheshe_story_save',{p_user:user,p_expected:paused.story,p_next:paused.story,p_messages:[{sender:'joy',text:'답장 추월 금지',at:now}]});assertEquals(blocked,false);
    assert(!(await f.sql('select text from public.sheshe_messages')).some(m=>m.text==='답장 추월 금지'));
    assertEquals((await f.sql('select calls from public.sheshe_usage')).length,0);
  }finally{await f.close();}
});

t('대화명을 설정하기 전에는 기본 이름·상태·사진을 넣지 않고 저장한 프로필은 유지',async()=>{
 const f=await fixture();try{
  const user=await f.newUser();let s=await f.engine.handle(user,'GET','state');
  assertEquals(s.profile.nickname,'');assertEquals(s.profile.status,'');assertEquals(s.profile.avatar,null);
  await f.sql('update public.sheshe_sessions set profile=$2::jsonb where user_id=$1',[user,JSON.stringify({nickname:'나',status:'오늘도 천천히, 편하게.',age:30,avatar:null,onboarded:false})]);
  s=await f.engine.handle(user,'GET','state');assertEquals(s.profile.nickname,'');assertEquals(s.profile.age,null);assertEquals(s.profile.status,'');
  s=await f.engine.handle(user,'POST','profile',{nickname:'제이',status:'집',age:23});
  assertEquals(s.profile.nickname,'제이');assertEquals(s.profile.status,'집');assertEquals(s.profile.age,23);
 }finally{await f.close();}
});

t('멀티 프로필 사진은 순서·대표·삭제를 저장하고 4장 제한과 사용자 분리를 지킴',async()=>{
 const f=await fixture();try{
  const a=await f.newUser(),b=await f.newUser();
  const photos=['data:image/jpeg;base64,AA==','data:image/png;base64,AQ==','data:image/webp;base64,Ag=='];
  let s=await f.engine.handle(a,'POST','profile',{nickname:'사진테스트',photos});assertEquals(s.profile.photos,photos);assertEquals(s.profile.avatar,photos[0]);
  s=await f.engine.handle(a,'POST','profile',{nickname:'새 이름'});assertEquals(s.profile.photos,photos);
  s=await f.engine.handle(a,'POST','profile',{nickname:'새 이름',photos:[photos[2],photos[0]]});assertEquals(s.profile.avatar,photos[2]);
  await status(f.engine.handle(a,'POST','profile',{nickname:'새 이름',photos:[...photos,...photos]}),400);
  assertEquals((await f.engine.handle(a,'GET','state')).profile.photos,[photos[2],photos[0]]);
  assertEquals((await f.engine.handle(b,'GET','state')).profile.photos,[]);
  s=await f.engine.handle(a,'POST','profile',{nickname:'새 이름',photos:[]});assertEquals(s.profile.photos,[]);assertEquals(s.profile.avatar,null);
  assert(s.characters.every(c=>c.photos.length>=1&&c.photos.length<=4&&c.photos[0]===c.avatar));
 }finally{await f.close();}
});

t('이어하기: 진행도 없는 기존 대화에는 환영을 반복하지 않고, 명시적 초기화 뒤에만 새로 환영함',async()=>{
  let now=Date.now();const f=await fixture({stories:true,now:()=>now});
  try{
    const user=await f.newUser();await f.engine.handle(user,'GET','state');
    // 자동 대화 이전 버전에서 쌓인 단톡 이력만 있고 story는 비어 있는 세션
    for(const [sender,text] of [['momo','오늘의 노동요!!'],['user','다들 안녕'],['joy','어 새로 온 사람 있다']])
      await f.rpc('sheshe_add_message',{p_user:user,p_thread:'group',p_sender:sender,p_text:text,p_kind:'text',p_reply_to:null,p_times:JSON.stringify(scenes.map(s=>s.time))});
    await f.sql(`update public.sheshe_sessions set profile='{"nickname":"하늘","age":23,"onboarded":true}'::jsonb,story=null where user_id=$1`,[user]);
    let s=await f.engine.handle(user,'GET','state');assertEquals(s.messages.length,3);
    const clock={get now(){return now},set now(v){now=v}};const a=watching(f.engine,user,clock,'tab_test_000a'),b=watching(f.engine,user,clock,'tab_test_000b');
    s=await a.look();assertEquals(s.messages.length,3);await b.look(); // 입장한 순간에는 그대로
    for(let i=0;i<8;i++){
      const due=(await f.rpc('sheshe_story_status',{p_user:user})).story.nextAt;
      while(now+4000<due){now+=4000;await a.look();await b.look();}
      now=due;const states=await Promise.all([a.look(),b.look()]); // 두 탭의 동시 조회
      s=states[0];assertEquals(states[1].messages.length,s.messages.length);
    }
    assertEquals(s.messages.length,11);assertEquals(s.messages.slice(0,3).map(m=>m.text),['오늘의 노동요!!','다들 안녕','어 새로 온 사람 있다']);
    assert(!s.messages.some(m=>/들어왔다|나는 지민!/.test(m.text)));
    assertEquals(new Set(s.messages.map(m=>`${m.sender}:${m.text}`)).size,s.messages.length);
    const story=(await f.rpc('sheshe_story_status',{p_user:user})).story;assertEquals(story.memories.filter(m=>m.includes('입장')),[]);
    // 같은 세션의 재조회는 진행도를 그대로 이어감
    assertEquals((await f.engine.handle(user,'GET','state')).messages.length,11);
    // 사용자가 고른 '처음부터'만 환영을 새로 시작
    s=await f.engine.handle(user,'POST','reset',{});assertEquals(s.messages.length,0);assertEquals(s.profile.nickname,'하늘');
    now+=1200;s=await f.engine.handle(user,'GET','state');assertEquals(s.messages.length,0);
    await a.look();s=await a.until((await f.rpc('sheshe_story_status',{p_user:user})).story.nextAt);assertEquals(s.messages.map(m=>m.text),['어서와ㅋㅋ']);
    assertEquals((await a.look()).messages.length,1);assertEquals((await f.engine.handle(user,'GET','state')).messages.length,1);
  }finally{await f.close();}
});

t('자리를 비운 사이 도착한 답장은 원래 도착 시각으로 한 번만 저장',async()=>{
  let now=Date.now();const f=await fixture({stories:true,delivery:true,now:()=>now,random:()=>0.5});
  try{
    const user=await f.newUser();await f.engine.handle(user,'POST','profile',{nickname:'민트',age:22});
    await send(f.engine,user,'안녕!');
    await f.sql(`update public.sheshe_outbox set deliver_at=deliver_at-interval '3 hours' where user_id=$1`,[user]);
    const due=(await f.sql(`select floor(extract(epoch from deliver_at)*1000)::bigint as at from public.sheshe_outbox where user_id=$1 order by deliver_at`,[user])).map(r=>Number(r.at));
    assertEquals(due.length,2);
    const states=await Promise.all(Array.from({length:4},()=>f.engine.handle(user,'GET','state')));
    for(const s of states)assertEquals(s.messages.filter(m=>m.sender!=='user').length,2);
    assertEquals(states[0].messages.filter(m=>m.sender!=='user').map(m=>m.created_at),due);
    assert(due.every(at=>at<Date.now()-2*3600000));
    assertEquals((await f.sql('select 1 from public.sheshe_outbox where user_id=$1',[user])).length,0);
  }finally{await f.close();}
});

t('가치관 접점은 해당 인물에게만 저장되고 선톡은 실제 단톡 발언을 이어받음',async()=>{
 let contact;
 const f=await fixture({stories:true,respond:async ctx=>{
   if(ctx.initiating){contact=ctx;return{messages:[{speaker:'hoi',text:'아까 서로 생활을 존중한다는 말 나도 편하더라.',reply_to:null}],signals:[]};}
   return{messages:[{speaker:'hoi',text:'응. 나도 차분하게 얘기하는 게 좋아.',reply_to:null}],signals:[{trait:'values_hoi',evidence:ctx.user_message}]};
 }});
 try{
   const user=await f.newUser();await f.engine.handle(user,'POST','profile',{nickname:'하늘',age:23});
   const story={...createStory(Date.now()),episode:3,visibleEpisode:3,nextAt:Date.now()+999999};
   await f.sql('update public.sheshe_sessions set story=$2::jsonb where user_id=$1',[user,JSON.stringify(story)]);
   for(let i=0;i<2;i++)await send(f.engine,user,'지우, 나는 서로 생활을 존중하고 차분하게 얘기하는 연애가 좋아');
   assert(contact);assert(contact.contact_reason.text.includes('서로 생활을 존중'));
   const rows=await f.sql('select character_id,interest,evidence from public.sheshe_relations where user_id=$1',[user]);
   assertEquals(rows.find(r=>r.character_id==='hoi').interest,6);
   assertEquals(rows.find(r=>r.character_id==='loop').interest,0);
   assert(rows.find(r=>r.character_id==='hoi').evidence.some(e=>e.value_evidence?.includes('차분하게')));
 }finally{await f.close();}
});

t('업데이트 후 상태 조회보다 전송이 먼저 와도 구버전 관계 기억을 사용하지 않음',async()=>{
 let context;
 const f=await fixture({stories:true,respond:async ctx=>{context=ctx;return{messages:[{speaker:ctx.characters[0].id,text:'나는 좀 다르게 생각해.',reply_to:null}],signals:[]};}});
 try{
   const user=await f.newUser();await f.engine.handle(user,'POST','profile',{nickname:'하늘',age:23});
   await send(f.engine,user,'내 생각을 말해볼게');
   const old={...createStory(Date.now()),version:1,finished:true,memories:['둘이 함께 음악 작업을 했다'],choices:{side:'joy'}};
   await f.sql('update public.sheshe_sessions set story=$2::jsonb where user_id=$1',[user,JSON.stringify(old)]);
   await send(f.engine,user,'나는 혼자 있는 시간도 필요한 것 같아');
   assert(context);assert(!JSON.stringify(context.story).includes('음악 작업을 했다'));
   assertEquals((await f.rpc('sheshe_story_status',{p_user:user})).story.version,STORY_VERSION);
   const state=await f.engine.handle(user,'GET','state');assert(state.messages.some(m=>m.text==='내 생각을 말해볼게'));
 }finally{await f.close();}
});

t('단톡을 보고 있을 때만 자동 대화 진행: 일반 조회·읽음·프로필로는 늘지 않고, 퇴장·신호 끊김 뒤 멈추며 재입장 때 몰아치지 않음',async()=>{
  let now=Date.now();const f=await fixture({stories:true,delivery:true,now:()=>now,random:()=>0.5});
  try{
    const user=await f.newUser();await f.engine.handle(user,'POST','profile',{nickname:'하늘',age:23});
    const clock={get now(){return now},set now(v){now=v}};const story=async()=>(await f.rpc('sheshe_story_status',{p_user:user})).story;
    const stored=async()=>(await f.sql(`select id from public.sheshe_messages where user_id=$1 and thread_id='group' order by seq`,[user])).map(m=>m.id);
    // 앱만 켜 둔 상태: 조회·읽음·프로필·별명·개인톡 열기·퇴장 신호·잘못된 신호
    for(const [method,path,body,query] of [['GET','state'],['POST','read',{threadId:'group'}],['POST','profile',{nickname:'하늘',age:24}],['POST','alias',{characterId:'joy',alias:'짐니'}],['POST','thread',{characterId:'dan'}],
      ['POST','leave',{viewer:'tab_test_0001',n:1}],['GET','state',undefined,{watch:'dm',viewer:'tab_test_0001',n:'9'}],['GET','state',undefined,{watch:'group',viewer:'bad',n:'9'}],['GET','state',undefined,{watch:'group',viewer:'tab_test_0001'}]]) {
      now+=6000;const s=await f.engine.handle(user,method,path,body,query);
      assertEquals(s.messages.length,0);assertEquals(s.typing,[]);assertEquals(s.pendingReplies,[]);assertEquals(s.watching,false);
    }
    assertEquals(await story(),null);
    // 입장: 여백 뒤 한 줄씩
    const w=watching(f.engine,user,clock);let s=await w.look();const entered=now;
    assertEquals(s.messages.length,0);assert((await story()).nextAt>=entered+WATCH.lead[0]);assertEquals(s.typing.length,1);
    for(let i=0;i<3;i++){s=await w.until((await story()).nextAt);assertEquals(s.messages.length,i+1);assertEquals(s.typing.length,1);}
    const ids=await stored();
    // 다른 화면으로 이동(퇴장 신호): 입력 중이 사라지고 진행도와 일정이 그대로 멈춘다
    const late=w.signal();s=await f.engine.handle(user,'POST','leave',w.signal());assertEquals(s.typing,[]);assertEquals(s.watching,false);
    const paused=await story();
    for(let i=0;i<20;i++){now+=6000;s=await f.engine.handle(user,'GET','state');assertEquals(s.typing,[]);}
    // 떠나기 전에 출발한 신호가 늦게 도착해도 진행하지 않는다
    now=paused.nextAt+60000;s=await f.engine.handle(user,'GET','state',undefined,late);assertEquals(s.watching,false);
    assertEquals(await stored(),ids);assertEquals((await story()).line,paused.line);assertEquals((await story()).nextAt,paused.nextAt);
    // 이틀 뒤 재입장: 그 순간 추가 없음, 여백 뒤 한 줄, 환영 반복 없음
    now+=2*86400000;s=await w.look();assertEquals(await stored(),ids);
    const gap=(await story()).nextAt-now;assert(gap>=WATCH.lead[0]&&gap<=WATCH.resumeMax);
    s=await w.until((await story()).nextAt);assertEquals((await stored()).length,4);
    // 새로고침·종료·연결 끊김(퇴장 신호 없음): 신호가 끊기면 멈추고, 새 탭의 첫 신호에서는 도착하지 않는다
    now+=WATCH.ttl+1;for(let i=0;i<10;i++){now+=6000;await f.engine.handle(user,'GET','state');}
    assertEquals((await stored()).length,4);
    const fresh=watching(f.engine,user,clock,'tab_test_0002');now+=3600000;s=await fresh.look();assertEquals((await stored()).length,4);
    s=await fresh.until((await story()).nextAt);assertEquals((await stored()).length,5);
    // 한 탭은 단톡, 다른 탭은 친구 목록: 다른 탭의 조회·퇴장이 진행을 멈추거나 대사를 만들지 않는다
    const other=watching(f.engine,user,clock,'tab_test_0003');
    await f.engine.handle(user,'POST','leave',other.signal());await f.engine.handle(user,'GET','state');
    s=await fresh.until((await story()).nextAt);assertEquals((await stored()).length,6);
    const texts=s.messages.filter(m=>m.thread_id==='group').map(m=>`${m.sender}:${m.text}`);
    assertEquals(new Set(texts).size,6);assertEquals(texts.filter(x=>x==='joy:어서와ㅋㅋ').length,1);
  }finally{await f.close();}
});

t('보는 중 기록이 없는 이전 진행도는 초기화되지 않고, 사용자 발언 뒤에는 보고 있어도 답장이 먼저 도착',async()=>{
  let now=Date.now();const f=await fixture({stories:true,delivery:true,now:()=>now,random:()=>0.5,mode:'live',respond:async ctx=>({messages:[{speaker:ctx.characters[0].id,text:'무슨 일 있었어?',reply_to:null}],signals:[]})});
  try{
    const user=await f.newUser();await f.engine.handle(user,'POST','profile',{nickname:'하늘',age:23});
    const clock={get now(){return now},set now(v){now=v}};const story=async()=>(await f.rpc('sheshe_story_status',{p_user:user})).story;
    const w=watching(f.engine,user,clock);await w.look();let s;for(let i=0;i<3;i++)s=await w.until((await story()).nextAt);
    // 이번 변경 이전에 저장된 모양(watch·seenAt 없음)으로 되돌려도 위치·이력이 유지된다
    const old=await story();delete old.watch;delete old.seenAt;
    await f.sql('update public.sheshe_sessions set story=$1::jsonb where user_id=$2',[JSON.stringify(old),user]);
    now+=86400000;const next=watching(f.engine,user,clock,'tab_test_0009');s=await next.look();
    assertEquals(s.messages.length,3);assertEquals([(await story()).episode,(await story()).beat,(await story()).line],[old.episode,old.beat,old.line]);
    s=await next.until((await story()).nextAt);assertEquals(s.messages.length,4);
    // 사용자 발언: 답장이 예약된 동안에는 계속 보고 있어도 준비된 대사가 저장되지 않는다
    s=await send(f.engine,user,'오늘 좀 힘들었어',{watch:next.signal()});
    assertEquals((await f.sql('select 1 from public.sheshe_outbox')).length,1);
    for(let i=0;i<30;i++){now+=4000;s=await next.look();}
    assertEquals(s.messages.filter(m=>m.thread_id==='group'&&m.sender!=='user').length,4);
    await f.sql("update public.sheshe_outbox set deliver_at=now()-interval '1 second'");
    s=await next.look();const log=s.messages.filter(m=>m.thread_id==='group').map(m=>m.text);
    // JS 시계는 하루 넘게 앞서 있고 DB는 실제 시계로 flush한다. 빨라진 인사 일정이 이미 지났으면
    // 같은 조회에 다음 한 줄까지 올 수 있지만, 사용자 발언 → 생성 답장 → 준비된 대사 순서는 지킨다.
    assertEquals(log.slice(4,6),['오늘 좀 힘들었어','무슨 일 있었어?']);
    assert(log.length<=7);
    if(log.length===7)assertEquals(log[6],'안녕ㅋㅋ');
  }finally{await f.close();}
});

t('답장 연결: 준비된 대사의 reply_to는 실제 저장된 단톡 메시지만 가리키고, 지원 전 DB에서는 독립 문장으로 도착',async()=>{
  const spot=(()=>{for(const [e,ep] of episodes.entries())for(const [b,beat] of ep.beats.entries())for(const [l,line] of beat.lines.entries())if(line[2])return{e,b,l,beat,line};})();
  const run=async(options,strip)=>{
    let now=Date.now();const f=await fixture({stories:true,now:()=>now,...options});
    if(strip){const rpc=f.rpc;f.engine=(await import('../functions/_shared/engine.js')).createEngine({cards:f.cards,respond:async()=>({messages:[],signals:[]}),stories:true,delivery:false,now:()=>now,
      rpc:async(fn,args)=>{const value=await rpc(fn,args);if(fn==='sheshe_story_status'&&value)delete value.recent;return value;}});}
    const user=await f.newUser();await f.engine.handle(user,'POST','profile',{nickname:'하늘',age:23});
    const clock={get now(){return now},set now(v){now=v}};const w=watching(f.engine,user,clock);await w.look();
    // 연결 대사 바로 앞까지 진행한 위치에서 시작한다(앞선 대사들은 실제로 저장된다)
    const start={...(await f.rpc('sheshe_story_status',{p_user:user})).story,episode:spot.e,beat:spot.b,line:0};
    await f.sql('update public.sheshe_sessions set story=$1::jsonb where user_id=$2',[JSON.stringify(start),user]);
    let s;for(let i=0;i<=spot.l;i++)s=await w.until((await f.rpc('sheshe_story_status',{p_user:user})).story.nextAt);
    const rows=await f.sql(`select id,sender,text,reply_to,seq from public.sheshe_messages where user_id=$1 and thread_id='group' order by seq`,[user]);
    await f.close();return {rows,s};
  };
  const target=spot.beat.lines[spot.line[2].re];
  // 마이그레이션 적용 후: 대상 메시지의 실제 id로 연결, 문장은 그대로
  let {rows,s}=await run({});
  let last=rows.at(-1),linked=rows.find(m=>m.id===last.reply_to);
  assertEquals(rows.length,spot.l+1);assertEquals(last.text,spot.line[1]);assert(linked,'대상 메시지가 실제로 있음');
  assertEquals([linked.sender,linked.text],[target[0],target[1]]);assert(Number(linked.seq)<Number(last.seq));
  assertEquals(s.messages.at(-1).reply_to,linked.id); // 화면이 받는 값도 같은 id
  // 최근 메시지 목록을 받지 못하는 DB(마이그레이션 전): 연결하지 않고 독립 문장으로
  ({rows}=await run({},true));last=rows.at(-1);
  assertEquals(last.reply_to,null);assertEquals(last.text,spot.line[2].alt);
});

t('sheshe_story_save는 없는 메시지·다른 사용자의 메시지를 답장 대상으로 저장하지 않음',async()=>{
  const f=await fixture({stories:true});
  try{
    const user=await f.newUser(),stranger=await f.newUser();
    for(const id of [user,stranger])await f.engine.handle(id,'POST','profile',{nickname:'하늘',age:23});
    const times=JSON.stringify(scenes.map(x=>x.time));
    const add=async(owner,thread,text)=>{await f.rpc('sheshe_add_message',{p_user:owner,p_thread:thread,p_sender:'joy',p_text:text,p_kind:'text',p_reply_to:null,p_times:times});
      return (await f.sql('select id from public.sheshe_messages where user_id=$1 and text=$2',[owner,text]))[0];};
    const theirs=await add(stranger,'group','남의 방'),dm=await add(user,'joy','개인톡'),mine=await add(user,'group','우리 방');
    assert(theirs.id&&dm.id&&mine.id);
    const story=(await f.rpc('sheshe_story_status',{p_user:user})).story;
    const at=Date.now();
    assertEquals(await f.rpc('sheshe_story_save',{p_user:user,p_expected:story,p_next:story,p_messages:[
      {sender:'dan',text:'없는 대상',at,reply_to:'msg_missing'},{sender:'dan',text:'순번을 ID처럼',at,reply_to:'2'},{sender:'dan',text:'남의 메시지',at,reply_to:theirs.id},
      {sender:'dan',text:'다른 방',at,reply_to:dm.id},{sender:'dan',text:'실제 대상',at,reply_to:mine.id},{sender:'dan',text:'답장 아님',at}]}),true);
    const saved=Object.fromEntries((await f.sql(`select text,reply_to from public.sheshe_messages where user_id=$1 and sender='dan'`,[user])).map(m=>[m.text,m.reply_to]));
    assertEquals(saved,{'없는 대상':null,'순번을 ID처럼':null,'남의 메시지':null,'다른 방':null,'실제 대상':mine.id,'답장 아님':null});
    const status=await f.rpc('sheshe_story_status',{p_user:user});
    assert(status.recent.length<=12);assertEquals(status.recent.at(-1).text,'답장 아님');assert(!status.recent.some(m=>m.text==='개인톡'||m.text==='남의 방'));
    await assertRejects(()=>f.as('authenticated',user,`select public.sheshe_story_save('${user}',null,null,'[]'::jsonb)`),Error,'permission denied');
  }finally{await f.close();}
});

t('HTTP 층은 상태 조회의 보는 중 신호(질의 값)를 엔진에 전달',async()=>{
  const seen=[];const handler=createHandler({engine:{handle:async(...args)=>{seen.push(args);return {ok:true};}},verifyUser:async()=>'user-1',allowedOrigins:['https://app.example']});
  const headers={origin:'https://app.example',authorization:'Bearer token'};
  await handler(new Request('https://x.supabase.co/functions/v1/api/state?watch=group&viewer=tab_test_0001&n=7',{headers}));
  await handler(new Request('https://x.supabase.co/functions/v1/api/state',{headers}));
  await handler(new Request('https://x.supabase.co/functions/v1/api/leave',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({viewer:'tab_test_0001',n:8})}));
  assertEquals(seen[0],['user-1','GET','state',undefined,{watch:'group',viewer:'tab_test_0001',n:'7'}]);
  assertEquals(seen[1],['user-1','GET','state',undefined,{}]);
  assertEquals(seen[2],['user-1','POST','leave',{viewer:'tab_test_0001',n:8},{}]);
});

t('첫 단톡 입장에 불필요한 중복 DB 조회를 하지 않고 느린 연결에서도 인사 없이 시작',async()=>{
 let now=Date.now();const f=await fixture({stories:true,now:()=>now});
 try{
  const calls=[];const {createEngine}=await import('../functions/_shared/engine.js');
  const engine=createEngine({cards:f.cards,stories:true,now:()=>now,respond:async()=>{throw new Error('자동 대화는 AI를 호출하지 않음');},
   rpc:async(fn,args)=>{calls.push(fn);return f.rpc(fn,args);}});
  const user=await f.newUser();await engine.handle(user,'POST','profile',{nickname:'동작 확인',age:null});calls.length=0;
  const query={watch:'group',viewer:'tab_slow_connection',n:1};
  let s=await engine.handle(user,'GET','state',undefined,query);
  assertEquals(calls.filter(fn=>fn==='sheshe_flush_outbox').length,1);
  assertEquals(calls.filter(fn=>fn==='sheshe_snapshot').length,1);
  assertEquals(s.messages.length,0);assert(s.watching);
  now+=11000;s=await engine.handle(user,'GET','state',undefined,{...query,n:2});
  assertEquals(s.messages.length,1);assertEquals(s.messages[0].sender,'joy');
 }finally{await f.close();}
});
