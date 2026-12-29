// 메시지 속도와 입력 중 표시: 시간 계산(pacing.js)과 서버가 내보내는 상태 전환.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pace,planReplies,typeMs,readMs,thinkMs,keystrokes,messageKind,asksUser,scheduledTyping,seeded,paceProfiles,LIMITS,QUIET,WATCH,WELCOME} from '../public/pacing.js';
import {watcher} from './watching.mjs';
import {episodes,createStory,advanceStory,interruptStory,storyPace,storyTyping} from '../public/story.js';
import {createApp,createStore} from '../server.mjs';

const mid=()=>0.5;
const PRIOR='좋아하긴 하는데 잘해줄 자신은 없다는 말 있잖아';
const SHORT='ㅋㅋ', MEDIUM='근데 그 말을 듣는 쪽은 뭘 해야 해?', LONG='나는 마음이 있다는 걸 계속 설명해야 하는 관계는 못 하겠어. 행동이 너무 다르면';
const after=(text,speaker='momo',extra={})=>pace({text,speaker,prevText:PRIOR,prevSpeaker:'jadu',rand:mid,...extra});
const onboard=(store,sid,nickname='하늘')=>store.sql('UPDATE sessions SET profile=? WHERE id=?',JSON.stringify({nickname,age:23,status:'',avatar:null,photos:[],onboarded:true}),sid);

test('말의 종류: 맞장구·보통·긴 의견과 연애 이야기를 구분',()=>{
 for(const t of ['ㅋㅋ','ㅋㅋㅋㅋㅋ','응','맞아','그니까ㅋㅋ','헐','ㅇㅇ'])assert.equal(messageKind(t),'reaction',t);
 assert.equal(messageKind('노래는 출근했네'),'normal');assert.equal(messageKind(MEDIUM),'normal');
 assert.equal(messageKind(LONG),'serious');assert.equal(messageKind('좋아하는 거랑 잘 사귀는 건 다를 수는 있지'),'serious');
});

test('한국어 타수: 글자 수가 아니라 자모 수를 세고 반복 입력은 거의 시간이 들지 않음',()=>{
 assert.equal(keystrokes('가'),2);assert.equal(keystrokes('강'),3);assert(keystrokes('괜찮')>keystrokes('가나'));
 assert(keystrokes('ㅋㅋㅋㅋㅋㅋㅋㅋ')<keystrokes('가나'));
 assert(typeMs('ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ','momo',mid)<typeMs('오늘 좀 힘들었어','momo',mid));
});

test('짧은 맞장구 < 중간 문장 < 긴 의견 순으로 늦게 도착하고 최소·최대 시간을 지킴',()=>{
 const s=after(SHORT),m=after(MEDIUM),l=after(LONG);
 assert(s.total<m.total && m.total<l.total,`${s.total} ${m.total} ${l.total}`);
 assert(s.total>=LIMITS.reply[0] && s.total<=2500,`맞장구 ${s.total}`);
 assert(m.total>=2000 && m.total<=5000,`중간 ${m.total}`);
 assert(l.total>=5000 && l.total<=LIMITS.reply[1],`긴 의견 ${l.total}`);
 // 긴 말은 읽고 생각하는 시간이 따로 느껴진다.
 assert(l.think>m.think*2);assert(l.type>m.type);
 // 아무리 길어도 상한을 넘지 않고, 난수가 극단이어도 범위 안.
 const huge='정말 '.repeat(200);
 for(const rand of [()=>0,()=>0.999,mid]){const p=after(huge,'seori',{rand});assert(p.type<=LIMITS.type[1]);assert(p.total<=LIMITS.reply[1]);assert(after(SHORT,'joy',{rand}).total>=LIMITS.reply[0]);}
});

test('글자 수에 단순 비례하지 않음: 두 배 길이가 두 배 시간이 아니고 문장 사이에 쉼이 듦',()=>{
 const one='오늘은 그냥 집에 가고 싶어',two=one+' '+one;
 assert(typeMs(two,'momo',mid)<typeMs(one,'momo',mid)*2);
 assert(typeMs('그건 싫어. 나는 그래.','momo',mid)>typeMs('그건 싫어 나는 그래','momo',mid));
 const seen=new Set();for(let i=0;i<20;i++)seen.add(typeMs(MEDIUM,'momo',seeded('v'+i)));
 assert(seen.size>10);const all=[...seen];assert(Math.max(...all)/Math.min(...all)<1.35); // 소폭의 변동
});

test('인물별 속도: 같은 문장도 빠른 사람과 차분한 사람의 도착 시간이 다름',()=>{
 const t=id=>after(LONG,id).total;
 assert(t('joy')<t('momo') && t('momo')<t('cell') && t('joy')<t('seori'),`${t('joy')} ${t('momo')} ${t('cell')} ${t('seori')}`);
 assert(thinkMs(LONG,'joy',mid)<thinkMs(LONG,'cell',mid));assert(readMs(PRIOR,'joy',mid)<readMs(PRIOR,'hoi',mid));
 assert.deepEqual(Object.keys(paceProfiles).sort(),['cell','dan','dongdong','hoi','jadu','joy','loop','momo','musique','seori']);
});

test('다른 사람의 응답은 앞말을 읽을 시간이 있고, 긴 앞말일수록 더 걸림',()=>{
 const p=after(MEDIUM);assert(p.read>=400);assert(p.total-p.type>=p.read); // 입력 시작 전에 읽기가 끝난다
 assert(readMs(LONG,'momo',mid)>readMs('응','momo',mid));
});

test('같은 사람의 연속 말풍선은 읽기 없이 더 빨리 이어지지만 한꺼번에 도착하지 않음',()=>{
 const other=after(MEDIUM,'joy'),same=pace({text:MEDIUM,speaker:'joy',prevText:PRIOR,prevSpeaker:'joy',rand:mid});
 assert.equal(same.read,0);assert(same.total<other.total);assert(same.total>=LIMITS.burst[0]);
 const quick=pace({text:'ㅋㅋ',speaker:'joy',prevText:'응',prevSpeaker:'joy',rand:()=>0});assert(quick.total>=LIMITS.burst[0]);
 assert(quick.total-quick.type>=500);assert(quick.type>=LIMITS.type[0]); // 표시가 꺼졌다 바로 켜지거나 한순간만 보이지 않는다
});

test('짧은 핑퐁이 이어지면 숨을 고르고, 사용자에게 물은 뒤에는 일반 간격보다 훨씬 오래 기다림',()=>{
 const base=after(MEDIUM).total;
 assert(after(MEDIUM,'momo',{shortRun:3}).total>=base+QUIET.breather[0]);
 assert.equal(after(MEDIUM,'momo',{shortRun:2}).total,base);
 assert(after(MEDIUM,'momo',{askedUser:true}).total>=base+QUIET.askedUser[0]);
 assert.equal(asksUser('{nickname}는 어때?'),true);assert.equal(asksUser('근데 그건 왜 그래?'),false);
 assert.equal(asksUser('하늘은 어때?',{nickname:'하늘'}),true);assert.equal(asksUser('무슨 일 있었어?',{direct:true}),true);
});

test('생성 답장 계획: 읽기→입력 순서, 입력 구간은 도착 직전, 화자 사이에 겹치지 않음',()=>{
 const plan=planReplies([{speaker:'joy',text:'아ㅋㅋㅋㅋ 그쪽으로 가네'},{speaker:'joy',text:'방금 일하다 웃음 새서 망함'},{speaker:'dan',text:'나도 그건 그래'}],{cast:['joy','dan'],now:1000,random:mid,prior:'오늘 회사에서 웃긴 일 있었어'});
 for(const m of plan){assert(m.typing_at<m.deliver_at);assert(m.deliver_at-m.typing_at<=LIMITS.type[1]);}
 assert(plan[0].typing_at>1000+readMs('오늘 회사에서 웃긴 일 있었어','joy',mid)*0.8); // 사용자 말을 읽기 전에는 입력하지 않는다
 assert(plan[1].typing_at>plan[0].deliver_at);assert(plan[1].deliver_at-plan[0].deliver_at>=LIMITS.burst[0]);
 assert(plan[2].typing_at>=plan[1].deliver_at+400); // 다른 사람은 앞 말풍선이 도착하고 읽은 뒤에 입력한다
 // 긴 답장은 짧은 답장보다 늦게 도착한다(같은 사람, 같은 조건).
 const at=text=>planReplies([{speaker:'joy',text}],{cast:['joy'],now:0,random:mid,prior:'안녕'})[0].deliver_at;
 assert(at(LONG)>at('응')+2500);assert(at(LONG)<=LIMITS.firstLead+LIMITS.type[1]);
});

test('이미 생성에 쓴 시간은 대기에서 빼고, 아주 오래 걸렸어도 입력 중은 잠깐 보인 뒤 도착',()=>{
 const run=elapsed=>planReplies([{speaker:'joy',text:MEDIUM}],{cast:['joy'],now:100000,random:mid,prior:'안녕',elapsed})[0];
 const instant=run(0),slow=run(1000),stuck=run(60000);
 assert.equal(slow.deliver_at,instant.deliver_at-1000); // 이미 생성에 쓴 1초를 다시 기다리지 않는다
 assert.equal(stuck.typing_at,100000);assert(stuck.deliver_at-stuck.typing_at>=900 && stuck.deliver_at-stuck.typing_at<=instant.deliver_at-instant.typing_at);
});

test('모든 인물의 보통 답장은 연출 7초 이내, 자리를 비운 연출도 20초 이내로 제한한다',()=>{
 const text='나도 밥 먹고 이제 잠깐 쉬는 중ㅋㅋ';
 for(const speaker of Object.keys(paceProfiles)){
  const ready=planReplies([{speaker,text}],{cast:[speaker],now:0,prior:'오늘 점심 뭐 먹었어?',random:mid})[0];
  assert(ready.deliver_at<=7000,`${speaker}의 보통 답장이 늦음: ${ready.deliver_at}`);
  for(const random of [()=>0,()=>0.999]){
   const away=planReplies([{speaker,text}],{cast:[],now:0,prior:'오늘 점심 뭐 먹었어?',random})[0];
   assert(away.deliver_at<=20000,`${speaker}의 자리 비움 대기가 너무 김: ${away.deliver_at}`);
   assert(away.typing_at<away.deliver_at);assert(away.deliver_at-away.typing_at>=700);
  }
 }
});

test('답장이 사용자에게 되물으면 준비된 대화가 더 오래 물러남',()=>{
 const q=planReplies([{speaker:'dan',text:'아이고'},{speaker:'dan',text:'무슨 일 있었어?'}],{cast:['dan'],now:0,random:mid});
 assert.equal(q[0].quiet_ms,QUIET.afterReply);assert.equal(q[1].quiet_ms,QUIET.afterQuestion);
 assert.equal(planReplies([{speaker:'dan',text:'나도 그건 그래'}],{cast:['dan'],now:0,random:mid})[0].quiet_ms,QUIET.afterReply);
});

test('입력 중 구간: 방마다 한 명, 인물과 시각만, 내용·깨진 값·깜빡일 만큼 짧은 구간은 제외',()=>{
 const out=scheduledTyping([
  {threadId:'group',sender:'joy',from:5000,until:8000,text:'비밀'},{threadId:'group',sender:'dan',from:9000,until:12000},
  {threadId:'joy',sender:'joy',from:null,until:9000},{threadId:'dan',sender:'dan',from:1000,until:1100},{threadId:'hoi',sender:'hoi',from:0,until:60000}]);
 assert.deepEqual(out,[{threadId:'group',sender:'joy',from:5000,until:8000},{threadId:'hoi',sender:'hoi',from:60000-LIMITS.type[1],until:60000}]);
});

test('자동 대화 전체: 길이·화자에 따라 간격이 달라지고 입력 구간은 항상 도착 직전의 일부',()=>{
 let s=createStory(0),now=0,prev=null,steps=0;const inner=[];
 while(!s.finished&&steps++<400){
  now=s.nextAt;const typing=storyTyping(s,'하늘');const p=storyPace(s,'하늘');
  assert.equal(typing.until,now);assert(typing.from<now);assert(now-typing.from<=LIMITS.type[1]);
  if(prev){assert(typing.from>=prev.at+300,'앞 대사가 도착한 뒤에만 입력 중');
   if(s.line>0){const gap=now-prev.at;if(s.episode>0)inner.push(gap);
    assert(gap>=LIMITS.burst[0]);assert(gap<=LIMITS.reply[1]+QUIET.askedUser[1]);
    // 다음 차례라는 이유로 대기 전체를 입력 중으로 채우지 않는다.
    if(prev.sender!==p.sender)assert(typing.from-prev.at>=p.read,'읽는 동안은 표시 없음');
    if(asksUser(prev.raw))assert(gap>=QUIET.askedUser[0],'사용자에게 물은 뒤의 여백');}
   else assert(now-prev.at>=prev.pause,'대화 묶음 사이의 여백');}
  const [sender,raw]=episodes[s.episode].beats[s.beat].lines[s.line];const out=advanceStory(s,now,'하늘');
  assert.equal(out.messages.length,1);assert.equal(out.messages[0].sender,typing.sender);
  // 같은 진행 위치는 다시 계산해도 같은 시각(재조회마다 흔들리지 않는다).
  assert.equal(advanceStory(s,now,'하늘').state.nextAt,out.state.nextAt);
  prev={at:now,sender,raw,pause:episodes[s.episode].beats[s.beat].pause};s=out.state;
 }
 assert(s.finished);assert(new Set(inner).size>inner.length*0.8,'일정한 간격이 아님');
 const sorted=[...inner].sort((a,b)=>a-b);assert(sorted[sorted.length>>1]>=1500&&sorted[sorted.length>>1]<=4000,'일반 대화는 짧은 간격으로 한 줄씩 이어짐');
});

test('단톡 입장 첫 인사는 2.5초 이내, 첫 여섯 인사는 17초 이내에 한 줄씩 도착한다',()=>{
 const store=createStore();let now=100000;
 try {
  const sid=store.createSession().id;onboard(store,sid);
  const app=createApp({store,now:()=>now});
  const clock={get now(){return now},set now(v){now=v}};
  const w=watcher(x=>app.snapshot(sid,x),clock);const entered=now;
  let s=w.look();assert.equal(s.messages.length,0);
  for(let i=0;i<6;i++){
   const due=store.session(sid).story.nextAt;
   s=w.until(due-1);assert.equal(s.messages.length,i,'예정 시각 전에는 도착하지 않음');
   s=w.until(due);assert.equal(s.messages.length,i+1,'한 번에 한 줄씩 도착');
   if(i===0)assert(now-entered>=1000&&now-entered<=2500,'첫 인사 연출 대기');
  }
  assert(now-entered<=17000,'인사 여섯 줄을 기다리는 시간이 길어지지 않음');
  assert.equal(store.session(sid).story.nextAt-now,WELCOME.questionPause,'첫 질문 뒤에는 유저가 답할 틈을 둔다');
  assert.equal(s.remaining,100,'고정 인사는 AI 호출 없음');
 }finally{store.db.close();}
});

test('사용자에게 묻고 끝난 묶음은 최소 여백을 지키고 끼어든 뒤에는 입력 중이 예정 시각 직전에만 생김',()=>{
 for(const [index,ep] of episodes.entries())for(const b of ep.beats)if(asksUser(b.lines.at(-1)[1]))assert(Math.max(b.pause,index===0?WELCOME.questionPause:QUIET.beatQuestion)>=(index===0?12000:18000));
 let s=advanceStory(createStory(0),1200,'하늘').state;
 const out=interruptStory(s,1300,'오늘 좀 힘들었어');const typing=storyTyping(out.state,'하늘');
 assert.equal(typing.until,1300+QUIET.afterUser);assert(typing.from>=1300+QUIET.afterUser-LIMITS.type[1]);
});

test('오래 자리를 비운 뒤: 밀린 대사를 즉시 보내지 않고 짧은 입력 중 뒤에 한 줄씩 이어감',()=>{
 let s=advanceStory(createStory(0),1200,'하늘').state;const due=s.nextAt,back=due+3*3600000;
 const resumed=advanceStory(s,back,'하늘');assert.equal(resumed.messages.length,0);
 const typing=storyTyping(resumed.state,'하늘');assert(typing.from>=back+300);assert(typing.until<=back+8000);
 const line=advanceStory(resumed.state,resumed.state.nextAt,'하늘');assert.equal(line.messages.length,1);assert.equal(line.messages[0].at,resumed.state.nextAt);
 // 조회가 조금 늦은 정도(화면을 보고 있는 동안)는 재접속으로 보지 않는다.
 assert.equal(advanceStory(s,due+3000,'하늘').messages.length,1);
});

test('로컬 서버: 입력 중은 예약된 답장의 인물·시각만 내보내고 도착·취소·초기화 때 사라짐',async()=>{
 const store=createStore();let now=Date.now();
 try{
  const sid=store.createSession().id;onboard(store,sid);
  const app=createApp({store,stories:false,now:()=>now,random:mid,responder:async()=>({messages:[{speaker:'joy',text:'비밀 답장 하나',reply_to:null},{speaker:'joy',text:'비밀 답장 둘',reply_to:null}],signals:[]})});
  let s=await app.sendMessage(sid,{threadId:'joy',text:'안녕',requestId:'typing_test_001'});
  const rows=store.all('SELECT * FROM outbox ORDER BY deliver_at');assert.equal(rows.length,2);
  assert.deepEqual(s.typing,[{threadId:'joy',sender:'joy',from:rows[0].typing_at,until:rows[0].deliver_at}]);
  assert.equal(s.now,now);assert(rows[0].typing_at>now,'읽기 전에는 입력 중이 아님');
  assert(!JSON.stringify({typing:s.typing,pendingReplies:s.pendingReplies,messages:s.messages}).includes('비밀 답장'),'미도착 대사는 내보내지 않음');
  assert.deepEqual(Object.keys(s.typing[0]).sort(),['from','sender','threadId','until']);
  // 첫 말풍선 도착 → 그 구간은 사라지고 다음 말풍선의 구간으로 넘어간다.
  now=rows[0].deliver_at;s=app.snapshot(sid);assert.equal(s.messages.at(-1).text,'비밀 답장 하나');
  assert.deepEqual(s.typing,[{threadId:'joy',sender:'joy',from:rows[1].typing_at,until:rows[1].deliver_at}]);assert(rows[1].typing_at>now);
  // 사용자가 다시 말하면 예약이 취소되고 이전 구간도 함께 사라진다.
  s=await app.sendMessage(sid,{threadId:'joy',text:'잠깐만',requestId:'typing_test_002'});
  assert(!s.messages.some(m=>m.text==='비밀 답장 둘'));assert.equal(s.typing.length,1);assert(s.typing[0].from>now);
  // 마지막 도착 뒤에는 남는 표시가 없다. 재조회해도 중복 도착하지 않는다.
  now+=200000;s=app.snapshot(sid);assert.deepEqual(s.typing,[]);
  const count=s.messages.length;assert.equal(app.snapshot(sid).messages.length,count);
  await app.sendMessage(sid,{threadId:'joy',text:'하나 더',requestId:'typing_test_003'});assert.equal(app.snapshot(sid).typing.length,1);
  for(const table of ['outbox'])store.sql(`DELETE FROM ${table} WHERE session_id=?`,sid);assert.deepEqual(app.snapshot(sid).typing,[]);
 }finally{store.db.close();}
});

test('로컬 서버: 생성 실패 시 입력 중이 남지 않고, 이전 버전 예약분은 표시 없이 그대로 도착',async()=>{
 const store=createStore();let now=Date.now(),fail=false;
 try{
  const sid=store.createSession().id;onboard(store,sid);
  const app=createApp({store,stories:false,now:()=>now,random:mid,responder:async()=>{if(fail)throw new Error('생성 실패');return{messages:[{speaker:'dan',text:'응 듣고 있어',reply_to:null}],signals:[]};}});
  await app.sendMessage(sid,{threadId:'dan',text:'안녕',requestId:'typing_fail_001'});assert.equal(app.snapshot(sid).typing.length,1);
  fail=true;await assert.rejects(()=>app.sendMessage(sid,{threadId:'dan',text:'있어?',requestId:'typing_fail_002'}));
  let s=app.snapshot(sid);assert.deepEqual(s.typing,[]);assert.equal(s.pendingReplies.length,0); // 앞선 예약은 취소됐고 새 예약은 없다
  // typing_at이 없는 이전 버전 예약
  store.sql('INSERT INTO outbox(id,session_id,thread_id,sender,text,reply_to,deliver_at) VALUES(?,?,?,?,?,?,?)','out_legacy',sid,'dan','dan','예전 예약',null,now+5000);
  s=app.snapshot(sid);assert.deepEqual(s.typing,[]);assert.equal(s.pendingReplies.length,1);
  now+=5000;s=app.snapshot(sid);assert.equal(s.messages.at(-1).text,'예전 예약');
 }finally{store.db.close();}
});

test('로컬 서버 단톡: 자동 대화의 입력 중은 한 명씩, 사용자가 말하면 답장이 우선하고 준비된 대사는 끼어들지 않음',async()=>{
 const store=createStore();let now=Date.now();
 try{
  const sid=store.createSession().id;onboard(store,sid);
  const app=createApp({store,now:()=>now,random:mid,mode:'live',responder:async ctx=>({messages:[{speaker:ctx.characters[0].id,text:'무슨 일 있었어?',reply_to:null}],signals:[]})});
  const clock={get now(){return now},set now(v){now=v}};const w=watcher(x=>app.snapshot(sid,x),clock);
  // 단톡을 보지 않는 조회(앱 초기화·친구 목록): 준비된 대화의 입력 중도, 도착 예정도 없다.
  let s=app.snapshot(sid);assert.equal(s.messages.length,0);assert.deepEqual(s.typing,[]);assert.deepEqual(s.pendingReplies,[]);assert.equal(s.watching,false);
  // 단톡 입장: 바로 도착하지 않고, 여백 뒤 첫 인물 한 명만 입력 중.
  s=w.look();assert.equal(s.messages.length,0);assert.equal(s.watching,true);
  assert.equal(s.typing.length,1);assert.equal(s.typing[0].threadId,'group');assert.equal(s.typing[0].sender,'joy');assert.equal(s.typing[0].auto,true);
  assert.equal(s.typing[0].until,store.session(sid).story.nextAt);assert(s.typing[0].until>=now+WATCH.lead[0]);assert(s.typing[0].from>=now+300);
  // 한 줄씩 진행: 매번 다음 한 명만, 방금 도착한 시각 이후에만 입력 중.
  for(let i=0;i<4;i++){
   s=w.until(store.session(sid).story.nextAt);assert.equal(s.messages.length,i+1);
   assert.equal(s.typing.length,1);assert(s.typing[0].from>=now+300);assert.equal(s.typing[0].until,store.session(sid).story.nextAt);
   assert.equal(w.look().messages.length,i+1); // 같은 시각 재조회에 중복 없음
  }
  const scripted=s.messages.map(m=>m.text);
  // 사용자가 끼어든다: 준비된 다음 대사의 표시는 사라지고 답장 인물의 구간만 남는다.
  s=await app.sendMessage(sid,{threadId:'group',text:'오늘 좀 힘들었어',requestId:'typing_group_001',watch:w.signal()});
  const queued=store.all("SELECT * FROM outbox WHERE session_id=? ORDER BY deliver_at",sid);assert.equal(queued.length,1);
  assert.deepEqual(s.typing,[{threadId:'group',sender:queued[0].sender,from:queued[0].typing_at,until:queued[0].deliver_at}]);
  assert.equal(queued[0].quiet_ms,QUIET.afterQuestion);
  // 답장이 도착하기 전까지 준비된 대사는 나오지 않는다.
  s=w.until(queued[0].deliver_at-1);assert.deepEqual(s.messages.filter(m=>m.sender!=='user').map(m=>m.text),scripted);
  s=w.until(queued[0].deliver_at);assert.equal(s.messages.at(-1).text,'무슨 일 있었어?');
  // 되물은 뒤에는 충분히 기다린다: 그동안 질문 반복·대신 답하기·준비된 대사 없음, 입력 중도 예정 직전에만.
  assert(store.session(sid).story.nextAt>=now+QUIET.afterQuestion);
  assert(s.typing.every(x=>x.from>=now+QUIET.afterQuestion-LIMITS.type[1]));
  const before=s.messages.length;s=w.until(now+QUIET.afterQuestion-1000);assert.equal(s.messages.length,before);
  assert.equal(s.messages.filter(m=>m.sender==='user').length,1);
  // 여백이 지나면 다음 묶음의 첫 대사 한 줄만 이어진다(끊긴 묶음의 나머지는 건너뜀).
  s=w.until(store.session(sid).story.nextAt);assert.equal(s.messages.length,before+1);
  assert.equal(s.messages.at(-1).text,'안녕ㅋㅋ');
 }finally{store.db.close();}
});

test('로컬 서버: 다른 방을 보는 동안에는 단톡이 멈추고, 오랜 뒤 재입장하면 밀린 대사 없이 여백을 두고 한 줄씩 이어감',async()=>{
 const store=createStore();let now=Date.now();
 try{
  const sid=store.createSession().id;onboard(store,sid);const app=createApp({store,now:()=>now,random:mid});
  const clock={get now(){return now},set now(v){now=v}};const w=watcher(x=>app.snapshot(sid,x),clock);
  w.look();let s=w.until(store.session(sid).story.nextAt);assert.equal(s.messages.length,1);
  // 개인톡 방으로 옮겨 조회만 계속한다: 단톡은 한 줄도 늘지 않고 입력 중도 없다.
  app.leave(sid,w.signal());store.sql('INSERT OR IGNORE INTO threads(session_id,id) VALUES(?,?)',sid,'dan');
  const ids=s.messages.map(m=>m.id);
  for(let i=0;i<60;i++){now+=5000;s=app.snapshot(sid);assert.deepEqual(s.messages.map(m=>m.id),ids);assert.deepEqual(s.typing,[]);assert.deepEqual(s.pendingReplies,[]);}
  // 두 시간 뒤 재입장: 그 순간 새 메시지는 없고, 여백 뒤 한 명이 입력한 다음 한 줄만 이어진다.
  now+=2*3600000;s=w.look();assert.deepEqual(s.messages.map(m=>m.id),ids);
  assert.equal(s.typing.length,1);assert(s.typing[0].from>=now+300);assert(s.typing[0].until>=now+WATCH.lead[0]);assert(s.typing[0].until<=now+WATCH.resumeMax);
  for(let i=0;i<3;i++)assert.deepEqual(w.look().messages.map(m=>m.id),ids); // 같은 시각 반복 조회
  s=w.until(s.typing[0].until);assert.equal(s.messages.length,ids.length+1);assert.equal(s.messages.at(-1).created_at,now);
  assert.deepEqual(s.messages.slice(0,-1).map(m=>m.id),ids);
 }finally{store.db.close();}
});
