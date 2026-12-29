import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {episodes,renderStoryText,createStory,advanceStory,interruptStory,storyContext,attentionLevel} from '../public/story.js';
import {createStore,createApp,buildModelContext} from '../server.mjs';
import {watcher} from './watching.mjs';
import {WATCH,QUIET} from '../public/pacing.js';
const ids=['momo','joy','dongdong','musique','cell','jadu','dan','hoi','loop','seori'];
const onboard=(store,sid)=>store.sql('UPDATE sessions SET profile=? WHERE id=?',JSON.stringify({nickname:'하늘',age:23,onboarded:true}),sid);

test('모든 에피소드는 끝까지 중복 없이 자연스러운 간격으로 재생되고 유저를 불러 참여시킴',()=>{
 let state=createStory(1000000),now=1000000,seen=[],steps=0;
 while(!state.finished && steps++<400){
   now=state.nextAt;const out=advanceStory(state,now,'하늘');assert.equal(out.messages.length,1);
   assert(ids.includes(out.messages[0].sender));assert(!out.messages[0].text.includes('{nickname}'));seen.push(out.messages[0]);
   if(!out.state.finished)assert(out.state.nextAt>now);state=out.state;
 }
 const total=episodes.reduce((n,e)=>n+e.beats.reduce((n,b)=>n+b.lines.length,0),0);
 assert.equal(seen.length,total);assert(seen.some(m=>m.text.includes('하늘')));
 assert.equal(advanceStory(state,now+86400000,'하늘').messages.length,0);
 assert.equal(steps,total);
});

test('오프라인에 쌓인 대사를 몰아서 보내지 않고 다음 말풍선부터 간격을 유지',()=>{
 const state=createStory(0),now=5*86400000;
 // 재접속한 순간에는 밀린 대사를 던지지 않는다. 지금부터 쓰는 것처럼 잠깐 뒤에 한 줄만 잇는다.
 const back=advanceStory(state,now,'하늘');assert.equal(back.messages.length,0);
 assert(back.state.nextAt>=now+1500 && back.state.nextAt<=now+8000);
 const a=advanceStory(back.state,back.state.nextAt,'하늘');assert.equal(a.messages.length,1);assert(a.state.nextAt>back.state.nextAt);
 const b=advanceStory(a.state,back.state.nextAt,'하늘');assert.equal(b.messages.length,0);
 assert.equal(state.line,0); // pure operation, caller's persisted state is untouched
});

test('유저가 끼어들면 미완성 농담의 나머지는 건너뛰고 다음 독립 대화 묶음에서 재개',()=>{
 let s=advanceStory(createStory(0),1200,'하늘').state;assert.equal(s.line,1);
 const out=interruptStory(s,1300,'오늘 좀 힘들었어');assert.equal(out.reply,null);
 assert.equal(out.state.beat,1);assert.equal(out.state.line,0);assert.equal(out.state.nextAt,1300+QUIET.afterUser);
 const next=advanceStory(out.state,out.state.nextAt,'하늘');assert.equal(next.messages[0].sender,'momo');
 assert.equal(next.messages[0].text.includes('안녕ㅋㅋ 나는 지민'),false);
});

test('가치관 답변은 고정 선택지나 정답으로 판정하지 않고 자유 대화로 전달',()=>{
 const state={...createStory(0),episode:1,choice:'side'};
 for(const text of ['난 지민 편','나는 좋아해도 혼자만의 시간이 필요해','기다리는 건 싫어','그 얘기는 하고 싶지 않아']) {
   const out=interruptStory(state,100,text);assert.equal(out.reply,null);assert.equal(out.attentionTarget,null);
 }
});

test('이미 보낸 인사와 새 유저의 인사를 구분하고 첫 인사는 무료로 자연스럽게 받음',()=>{
 let state=advanceStory(createStory(0),1200,'하늘').state;
 const out=interruptStory(state,2000,'안녕!');assert(out.reply);assert.equal(out.state.welcomeReply,true);
 assert.equal(interruptStory(out.state,2100,'안녕!').reply,null);
 assert.equal(interruptStory(createStory(0),1000,'안녕! 지금 무슨 얘기해?').reply,null);
});

test('생성 중이거나 답장이 도착 중이면 자동 대화를 멈춤',()=>{
 const state=createStory(0);
 assert.equal(advanceStory(state,10000,'하늘',{pending:true}).messages.length,0);
 const busy=advanceStory(state,10000,'하늘',{busyUntil:25000});assert.equal(busy.messages.length,0);assert(busy.state.nextAt>=25000+QUIET.afterReply);
});

test('AI 문맥에는 아직 도착하지 않은 사건·대사·선택지를 넣지 않음',()=>{
 let s=createStory(0),ctx=storyContext(s,['joy']);assert.equal(ctx.witnessed_memories.length,0);
 assert(!JSON.stringify(ctx).includes('우산 두 개'));assert(!JSON.stringify(ctx).includes('영상 편집하는데'));
 const b=episodes[0].beats[0];for(let i=0;i<b.lines.length;i++)s=advanceStory(s,s.nextAt,'하늘').state;
 ctx=storyContext(s,['joy']);assert.equal(ctx.witnessed_memories.length,1);
 assert.equal(storyContext({...s,episode:1},['momo']).situation,episodes[0].title);
 assert.notEqual(attentionLevel({familiarity:0,interest:0}),attentionLevel({familiarity:5,interest:9}));
});

test('로컬 실사용: 입장 후에만 환영하고 한 줄씩 도착, 무료 인사와 자유 답장을 구분',async()=>{
 const store=createStore();let now=Date.now(),calls=0;
 try{
   const sid=store.createSession().id;const app=createApp({store,stories:true,now:()=>now,random:()=>0.5,delivery:false,responder:async ctx=>{calls++;assert(ctx.story);return{messages:[{speaker:ctx.characters[0].id,text:'무슨 일 있었어?',reply_to:null}],signals:[]};}});
   assert.equal(app.snapshot(sid).messages.length,0);assert.equal(store.session(sid).story,null);
   const clock={get now(){return now},set now(v){now=v}};const w=watcher(x=>app.snapshot(sid,x),clock);
   onboard(store,sid);let s=app.snapshot(sid);assert.equal(s.messages.length,0);assert.deepEqual(s.pendingReplies,[]); // 단톡 입장 전
   s=w.look();assert.equal(s.messages.length,0);assert.equal(s.pendingReplies[0].deliverAt,store.session(sid).story.nextAt);assert(s.pendingReplies[0].deliverAt>=now+WATCH.lead[0]);
   s=w.until(store.session(sid).story.nextAt);assert.equal(s.messages.length,1);assert.equal(s.messages[0].text,'어서와ㅋㅋ');
   assert.equal(w.look().messages.length,1);
   await app.sendMessage(sid,{threadId:'group',text:'안녕!',requestId:'story_hi_001'});assert.equal(calls,0);
   await app.sendMessage(sid,{threadId:'group',text:'오늘 좀 힘들었어',requestId:'story_free_001'});assert.equal(calls,1);
   assert(app.snapshot(sid).messages.some(m=>m.text==='무슨 일 있었어?'));
   const ctx=buildModelContext({store,sessionId:sid,threadId:'group',cast:['joy'],text:'음',replyTo:null});assert(ctx.story);
 }finally{store.db.close();}
});

test('스토리 진행 위치는 서버 재시작 뒤에도 이어지고 과거 대화는 지우지 않음',()=>{
 const dir=mkdtempSync(join(tmpdir(),'sheshe-story-'));const path=join(dir,'db.sqlite');let store=createStore(path);let now=Date.now();
 try{
   const sid=store.createSession().id;onboard(store,sid);let app=createApp({store,now:()=>now});
   const clock={get now(){return now},set now(v){now=v}};const w=watcher(x=>app.snapshot(sid,x),clock);
   w.look();w.until(store.session(sid).story.nextAt);assert.equal(store.session(sid).story.line,1);store.message(sid,'joy','user','나만 아는 개인톡');
   store.db.close();store=createStore(path);app=createApp({store,now:()=>now});let s=app.snapshot(sid);assert.equal(s.messages.filter(m=>m.thread_id==='group').length,1);
   s=w.until(store.session(sid).story.nextAt);assert.equal(s.messages.filter(m=>m.thread_id==='group').length,2);assert(s.messages.some(m=>m.text==='나만 아는 개인톡'));
 }finally{store.db.close();rmSync(dir,{recursive:true,force:true});}
});

test('자동 대사·주제 질문을 읽기만 해서는 관심 점수가 오르지 않음',()=>{
 const store=createStore();let now=Date.now();
 try {
   const sid=store.createSession().id;onboard(store,sid);const app=createApp({store,now:()=>now,delivery:false});
   const clock={get now(){return now},set now(v){now=v}};const w=watcher(x=>app.snapshot(sid,x),clock);w.look();
   for(let i=0;i<25;i++)w.until(store.session(sid).story.nextAt);
   assert.equal(store.all("SELECT 1 FROM messages WHERE session_id=? AND thread_id='group'",sid).length,25);
   for(const r of store.all('SELECT * FROM relations WHERE session_id=?',sid))assert.equal(r.interest,0);
   assert.equal(app.snapshot(sid).remaining,100);
 } finally { store.db.close(); }
});

test('자리를 비운 사이 생성 답장이 도착했더라도 자동 대사가 바로 추월하지 않음',async()=>{
 const store=createStore();let now=Date.now();
 try{
   const sid=store.createSession().id;onboard(store,sid);const app=createApp({store,now:()=>now,random:()=>0.5});app.snapshot(sid);
   await app.sendMessage(sid,{threadId:'group',text:'안녕!',requestId:'offline_pause_001'});
   now+=10*60000;const s=app.snapshot(sid);assert.equal(s.messages.filter(m=>m.sender!=='user').length,2);
   assert(store.session(sid).story.nextAt>=now+QUIET.afterReply);
 }finally{store.db.close();}
});


test('대화명 받침에 맞는 조사를 붙임',()=>{
 assert.equal(renderStoryText('{nickname}는 찍는 쪽이야?', '하늘'),'하늘은 찍는 쪽이야?');
 assert.equal(renderStoryText('{nickname}은 좋아?', '수아'),'수아는 좋아?');
 assert.equal(renderStoryText('{nickname}가 고른 걸 {nickname}한테', '가람'),'가람이 고른 걸 가람한테');
 for(const [nickname,expected] of [
  ['하늘','하늘이랑 얘기했어'],['수아','수아랑 얘기했어'],
  ['하늘☁️','하늘☁️이랑 얘기했어'],['수아✨','수아✨랑 얘기했어'],
  ['가람  ','가람  이랑 얘기했어'],['수아'.normalize('NFD'),'수아'.normalize('NFD')+'랑 얘기했어'],
 ])assert.equal(renderStoryText('{nickname}이랑 얘기했어',nickname),expected);
 assert.equal(renderStoryText('{nickname}로 보내줘','하늘'),'하늘로 보내줘'); // ㄹ 받침
 assert.equal(renderStoryText('{nickname}로 보내줘','가람'),'가람으로 보내줘');
 assert.equal(renderStoryText('{nickname}이라고 했어','수아'),'수아라고 했어');
 assert.equal(renderStoryText('{nickname}랑 {nickname}가 골라','봄'),'봄이랑 봄이 골라');
 assert.equal(renderStoryText('{nickname}은?', '7'),'7은?');
 assert.equal(renderStoryText('{nickname}는?', '2'),'2는?');
 assert.equal(renderStoryText('{nickname}는 어때?', 'Alex'),'Alex는 어때?'); // 모르는 발음은 추측하지 않음
});

test('입장 초반 유저에게 직접 묻고 기다리며, 유저의 답을 생성 문맥으로 먼저 전달한다',async()=>{
 const store=createStore();let now=100000,calls=0,context;
 try{
  const sid=store.createSession().id;
  store.sql('UPDATE sessions SET profile=? WHERE id=?',JSON.stringify({nickname:'감자',age:25,onboarded:true}),sid);
  const app=createApp({store,now:()=>now,delivery:false,responder:async ctx=>{
   calls++;context=ctx;return{messages:[{speaker:ctx.characters[0].id,text:'무슨 게임 하고 있어?',reply_to:null}],signals:[]};
  }});
  const clock={get now(){return now},set now(v){now=v}},w=watcher(q=>app.snapshot(sid,q),clock);
  w.look();let s;for(let i=0;i<6;i++)s=w.until(store.session(sid).story.nextAt);
  assert.equal(s.messages.at(-1).text,'감자, 지금 뭐 하다가 왔어?');
  const count=s.messages.length,until=store.session(sid).story.nextAt;
  s=w.until(until-1);assert.equal(s.messages.length,count,'유저 답변 전에 다른 캐릭터가 대신 답하지 않음');
  await app.sendMessage(sid,{threadId:'group',text:'집에서 게임하고 있었어',requestId:'user_focus_001'});
  assert.equal(calls,1);assert.equal(context.player.nickname,'감자');assert.equal(context.user_message,'집에서 게임하고 있었어');
  assert(context.group_history.some(m=>m.sender==='user'&&m.text==='집에서 게임하고 있었어'));
  assert(context.group_history.some(m=>m.text==='감자, 지금 뭐 하다가 왔어?'));
  assert(context.story.rule.includes('대화의 중심은 유저'));
  s=app.snapshot(sid);assert.equal(s.messages.at(-1).text,'무슨 게임 하고 있어?');
 }finally{store.db.close();}
});
