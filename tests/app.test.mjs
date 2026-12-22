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
 const store=createStore(':memory:',{legacySeed:!options.stories});const app=createApp({store,mode:'demo',delivery:false,stories:false,...options});const server=http.createServer(app.handler);await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));store.db.close();});const base=`http://127.0.0.1:${server.address().port}`;
 async function client() { const initial=await fetch(base+'/api/state');const cookie=initial.headers.get('set-cookie').split(';')[0];const state=await initial.json(); return {state,async call(path,body){const res=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{cookie,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});return {status:res.status,body:await res.json()};}}; }
 return {store,app,base,client};
}

test('브라우저별 대화 분리와 프로필·별명 저장',async t=>{
 const {client}=await fixture(t);const a=await client(),b=await client();
 assert.equal(a.state.characters.length,10);assert.equal(a.state.mode,'demo');
 let r=await a.call('/api/profile',{nickname:'테스트',age:30,status:'쉬는 중'});assert.equal(r.body.profile.nickname,'테스트');
 r=await a.call('/api/alias',{characterId:'momo',alias:'서연 언니'});assert.equal(r.body.characters.find(c=>c.id==='momo').displayName,'서연 언니');
 assert.equal((await b.call('/api/state')).body.profile.nickname,'');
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
 const store=createStore();try{const a=store.createSession(),b=store.createSession();store.message(a.id,'joy','user','다른 개인톡의 비밀');store.message(b.id,'momo','user','다른 사람의 비밀');store.message(a.id,'momo','user','서연에게만 한 이야기');
 const dm=buildModelContext({store,sessionId:a.id,threadId:'momo',cast:['momo'],text:'안녕',replyTo:null});const json=JSON.stringify(dm);assert.ok(json.includes('서연에게만 한 이야기'));assert.ok(!json.includes('다른 개인톡의 비밀'));assert.ok(!json.includes('다른 사람의 비밀'));assert.ok(dm.characters[0].private);
 const group=buildModelContext({store,sessionId:a.id,threadId:'group',cast:['momo'],text:'안녕',replyTo:null});assert.ok(!group.characters[0].private);assert.deepEqual(group.own_private_history,[]);
 }finally{store.db.close();}
});

test('대화에 따른 선톡은 생기고 채은은 먼저 연락하지 않음',async t=>{
 const {client}=await fixture(t);const c=await client();for(let i=0;i<3;i++){const r=await c.call('/api/message',{threadId:'group',text:'서연 오늘도 고생했어. 밥은 먹었어?ㅋㅋ',requestId:`first_dm_test_${i}`});assert.equal(r.status,200);}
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

test('캐릭터 생활 리듬에 따라 지연하고 연속 말풍선 간격을 따로 둠', async()=>{
 const {planDelivery}=await import('../public/core.js');
 const msg=speaker=>({speaker,text:'응',reply_to:null});
 const fast=planDelivery([msg('joy'),msg('joy'),msg('joy')],0,{now:1000,random:()=>0.5});
 const slow=planDelivery([msg('hoi')],0,{now:1000,random:()=>0.5});
 assert(fast[0].deliver_at<slow[0].deliver_at);
 assert(fast[1].deliver_at-fast[0].deliver_at>=350);
 assert(fast[2].deliver_at>fast[1].deliver_at);
 const busy=planDelivery([msg('joy')],0,{now:1000,random:()=>0});
 assert(busy[0].deliver_at>fast[0].deliver_at);
});

test('현재 장면에 없는 캐릭터도 이름·답장 지정으로 대화에 참여',async()=>{
 const {chooseCast}=await import('../public/core.js');
 const names={momo:'서연',joy:'지민',dongdong:'다인',dan:'다은',seori:'서아'};
 assert.equal(chooseCast({scene:0,turn_count:0},'서아 지금 뭐해?',null,names)[0],'seori');
 assert.equal(chooseCast({scene:0,turn_count:0},'그 얘기 좀 해줘','seori',names)[0],'seori');
});

test('모아 보내는 인물은 내용을 보존해 합치고, 분할형은 최대 네 말풍선을 유지',()=>{
 const ctx={characters:[{id:'joy'},{id:'cell'}],channel:'단톡',group_history:[],own_private_history:[],user_message:'안녕'};
 const messages=['joy','joy','joy','joy','cell','cell'].map((speaker,i)=>({speaker,text:`문장 ${i}`,reply_to:null}));
 const turn=validateTurn({messages,signals:[]},ctx);
 assert.equal(turn.messages.filter(m=>m.speaker==='joy').length,4);
 assert.equal(turn.messages.filter(m=>m.speaker==='cell').length,1);
 assert.equal(turn.messages.at(-1).text,'문장 4\n문장 5');
});

test('오래된 인용은 현재 방에서 찾아 전달하고 개인톡 답장에 단톡 참조를 붙이지 않음',()=>{
 const store=createStore();try{
 const s=store.createSession();const quoted=store.message(s.id,'joy','joy','예전 질문');
 for(let i=0;i<25;i++)store.message(s.id,'joy','user','다른 말');
 const ctx=buildModelContext({store,sessionId:s.id,threadId:'joy',cast:['joy'],text:'이거 답해줘',replyTo:quoted.id});
 assert.equal(ctx.reply_target.text,'예전 질문');assert(!ctx.own_private_history.some(m=>m.id===quoted.id));
 ctx.group_history=[{id:'group-secret-ref'}];
 const turn=validateTurn({messages:[{speaker:'joy',text:'응',reply_to:'group-secret-ref'}]},ctx);
 assert.equal(turn.messages[0].reply_to,null);
 }finally{store.db.close();}
});

test('도착 예정 답장은 저장 후 재접속해도 한 개씩 도착하며 중복 요청은 재예약하지 않음',async t=>{
 let clock=Date.now(),calls=0;
 const {client,store}=await fixture(t,{delivery:true,now:()=>clock,random:()=>0.5,responder:async()=>{calls++;return{messages:[{speaker:'joy',text:'하나',reply_to:null},{speaker:'joy',text:'둘',reply_to:null}],signals:[]};}});
 const c=await client(),body={threadId:'joy',text:'안녕',requestId:'scheduled_test_001'};
 let s=(await c.call('/api/message',body)).body;
 assert.equal(s.messages.filter(m=>m.thread_id==='joy').length,1);assert.equal(s.pendingReplies.length,1);
 assert.equal(store.get('SELECT COUNT(*) AS n FROM outbox').n,2);
 await c.call('/api/message',body);assert.equal(calls,1);assert.equal(store.get('SELECT COUNT(*) AS n FROM outbox').n,2);
 const due=store.all('SELECT deliver_at FROM outbox ORDER BY deliver_at');clock=due[0].deliver_at;
 s=(await c.call('/api/state')).body;assert.equal(s.messages.at(-1).text,'하나');assert.equal(s.threads.find(t=>t.id==='joy').unread,1);
 await c.call('/api/read',{threadId:'joy',throughSeq:s.messages.at(-1).seq});
 clock=due[1].deliver_at;s=(await c.call('/api/state')).body;assert.equal(s.messages.at(-1).text,'둘');assert.equal(s.threads.find(t=>t.id==='joy').unread,1);
 assert.equal(s.pendingReplies.length,0);assert.equal(store.get('SELECT COUNT(*) AS n FROM outbox').n,0);
});

test('추가 메시지가 도착 전 답장을 취소하고 읽음 확인 이후의 메시지는 미확인으로 남음',async t=>{
 let clock=Date.now();let call=0;
 const {client,store}=await fixture(t,{delivery:true,now:()=>clock,random:()=>0.5,responder:async()=>({messages:[{speaker:'joy',text:`답 ${++call}`,reply_to:null}],signals:[]})});
 const c=await client();await c.call('/api/message',{threadId:'joy',text:'첫말',requestId:'cancel_test_001'});
 let s=(await c.call('/api/message',{threadId:'joy',text:'새말',requestId:'cancel_test_002'})).body;
 assert.equal(store.get('SELECT COUNT(*) AS n FROM outbox').n,1);assert.equal(store.get('SELECT text FROM outbox').text,'답 2');
 const throughSeq=s.messages.at(-1).seq;clock+=100000;
 s=(await c.call('/api/state')).body;assert(!s.messages.some(m=>m.text==='답 1'));
 s=(await c.call('/api/read',{threadId:'joy',throughSeq})).body;
 assert.equal(s.threads.find(t=>t.id==='joy').unread,1);
 await c.call('/api/reset',{});assert.equal(store.get('SELECT COUNT(*) AS n FROM outbox').n,0);
});

test('읽은 위치 바로 다음의 첫 메시지를 찾고 기존 unread-only 응답도 지원',async()=>{
 const {firstUnread}=await import('../public/chat-view.js');
 const msgs=[{id:'a',seq:1,thread_id:'joy',sender:'joy'},{id:'b',seq:2,thread_id:'group',sender:'momo'},{id:'c',seq:3,thread_id:'joy',sender:'user'},{id:'d',seq:4,thread_id:'joy',sender:'joy'},{id:'e',seq:5,thread_id:'joy',sender:'joy'}];
 assert.equal(firstUnread(msgs,{id:'joy',readSeq:3,unread:2}).id,'d');
 assert.equal(firstUnread(msgs,{id:'joy',unread:2}).id,'d');
 assert.equal(firstUnread(msgs,{id:'joy',readSeq:5,unread:0}),null);
});

test('한 글자 이름을 일반 단어의 일부로 오인하지 않음',async()=>{
 const {chooseCast}=await import('../public/core.js');const names={dan:'단',cell:'셀',seori:'서아'};
 assert.equal(chooseCast({scene:1,turn_count:0},'일단 얘기해보자',null,names).includes('dan'),false);
 assert.equal(chooseCast({scene:0,turn_count:0},'셀카 봤어?',null,names).includes('cell'),false);
 assert.equal(chooseCast({scene:0,turn_count:0},'서아야 뭐해?',null,names)[0],'seori');
});

test('서버를 다시 만들어도 SQLite에 저장한 미도착 답장이 유지됨',async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=mkdtempSync(join(tmpdir(),'sheshe-outbox-'));let store=createStore(join(dir,'test.sqlite'));
 try{
   const sid=store.createSession().id;let clock=Date.now();
   const app=createApp({store,mode:'demo',now:()=>clock,random:()=>0.5});
   await app.sendMessage(sid,{threadId:'joy',text:'안녕',requestId:'restart_test_001'});
   assert.equal(store.get('SELECT COUNT(*) AS n FROM outbox').n,2);
   store.db.close();store=createStore(join(dir,'test.sqlite'));clock+=100000;
   const restarted=createApp({store,mode:'demo',now:()=>clock});
   const state=restarted.snapshot(sid);
   assert.equal(state.messages.filter(m=>m.thread_id==='joy' && m.sender==='joy').length,2);
   assert.equal(state.pendingReplies.length,0);
 }finally{store.db.close();rmSync(dir,{recursive:true,force:true});}
});

test('설정 전 사용자 프로필은 비어 있고 이전 기본값은 설정한 프로필과 구분함',async()=>{
 const {defaultProfile,normalizeProfile}=await import('../public/core.js');
 assert.deepEqual(defaultProfile(),{nickname:'',age:null,status:'',avatar:null,photos:[],onboarded:false});
 assert.equal(normalizeProfile({nickname:'나',status:'오늘도 천천히, 편하게.',onboarded:false}).nickname,'');
 const chosen={nickname:'제이',status:'집',age:23,avatar:null,onboarded:true};
 assert.deepEqual(normalizeProfile(chosen),{...chosen,photos:[]});
 assert.equal(normalizeProfile({nickname:'나',onboarded:true}).nickname,'나');
});

test('기본 프로필 아이콘은 최대 두 글자를 쓰고 이모지·조합 문자를 쪼개지 않음',async()=>{
 const {profileInitials}=await import('../public/chat-view.js');
 assert.equal(profileInitials('제이'),'제이');assert.equal(profileInitials('가나다'),'가나');
 assert.equal(profileInitials('제'),'제');assert.equal(profileInitials(''),'');assert.equal(profileInitials(null),'');
 assert.equal(profileInitials('🧑‍💻제이'),'🧑‍💻제');assert.equal(profileInitials(' é하늘 '),'é하');
});

test('여러 사용자 프로필 사진의 순서·대표 사진·삭제가 유지되고 다른 사용자에게 노출되지 않음',async t=>{
 const {client}=await fixture(t);const a=await client(),b=await client();
 const photos=['data:image/jpeg;base64,AA==','data:image/png;base64,AQ==','data:image/webp;base64,Ag=='];
 let r=await a.call('/api/profile',{nickname:'사진테스트',photos});assert.equal(r.status,200);
 assert.deepEqual(r.body.profile.photos,photos);assert.equal(r.body.profile.avatar,photos[0]);
 r=await a.call('/api/profile',{nickname:'새 이름'});assert.deepEqual(r.body.profile.photos,photos);
 r=await a.call('/api/profile',{nickname:'새 이름',photos:[photos[2],photos[0]]});assert.equal(r.body.profile.avatar,photos[2]);
 assert.equal((await a.call('/api/profile',{nickname:'새 이름',photos:[...photos,...photos]})).status,400);
 assert.deepEqual((await a.call('/api/state')).body.profile.photos,[photos[2],photos[0]]);
 assert.deepEqual((await b.call('/api/state')).body.profile.photos,[]);
 r=await a.call('/api/profile',{nickname:'새 이름',photos:[]});assert.deepEqual(r.body.profile.photos,[]);assert.equal(r.body.profile.avatar,null);
 assert.ok(r.body.characters.every(c=>c.photos.length>=1&&c.photos.length<=4&&c.photos[0]===c.avatar));
});
