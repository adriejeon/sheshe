import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {episodes,renderStoryText,createStory,advanceStory,interruptStory,storyContext,attentionLevel} from '../public/story.js';
import {createStore,createApp,buildModelContext} from '../server.mjs';
const ids=['momo','joy','dongdong','musique','cell','jadu','dan','hoi','loop','seori'];
const onboard=(store,sid)=>store.sql('UPDATE sessions SET profile=? WHERE id=?',JSON.stringify({nickname:'하늘',age:23,onboarded:true}),sid);

test('모든 에피소드는 끝까지 중복 없이 자연스러운 간격으로 재생되고 이름을 개인화함',()=>{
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
 const a=advanceStory(state,now,'하늘');assert.equal(a.messages.length,1);assert(a.state.nextAt>now);
 const b=advanceStory(a.state,now,'하늘');assert.equal(b.messages.length,0);
 assert.equal(state.line,0); // pure operation, caller's persisted state is untouched
});

test('유저가 끼어들면 미완성 농담의 나머지는 건너뛰고 다음 독립 대화 묶음에서 재개',()=>{
 let s=advanceStory(createStory(0),1200,'하늘').state;assert.equal(s.line,1);
 const out=interruptStory(s,1300,'오늘 좀 힘들었어');assert.equal(out.reply,null);
 assert.equal(out.state.beat,1);assert.equal(out.state.line,0);assert.equal(out.state.nextAt,46300);
 const next=advanceStory(out.state,46300,'하늘');assert.equal(next.messages[0].sender,'momo');
 assert.equal(next.messages[0].text.includes('안녕ㅋㅋ 나는 지민'),false);
});

test('준비된 선택 답장은 실제 공개된 질문에만 연결하고 질문·모호한 부정은 AI로 넘김',()=>{
 let state={...createStory(0),episode:1,choice:'side'};
 let out=interruptStory(state,100,'난 지민 편');assert.equal(out.reply[0][0],'joy');
 assert.equal(out.state.choices.side.evidence,'난 지민 편');
 for(const text of ['지민 편은 아니야','왜 지민 편이어야 해?','지민이랑 다인 둘 다','다른 얘기 해보자'])assert.equal(interruptStory(state,100,text).reply,null,text);
 state={...state,choice:null};assert.equal(interruptStory(state,100,'난 지민 편').reply,null);
 state={...state,choice:'bread'};assert.equal(interruptStory(state,100,'소금빵 안 좋아').state.choices.bread.option,'no');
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
 const busy=advanceStory(state,10000,'하늘',{busyUntil:25000});assert.equal(busy.messages.length,0);assert(busy.state.nextAt>=43000);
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
   onboard(store,sid);let s=app.snapshot(sid);assert.equal(s.messages.length,0);assert.equal(s.pendingReplies[0].deliverAt,now+1200);
   now+=1200;s=app.snapshot(sid);assert.equal(s.messages.length,1);assert(s.messages[0].text.includes('하늘'));
   assert.equal(app.snapshot(sid).messages.length,1);
   await app.sendMessage(sid,{threadId:'group',text:'안녕!',requestId:'story_hi_001'});assert.equal(calls,0);
   await app.sendMessage(sid,{threadId:'group',text:'오늘 좀 힘들었어',requestId:'story_free_001'});assert.equal(calls,1);
   assert(app.snapshot(sid).messages.some(m=>m.text==='무슨 일 있었어?'));
   const ctx=buildModelContext({store,sessionId:sid,threadId:'group',cast:['joy'],text:'음',replyTo:null});assert(ctx.story);
 }finally{store.db.close();}
});

test('스토리 진행 위치는 서버 재시작 뒤에도 이어지고 과거 대화는 지우지 않음',()=>{
 const dir=mkdtempSync(join(tmpdir(),'sheshe-story-'));const path=join(dir,'db.sqlite');let store=createStore(path);let now=Date.now();
 try{
   const sid=store.createSession().id;onboard(store,sid);let app=createApp({store,now:()=>now});app.snapshot(sid);now+=1200;
   app.snapshot(sid);assert.equal(store.session(sid).story.line,1);store.message(sid,'joy','user','나만 아는 개인톡');
   store.db.close();store=createStore(path);app=createApp({store,now:()=>now});let s=app.snapshot(sid);assert.equal(s.messages.filter(m=>m.thread_id==='group').length,1);
   now=store.session(sid).story.nextAt;s=app.snapshot(sid);assert.equal(s.messages.filter(m=>m.thread_id==='group').length,2);assert(s.messages.some(m=>m.text==='나만 아는 개인톡'));
 }finally{store.db.close();rmSync(dir,{recursive:true,force:true});}
});

test('공개 선택의 관심 점수는 지목한 인물에게만 더해지고 자동 대사는 점수를 올리지 않음',async()=>{
 const store=createStore();let now=Date.now();
 try{
   const sid=store.createSession().id;onboard(store,sid);const app=createApp({store,now:()=>now,delivery:false});app.snapshot(sid);
   const story={...createStory(now),episode:1,visibleEpisode:0,choice:'side'};store.sql('UPDATE sessions SET story=? WHERE id=?',JSON.stringify(story),sid);
   await app.sendMessage(sid,{threadId:'group',text:'난 지민 편',requestId:'public_choice_001'});
   assert.equal(store.get('SELECT interest FROM relations WHERE session_id=? AND character_id=?',sid,'joy').interest,2);
   assert.equal(store.get('SELECT interest FROM relations WHERE session_id=? AND character_id=?',sid,'dongdong').interest,0);
   assert.equal(app.snapshot(sid).remaining,100);
 }finally{store.db.close();}
});

test('자리를 비운 사이 생성 답장이 도착했더라도 자동 대사가 바로 추월하지 않음',async()=>{
 const store=createStore();let now=Date.now();
 try{
   const sid=store.createSession().id;onboard(store,sid);const app=createApp({store,now:()=>now,random:()=>0.5});app.snapshot(sid);
   await app.sendMessage(sid,{threadId:'group',text:'안녕!',requestId:'offline_pause_001'});
   now+=10*60000;const s=app.snapshot(sid);assert.equal(s.messages.filter(m=>m.sender!=='user').length,2);
   assert(store.session(sid).story.nextAt>=now+18000);
 }finally{store.db.close();}
});


test('대화명 받침에 맞는 조사를 붙임',()=>{
 assert.equal(renderStoryText('{nickname}는 찍는 쪽이야?', '하늘'),'하늘은 찍는 쪽이야?');
 assert.equal(renderStoryText('{nickname}은 좋아?', '수아'),'수아는 좋아?');
 assert.equal(renderStoryText('{nickname}가 고른 걸 {nickname}한테', '가람'),'가람이 고른 걸 가람한테');
});
