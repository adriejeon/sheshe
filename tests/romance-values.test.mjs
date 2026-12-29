import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createStore,createApp,buildModelContext,validateTurn} from '../server.mjs';
import {createStory,episodes,ensureStory,meetups,storyContext,STORY_VERSION} from '../public/story.js';
import {weights,contactReason,detectSignals} from '../public/core.js';

test('소모임 참석 범위만 공유하고 지정된 썸이나 직업 공동 작업 이력을 전달하지 않음',()=>{
 const ctx=storyContext(createStory(0),['momo']);
 assert(ctx.premise.includes('익명 단톡'));assert(ctx.premise.includes('직접 만난 적 없다'));
 assert.equal(ctx.relationships.length,1);assert(ctx.relationships[0].members.includes('cell'));
 assert(!meetups.some(m=>m.members.includes('momo')&&m.members.includes('musique')));
 assert(!meetups.some(m=>m.members.includes('cell')&&m.members.includes('seori')));
 const lines=episodes.flatMap(e=>e.beats.flatMap(b=>b.lines.map(l=>l[1]))).join('\n');
 assert(!/데모|카메라|우산|연습 영상|대본|무대/.test(lines));
 // 캐릭터끼리만 떠들지 않고 모든 화제에서 유저에게 질문한다. 질문은 묶음 마지막에 두어 답할 틈을 준다.
 for(const ep of episodes){
  assert(ep.beats.some(b=>b.lines.some(l=>l[1].includes('{nickname}')&&l[1].includes('?'))));
  for(const b of ep.beats)b.lines.forEach((l,i)=>{
   if(l[1].includes('{nickname}')&&l[1].includes('?')){assert.equal(i,b.lines.length-1);assert.equal(l[2],undefined);}
  });
 }
});

test('이전 스토리 버전의 기억·선택은 재사용하지 않으며 대화 이력은 보존',()=>{
 const old={...createStory(0),version:1,finished:true,memories:['함께 작업했다'],choices:{side:'joy'}};
 const history=[{sender:'user',text:'나는 사랑해도 혼자 있는 시간은 필요해',created_at:100}];
 const copy=structuredClone(history);const next=ensureStory(old,1000,()=>history);
 assert.equal(next.version,STORY_VERSION);assert.equal(next.episode,1);assert(next.greeted);
 assert.deepEqual(next.memories,[]);assert.deepEqual(next.choices,{});assert.deepEqual(history,copy);
 const sameGreeting=[{sender:'joy',text:'어 하늘 들어왔다'},{sender:'joy',text:'안녕ㅋㅋ 나는 지민!'}];
 assert.equal(ensureStory(old,1000,()=>sameGreeting).episode,1);
});

test('가치관 접점은 해당 인물에게만 가산하고 근거 없는 신호는 차단',()=>{
 const text='나는 연락을 재촉하기보다 서로 생활을 존중하는 연애가 좋아';
 const ctx={characters:[{id:'hoi'},{id:'loop'}],channel:'단톡',group_history:[],own_private_history:[],user_message:text};
 const turn=validateTurn({messages:[{speaker:'hoi',text:'난 그런 게 편해',reply_to:null}],signals:[
   {trait:'values_hoi',evidence:text},{trait:'values_momo',evidence:text},
   {trait:'values_loop',evidence:'연애가 좋아'},{trait:'values_loop',evidence:'원문에 없는 충분히 긴 문장'},
 ]},ctx);
 assert.deepEqual(turn.signals,[{trait:'values_hoi',evidence:text}]);
 assert.equal(weights.hoi.values_hoi,3);assert.equal(weights.loop.values_hoi,undefined);
 assert(!detectSignals(text).some(s=>s.trait.startsWith('values_'))); // 단어만으로 의미 접점을 만들지 않음
 assert.equal(contactReason('loop',[{text,traits:['values_hoi']}]),null);
});

test('가치관 대화 후 해당 인물이 실제 단톡 발언을 근거로 개인톡을 시작함',async()=>{
 const store=createStore();let now=100000;let contact;
 try {
   const sid=store.createSession().id;
   store.sql('UPDATE sessions SET profile=?,story=? WHERE id=?',JSON.stringify({nickname:'하늘',onboarded:true}),JSON.stringify({...createStory(now),episode:3,visibleEpisode:3,nextAt:now+999999}),sid);
   const app=createApp({store,now:()=>now,delivery:false,responder:async ctx=>{
     if(ctx.initiating){contact=ctx;return{messages:[{speaker:'hoi',text:'아까 서로 생활을 존중한다는 말, 나도 그런 게 편해.',reply_to:null}],signals:[]};}
     assert.equal(ctx.characters[0].id,'hoi');assert(ctx.characters[0].attraction.includes('차분'));
     return{messages:[{speaker:'hoi',text:'응. 내 생활도 있어야 오래 만나지.',reply_to:null}],signals:[{trait:'values_hoi',evidence:ctx.user_message}]};
   }});
   for(let i=0;i<3;i++){
     await app.sendMessage(sid,{threadId:'group',text:'지우, 나는 서로 생활을 존중하고 차분하게 얘기하는 연애가 좋아',requestId:`values_flow_00${i}`});
     const messages=app.snapshot(sid).messages;
     assert.equal(messages.some(m=>m.thread_id==='hoi'),i>=1);
   }
   assert(contact);assert.equal(contact.channel,'개인톡');assert(contact.contact_reason.text.includes('서로 생활을 존중'));
   assert(contact.characters[0].shared_memories.some(e=>e.traits.includes('values_hoi')));
   assert.equal(store.get('SELECT interest FROM relations WHERE session_id=? AND character_id=?',sid,'hoi').interest,9);
   assert.equal(store.get('SELECT interest FROM relations WHERE session_id=? AND character_id=?',sid,'loop').interest,0);
   assert.equal(app.snapshot(sid).threads.filter(t=>t.kind==='dm').length,1);
   const group=buildModelContext({store,sessionId:sid,threadId:'group',cast:['momo'],text:'응',replyTo:null});
   assert(!group.characters[0].private);assert(!JSON.stringify(group.characters).includes('전남친'));
 } finally { store.db.close(); }
});

test('캐릭터의 직업과 기존 연애 취향·비공개 과거는 유지',()=>{
 const {characters}=JSON.parse(readFileSync(new URL('../design/runtime_character_cards.v1.json',import.meta.url)));
 const momo=characters.find(c=>c.id==='momo');
 assert(momo.public_card.job.includes('프로듀서'));assert(!momo.public_card.personality.includes('데모'));
 assert.equal(momo.own_private_card.romance_background.sexual_orientation,'바이(양성애자)');
 assert(momo.own_private_card.preferences.attracted_to.includes('담백한 태도'));
});

test('새 썸 속도 에피소드는 기존 진행도를 유지하고 이전 완주 세션에는 새 부분만 이어짐',async()=>{
 const {advanceStory}=await import('../public/story.js');
 const index=episodes.findIndex(e=>e.id==='courtship-pace');assert.equal(index,episodes.length-1);
 let state=createStory(0);const log=[];
 while(state.episode<index){
   const out=advanceStory(state,state.nextAt,'하늘');
   log.push({...out.messages[0],created_at:out.messages[0].at});state=out.state;
 }
 // 이 에피소드가 추가되기 전 마지막 장면까지 보고 종료했던 저장분.
 const finished={...state,episode:index-1,visibleEpisode:index-1,finished:true,nextAt:null};
 const resumed=ensureStory(finished,9999999,()=>log);
 assert.equal(resumed.episode,index);assert.equal(resumed.beat,0);assert.equal(resumed.line,0);assert.equal(resumed.finished,false);
 const next=advanceStory(resumed,resumed.nextAt,'하늘');
 assert.equal(next.messages[0].text,episodes[index].beats[0].lines[0][1]);
 assert(!log.some(m=>m.sender===next.messages[0].sender&&m.text===next.messages[0].text));
 assert.equal(ensureStory(state,9999999,()=>{throw new Error('정상 진행도는 재복원하지 않음');}),state);
});
