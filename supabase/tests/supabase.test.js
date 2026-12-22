import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { fixture, send, requestId } from './harness.js';
import { AppError, createOpenAIResponder } from '../functions/_shared/ai.js';
import { createHandler, parseOrigins, defaultOrigins } from '../functions/_shared/http.js';
import { generated } from '../../scripts/sync-functions.mjs';
import { scenes } from '../../public/core.js';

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
    assert(dm.includes('서연에게만 한 말')); assert(!dm.includes('지민에게만 한 말')); assert(!dm.includes('다른 사람의 비밀'));
    await send(f.engine, a, '단톡 인사');
    const group = seen.at(-1); assertEquals(group.channel, '단톡'); assertEquals(group.own_private_history, []);
    assert(group.characters.every(c => !c.private)); assert(!JSON.stringify(group).includes('서연에게만 한 말'));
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
    const snapshots=await Promise.all(Array.from({length:5},()=>f.engine.handle(user,'GET','state')));
    for(const state of snapshots)assertEquals(state.messages.length,1);
    assert(snapshots[0].messages[0].text.includes('하늘'));assertEquals((await f.sql('select * from public.sheshe_messages')).length,1);
    s=await send(f.engine,user,'안녕!');assertEquals(calls,0);assertEquals(s.remaining,100);
    assert(s.messages.some(m=>m.text.includes('하늘 안녕')));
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
    const old=(await f.rpc('sheshe_story_status',{p_user:user})).story;
    now+=1200;await f.engine.handle(user,'GET','state');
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
