import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createApp,createStore,buildModelContext,createOpenAIResponder,validateTurn} from '../server.mjs';
import { scenes } from '../public/core.js';

test('고정 시나리오는 AI 호출·호감 증가 없이 저장되고 자유 대화의 문맥으로 전달됨',async t=>{
 let calls=0, context;
 const {client}=await fixture(t,{mode:'live',responder:async ctx=>{calls++;context=ctx;return {messages:[{speaker:ctx.characters[0].id,text:'나 아직 있어',reply_to:null}],signals:[]};}});
 const c=await client();let state=c.state,total=0;
 for(let i=0;i<scenes.length;i++){
  if(i)state=(await c.call('/api/scene',{})).body;
  total+=scenes[i].seed.length;
  assert.equal(state.scene.id,scenes[i].id);
  assert.equal(state.messages.length,total);
  assert.ok(state.messages.every(m=>m.sender!=='user'));
  assert.equal(state.remaining,100);
  assert.equal(state.threads.length,1);
  assert.equal(calls,0);
 }
 const result=await c.call('/api/message',{threadId:'group',text:'나도 아직 안 자',requestId:'authored_story_001'});
 assert.equal(result.status,200);assert.equal(calls,1);
 assert.ok(context.group_history.some(m=>m.text===scenes.at(-1).seed.at(-1)[1]));
});

async function fixture(t,options={}) {
 const store=createStore();const app=createApp({store,mode:'demo',...options});const server=http.createServer(app.handler);await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));store.db.close();});const base=`http://127.0.0.1:${server.address().port}`;
 async function client() { const initial=await fetch(base+'/api/state');const cookie=initial.headers.get('set-cookie').split(';')[0];const state=await initial.json(); return {state,async call(path,body){const res=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{cookie,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});return {status:res.status,body:await res.json()};}}; }
 return {store,app,base,client};
}

test('브라우저별 대화 분리와 프로필·별명 저장',async t=>{
 const {client}=await fixture(t);const a=await client(),b=await client();
 assert.equal(a.state.characters.length,10);assert.equal(a.state.mode,'demo');
 let r=await a.call('/api/profile',{nickname:'테스트',age:30,status:'쉬는 중'});assert.equal(r.body.profile.nickname,'테스트');
 r=await a.call('/api/alias',{characterId:'momo',alias:'모모 언니'});assert.equal(r.body.characters.find(c=>c.id==='momo').displayName,'모모 언니');
 assert.equal((await b.call('/api/state')).body.profile.nickname,'나');
 assert.equal((await a.call('/api/profile',{nickname:'테스트',age:17})).status,400);
 assert.equal((await a.call('/api/thread',{characterId:'constructor'})).status,404);
});

test('원본 기록·비공개 설정·환경 파일을 웹에 노출하지 않음',async t=>{
 const {base}=await fixture(t);for(const path of ['/.env.local','/server.mjs','/design/characters.v1.json','/KakaoTalk.csv','/%2eenv.local'])assert.equal((await fetch(base+path)).status,404,path);
 assert.equal((await fetch(base+'/')).status,200);assert.equal((await fetch(base+'/app.js')).status,200);
 const state=await (await fetch(base+'/api/state')).text();assert.ok(!state.includes('own_private_card'));assert.ok(!state.includes('romance_background'));
});

test('동시 중복 전송은 한 번만 생성하고 한 번만 저장',async t=>{
 let calls=0;const responder=async ctx=>{calls++;await new Promise(r=>setTimeout(r,20));return{messages:[{speaker:ctx.characters[0].id,text:'반가워!',reply_to:null}],signals:[]};};
 const {client}=await fixture(t,{responder});const c=await client();const body={threadId:'group',text:'안녕 친구들',requestId:'same_request_001'};
 const result=await Promise.all([c.call('/api/message',body),c.call('/api/message',body)]);assert.equal(calls,1);assert.ok(result.every(r=>r.status===200));const s=(await c.call('/api/state')).body;assert.equal(s.messages.filter(m=>m.sender==='user').length,1);assert.equal(s.remaining,99);
});

test('개인톡은 세션과 캐릭터의 대화 범위를 지킴',()=>{
 const store=createStore();try{const a=store.createSession(),b=store.createSession();store.message(a.id,'joy','user','다른 개인톡의 비밀');store.message(b.id,'momo','user','다른 사람의 비밀');store.message(a.id,'momo','user','모모에게만 한 이야기');
 const dm=buildModelContext({store,sessionId:a.id,threadId:'momo',cast:['momo'],text:'안녕',replyTo:null});const json=JSON.stringify(dm);assert.ok(json.includes('모모에게만 한 이야기'));assert.ok(!json.includes('다른 개인톡의 비밀'));assert.ok(!json.includes('다른 사람의 비밀'));assert.ok(dm.characters[0].private);
 const group=buildModelContext({store,sessionId:a.id,threadId:'group',cast:['momo'],text:'안녕',replyTo:null});assert.ok(!group.characters[0].private);assert.deepEqual(group.own_private_history,[]);
 }finally{store.db.close();}
});

test('대화에 따른 선톡은 생기고 셀은 먼저 연락하지 않음',async t=>{
 const {client}=await fixture(t);const c=await client();for(let i=0;i<3;i++){const r=await c.call('/api/message',{threadId:'group',text:'모모 오늘도 고생했어. 밥은 먹었어?ㅋㅋ',requestId:`first_dm_test_${i}`});assert.equal(r.status,200);}
 const s=(await c.call('/api/state')).body;assert.ok(s.threads.some(t=>t.kind==='dm'));assert.ok(!s.threads.some(t=>t.id==='cell'));assert.ok(s.messages.some(m=>m.thread_id!=='group'&&m.sender!=='user'));
});

test('호출 한도는 대화 초기화 후에도 유지',async t=>{
 const {client}=await fixture(t,{maxSessionCalls:1});const c=await client();assert.equal((await c.call('/api/message',{threadId:'joy',text:'안녕',requestId:'limit_test_1'})).status,200);await c.call('/api/reset',{});const r=await c.call('/api/message',{threadId:'joy',text:'다시 안녕',requestId:'limit_test_2'});assert.equal(r.status,429);assert.equal(r.body.code,'SESSION_LIMIT');
});

test('실패 재시도는 사용자의 메시지를 중복 저장하지 않음',async t=>{
 let count=0;const {client}=await fixture(t,{responder:async ctx=>{if(count++===0)throw new Error('network');return{messages:[{speaker:ctx.characters[0].id,text:'이제 왔어',reply_to:null}],signals:[]};}});const c=await client();const payload={threadId:'joy',text:'뭐 해?',requestId:'retry_test_1'};
 assert.equal((await c.call('/api/message',payload)).status,500);const r=await c.call('/api/message',payload);assert.equal(r.status,200);assert.equal(r.body.messages.filter(m=>m.thread_id==='joy'&&m.sender==='user').length,1);
});

test('OpenAI 요청은 서버 인증·구조화 응답·저장 끄기를 사용',async()=>{
 let request;const respond=createOpenAIResponder({apiKey:'test-only-not-a-real-key',fetchImpl:async(url,options)=>{request={url,...options};return{ok:true,json:async()=>({output:[{content:[{type:'output_text',text:JSON.stringify({messages:[{speaker:'momo',text:'안녕',reply_to:null}],signals:[]})}]}],usage:{input_tokens:10,output_tokens:5}})};}});
 const result=await respond({characters:[{id:'momo'}],channel:'단톡'});const body=JSON.parse(request.body);assert.equal(request.url,'https://api.openai.com/v1/responses');assert.equal(body.store,false);assert.equal(body.model,'gpt-6-luna');assert.equal(body.text.format.strict,true);assert.equal(body.reasoning.effort,'none');assert.equal(result.messages[0].text,'안녕');
});

test('응답의 잘못된 발화자·추측 근거·없는 답장 참조를 걸러냄',()=>{
 const ctx={characters:[{id:'momo'}],channel:'단톡',group_history:[],own_private_history:[],user_message:'오늘 밥 먹었어?'};const turn=validateTurn({messages:[{speaker:'joy',text:'나 끼기',reply_to:null},{speaker:'momo',text:'응!',reply_to:'fake'}],signals:[{trait:'care',evidence:'밥 먹었어?'},{trait:'calm',evidence:'없는 근거'}]},ctx);assert.equal(turn.messages.length,1);assert.equal(turn.messages[0].reply_to,null);assert.equal(turn.signals.length,1);assert.throws(()=>validateTurn({messages:{}},ctx));
});
