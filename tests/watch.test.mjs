// 자동 단톡은 사용자가 단톡 화면을 보고 있을 때만 진행한다: 보는 중 신호, 퇴장, 재입장, 여러 탭, 답장 연결.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {episodes,createStory,advanceStory,restoreStory,validStory,storyTyping,touchWatch,leaveWatch,renewWatch,parseWatch,isWatched,renderStoryText} from '../public/story.js';
import {WATCH,QUIET} from '../public/pacing.js';
import {createStore,createApp} from '../server.mjs';
import {watcher} from './watching.mjs';

const onboard=(store,sid,nickname='하늘')=>store.sql('UPDATE sessions SET profile=? WHERE id=?',JSON.stringify({nickname,age:23,status:'',avatar:null,photos:[],onboarded:true}),sid);
const group=s=>s.messages.filter(m=>m.thread_id==='group');
const scripted=s=>group(s).filter(m=>m.sender!=='user');
function local(options={}) {
 const store=createStore();const clock={now:Date.now()};
 const sid=store.createSession().id;onboard(store,sid);
 const app=createApp({store,now:()=>clock.now,random:()=>0.5,...options});
 const tab=(id='tab_test_0001')=>watcher(x=>app.snapshot(sid,x),clock,id);
 const story=()=>store.session(sid).story;
 return {store,clock,sid,app,tab,story};
}

test('보는 중 신호: 입장한 신호는 대사를 보내지 않고, 계속 보고 있던 탭의 신호만 진행을 허락함',()=>{
 const base=createStory(1000);
 const enter=touchWatch(base,5000,'하늘','tab_aaaaaaaa',1);
 assert.equal(enter.advance,false);assert.equal(enter.stale,false);assert(enter.state.nextAt>=5000+WATCH.lead[0]);assert(enter.state.nextAt<=5000+WATCH.lead[1]);
 assert.equal(enter.state.pacedAt,5000);assert.equal(isWatched(enter.state,5000),true);
 // 입력 중은 입장 여백이 지난 뒤, 도착 직전에만
 const typing=storyTyping(enter.state,'하늘');assert(typing.from>=5000+300);assert.equal(typing.until,enter.state.nextAt);
 const again=touchWatch(enter.state,8000,'하늘','tab_aaaaaaaa',2);
 assert.equal(again.advance,true);assert.equal(again.state.nextAt,enter.state.nextAt); // 보고 있는 동안에는 일정이 그대로
 // 신호가 끊기면(만료) 다시 입장으로 본다
 const late=touchWatch(again.state,8000+WATCH.ttl+1,'하늘','tab_aaaaaaaa',3);assert.equal(late.advance,false);
 assert.equal(isWatched(again.state,8000+WATCH.ttl+1),false);
 // 같은 탭의 이전 순번·같은 순번은 버린다
 assert.equal(touchWatch(again.state,8500,'하늘','tab_aaaaaaaa',2).stale,true);
 assert.equal(touchWatch(again.state,8500,'하늘','tab_aaaaaaaa',1).stale,true);
 // 잘못된 신호 값은 신호로 치지 않는다
 for(const bad of [null,{},{viewer:'short',n:1},{viewer:'tab_aaaaaaaa',n:0},{viewer:'tab_aaaaaaaa',n:'x'},{viewer:'a b c d e f g',n:1}])assert.equal(parseWatch(bad),null);
 assert.deepEqual(parseWatch({viewer:'tab_aaaaaaaa',n:'7',watch:'group'}),{viewer:'tab_aaaaaaaa',n:7});
});

test('자리를 비운 시간은 진행 시간이 아님: 떠날 때 남은 대기만(상한 안에서) 이어받고 최소 입장 여백을 둠',()=>{
 let state={...createStory(0),nextAt:8000};
 state=touchWatch(state,0,'하늘','tab_aaaaaaaa',1).state; // 상한 이내의 남은 대기는 보존
 assert.equal(state.nextAt,8000);
 state=touchWatch(state,2000,'하늘','tab_aaaaaaaa',2).state;
 const left=leaveWatch(state,3000,'tab_aaaaaaaa',3);assert.equal(left.seenAt,3000);assert.equal(isWatched(left,3000),false);
 // 하루 뒤: 남아 있던 5초부터 다시 센다
 const day=86400000,back=touchWatch(left,day,'하늘','tab_aaaaaaaa',4);
 assert.equal(back.advance,false);assert.equal(back.state.nextAt,day+5000);
 // 남은 대기가 아주 길었더라도 상한까지만
 const long=touchWatch({...left,nextAt:3000+500000},day,'하늘','tab_aaaaaaaa',4);assert.equal(long.state.nextAt,day+WATCH.resumeMax);
 // 이미 지나 있던 일정은 입장 여백 뒤로
 const due=touchWatch({...left,nextAt:2000},day,'하늘','tab_aaaaaaaa',4);
 assert(due.state.nextAt>=day+WATCH.lead[0]);assert(due.state.nextAt<=day+WATCH.lead[1]);
 // 퇴장 신호 없이 사라진 탭: 마지막 신호 시각에서 멈춘 것으로 계산
 const vanished=touchWatch(state,day,'하늘','tab_bbbbbbbb',1);assert.equal(vanished.state.nextAt,day+6000);
 // 이전 저장분(보는 중 기록이 없는 진행도)도 유효하고 그대로 이어진다
 const legacy={...createStory(0),line:2,nextAt:day-999999};assert.equal(validStory(legacy),true);
 const resumed=touchWatch(legacy,day,'하늘','tab_aaaaaaaa',1);assert.equal(resumed.state.line,2);assert(resumed.state.nextAt>=day+WATCH.lead[0]);
});

test('여러 탭: 다른 탭의 퇴장·낡은 신호가 보고 있는 탭의 진행을 덮어쓰지 않음',()=>{
 let state=touchWatch(createStory(0),0,'하늘','tab_aaaaaaaa',1).state;
 state=touchWatch(state,3000,'tab','tab_bbbbbbbb',1).state; // 두 번째 탭 입장
 const next=state.nextAt;
 state=leaveWatch(state,4000,'tab_bbbbbbbb',2); // 두 번째 탭이 친구 목록으로
 assert.equal(isWatched(state,4000),true);assert.equal(state.nextAt,next);
 assert.equal(touchWatch(state,5000,'하늘','tab_aaaaaaaa',2).advance,true);
 // 떠난 탭의 늦게 도착한 신호(이전 순번)는 무시, 떠나지 않은 탭이 없는 척 퇴장을 보내도 영향 없음
 assert.equal(touchWatch(state,5000,'하늘','tab_bbbbbbbb',1).stale,true);
 assert.equal(touchWatch(state,5000,'하늘','tab_bbbbbbbb',2).stale,true);
 assert.equal(leaveWatch(state,5000,'tab_bbbbbbbb',2),null);
 const other=leaveWatch(state,5000,'tab_cccccccc',1);assert.equal(isWatched(other,5000),true);
 // 떠난 탭이 다시 들어오면(더 큰 순번) 입장으로 처리
 const back=touchWatch(state,6000,'하늘','tab_bbbbbbbb',3);assert.equal(back.stale,false);assert.equal(back.advance,false);
 // 기록은 무한히 늘지 않는다
 let many=createStory(0);for(let i=0;i<40;i++)many=touchWatch(many,i,'하늘',`tab_${String(i).padStart(8,'0')}`,1).state;
 assert(Object.keys(many.watch).length<=WATCH.viewers);
 // 같은 신호로 본 시간을 이어 주되 순번이 다르면 건드리지 않음
 assert.equal(renewWatch(state,9000,'tab_aaaaaaaa',1).watch.tab_aaaaaaaa.at,9000);assert.equal(renewWatch(state,9000,'tab_aaaaaaaa',5),state);assert.equal(renewWatch(state,9000,'tab_bbbbbbbb',2),state);
});

test('로컬 서버: 앱을 켜고 친구 목록·프로필·개인톡에 머무는 동안 단톡 자동 대사는 늘지 않음',async t=>{
 const clock={now:Date.now()};const app=createApp({databasePath:':memory:',mode:'demo',now:()=>clock.now});const server=http.createServer(app.handler);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.close();app.store.db.close();});
 const base=`http://127.0.0.1:${server.address().port}`;
 const first=await fetch(base+'/api/state');const cookie=first.headers.get('set-cookie').split(';')[0];
 const call=async(path,body)=>{const r=await fetch(base+path,{method:body?'POST':'GET',headers:{cookie,...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)});return r.json();};
 const story=()=>JSON.parse(app.store.get('SELECT story FROM sessions').story || 'null');
 await call('/api/profile',{nickname:'하늘',age:23});
 // 앱 초기화·상태 조회·읽음 처리·프로필 저장·별명·개인톡 열기·퇴장 신호만으로는 시작하지 않는다
 for(let i=0;i<30;i++){
  clock.now+=6000;
  let s=await call('/api/state');assert.equal(s.messages.length,0);assert.deepEqual(s.typing,[]);assert.deepEqual(s.pendingReplies,[]);assert.equal(s.watching,false);
  s=await call('/api/read',{threadId:'group'});assert.equal(s.messages.length,0);
 }
 for(const [path,body] of [['/api/profile',{nickname:'하늘',age:24,status:'구경 중'}],['/api/alias',{characterId:'joy',alias:'짐니'}],['/api/thread',{characterId:'dan'}],['/api/leave',{viewer:'tab_test_0001',n:1}],['/api/state?watch=dm&viewer=tab_test_0001&n=5'],['/api/state?watch=group&viewer=bad&n=5'],['/api/state?watch=group&viewer=tab_test_0001']]) {
  clock.now+=6000;const s=await call(path,body);assert.equal(s.messages.length,0);assert.deepEqual(s.typing,[]);assert.equal(s.watching,false);
 }
 assert.equal(story(),null);
 // 개인톡 대화(생성 답장)는 기존대로 도착하고, 그동안에도 단톡은 시작하지 않는다
 await call('/api/message',{threadId:'dan',text:'안녕',requestId:'watch_dm_0001'});
 clock.now+=120000;let s=await call('/api/state');assert(s.messages.some(m=>m.thread_id==='dan'&&m.sender==='dan'));assert.equal(group(s).length,0);
 // 단톡 입장: 여백 → 입력 중 → 한 줄
 const w=watcher(q=>call('/api/state?'+new URLSearchParams(q)),clock,'tab_test_0002');
 s=await w.look();assert.equal(group(s).length,0);assert.equal(s.watching,true);assert.equal(s.typing.filter(x=>x.threadId==='group').length,1);
 s=await w.untilAsync(story().nextAt);assert.equal(group(s).length,1);assert.equal(group(s)[0].text,'어서와ㅋㅋ');
 // 떠난다고 알린 뒤에는 이전에 출발한 신호가 늦게 도착해도 진행하지 않는다
 const late=w.signal(),due=story().nextAt;
 s=await call('/api/leave',{viewer:w.id,n:w.signal().n});assert.equal(s.watching,false);assert.deepEqual(s.typing,[]);
 clock.now=due+1;s=await call('/api/state?'+new URLSearchParams(late));assert.equal(group(s).length,1);assert.equal(s.watching,false);
});

test('로컬 서버: 입장하면 여백과 입력 중 뒤에 한 메시지씩, 입력 중은 항상 한 명',()=>{
 const {store,clock,sid,tab,story}=local();
 try{
  const w=tab();let s=w.look(),seen=0;const entered=clock.now;
  assert.equal(scripted(s).length,0);assert(story().nextAt-entered>=WATCH.lead[0]);
  // 실제 화면처럼 0.5초마다 조회해도 한 번에 한 줄만 늘고, 입력 중 인물은 방마다 한 명이며 다음 대사의 화자다
  for(let i=0;i<1200&&seen<14;i++){
   clock.now+=500;const before=story();s=w.look();const count=scripted(s).length;
   assert(count-seen<=1,'한 조회에 한 줄만');
   if(count>seen){assert.equal(clock.now>=before.nextAt,true);assert.equal(scripted(s).at(-1).sender,episodes[before.episode].beats[before.beat].lines[before.line][0]);}
   seen=count;
   const typing=s.typing.filter(x=>x.threadId==='group');assert(typing.length<=1);
   if(typing.length){const st=story();assert.equal(typing[0].sender,episodes[st.episode].beats[st.beat].lines[st.line][0]);assert(typing[0].from>=scripted(s).at(-1)?.created_at+300||seen===0);assert.equal(typing[0].until,st.nextAt);}
  }
  assert.equal(seen,14);
  // 첫 줄은 입장 여백 뒤에, 이후 줄은 서로 다른 시각에 도착
  const times=scripted(s).map(m=>m.created_at);assert(times[0]-entered>=WATCH.lead[0]);
  for(let i=1;i<times.length;i++)assert(times[i]-times[i-1]>=1000);
  assert.equal(new Set(scripted(s).map(m=>`${m.sender}:${m.text}`)).size,14);
 }finally{store.db.close();}
});

test('로컬 서버: 다른 화면·탭 숨김(퇴장 신호)과 종료·끊김(신호 없음) 모두 멈추고, 재입장 때 환영 반복·몰아치기 없이 이어감',()=>{
 const {store,clock,sid,app,tab,story}=local();
 try{
  const w=tab();w.look();let s;for(let i=0;i<3;i++)s=w.until(story().nextAt);
  const ids=s.messages.map(m=>m.id);assert.equal(ids.length,3);
  // 1) 프로필·개인톡·친구 목록·탭 숨김: 퇴장 신호. 진행 중이던 입력 중은 응답에서 바로 사라진다.
  assert.equal(s.typing.length,1);
  app.leave(sid,w.signal());const paused=story();
  s=app.snapshot(sid);assert.deepEqual(s.typing,[]);assert.deepEqual(s.pendingReplies,[]);
  for(let i=0;i<50;i++){clock.now+=6000;s=app.snapshot(sid);assert.deepEqual(s.messages.map(m=>m.id),ids);}
  assert.equal(story().line,paused.line);assert.equal(story().nextAt,paused.nextAt); // 순번·일정 모두 그대로
  // 2) 사흘 뒤 재입장: 기존 대화 보존, 그 순간 추가 없음, 여백 뒤 한 줄
  clock.now+=3*86400000;s=w.look();assert.deepEqual(s.messages.map(m=>m.id),ids);
  const gap=story().nextAt-clock.now;assert(gap>=WATCH.lead[0]&&gap<=WATCH.resumeMax);assert(s.typing[0].from>=clock.now+300);
  s=w.until(story().nextAt-1);assert.equal(s.messages.length,3);
  s=w.until(story().nextAt);assert.equal(s.messages.length,4);assert.equal(s.messages.at(-1).created_at,clock.now);
  // 3) 새로고침·브라우저 종료·연결 끊김: 퇴장 신호 없이 신호만 끊긴다. 만료 뒤에는 멈춘다.
  const stopped=story();clock.now+=WATCH.ttl+1;
  for(let i=0;i<50;i++){clock.now+=6000;s=app.snapshot(sid);assert.equal(s.messages.length,4);assert.deepEqual(s.typing,[]);}
  assert.equal(story().line,stopped.line);
  // 새 탭(새로고침 뒤)으로 들어와도 첫 신호에서는 도착하지 않는다
  const fresh=tab('tab_test_0002');clock.now+=3600000;s=fresh.look();assert.equal(s.messages.length,4);
  s=fresh.until(story().nextAt);assert.equal(s.messages.length,5);
  // 4) 빠르게 들락날락: 대사가 중복되거나 한꺼번에 오지 않고, 떠나 있는 응답에 입력 중이 남지 않는다
  for(let i=0;i<20;i++){
   clock.now+=700;s=fresh.look();assert(s.messages.length<=6);
   app.leave(sid,fresh.signal());clock.now+=700;s=app.snapshot(sid);assert.deepEqual(s.typing,[]);
  }
  for(let i=0;i<30;i++){s=fresh.until(story().nextAt);}
  const texts=scripted(s).map(m=>`${m.sender}:${m.text}`);assert.equal(new Set(texts).size,texts.length);
  assert.equal(texts.filter(x=>x==='joy:어서와ㅋㅋ').length,1);
  // 도착 순서는 대본 순서 그대로(건너뛰거나 되돌아가지 않음)
  const order=episodes.flatMap(e=>e.beats.flatMap(b=>b.lines.map(([sender,text,link])=>[`${sender}:${renderStoryText(text,'하늘')}`,link?.alt?`${sender}:${renderStoryText(link.alt,'하늘')}`:null])));
  texts.forEach((x,i)=>assert(order[i].includes(x),`${i}번째 대사`));
 }finally{store.db.close();}
});

test('로컬 서버: 사용자 발언에는 답장이 우선하고, 보고 있어도 준비된 대사가 끼어들거나 추월하지 않음',async()=>{
 let release;const gate=new Promise(r=>{release=r;});
 const {store,clock,sid,app,tab,story}=local({mode:'live',responder:async ctx=>{await gate;return{messages:[{speaker:ctx.characters[0].id,text:'무슨 일 있었어?',reply_to:null},{speaker:ctx.characters[0].id,text:'천천히 말해도 돼',reply_to:null}],signals:[]};}});
 try{
  const w=tab();w.look();let s;for(let i=0;i<3;i++)s=w.until(story().nextAt);
  const before=scripted(s).length;
  // 생성 중: 준비된 대사의 예정 시각이 지나도, 계속 보고 있어도 나오지 않는다
  const sending=app.sendMessage(sid,{threadId:'group',text:'오늘 좀 힘들었어',requestId:'watch_turn_0001',watch:w.signal()});
  await new Promise(r=>setImmediate(r));
  for(let i=0;i<10;i++){clock.now+=4000;s=w.look();assert.equal(scripted(s).length,before);assert.deepEqual(s.typing,[]);}
  release();s=await sending;
  const queue=store.all('SELECT * FROM outbox WHERE session_id=? ORDER BY deliver_at',sid);assert.equal(queue.length,2);
  // 답장이 한 개씩 도착하는 동안에도 사이에 끼어들지 않는다
  s=w.until(queue[0].deliver_at);assert.equal(group(s).at(-1).text,'무슨 일 있었어?');assert.equal(scripted(s).length,before+1);
  s=w.until(queue[1].deliver_at-1);assert.equal(scripted(s).length,before+1);
  s=w.until(queue[1].deliver_at);
  const log=group(s).map(m=>m.text),at=log.indexOf('오늘 좀 힘들었어');
  assert.deepEqual(log.slice(at),['오늘 좀 힘들었어','무슨 일 있었어?','천천히 말해도 돼']);
  // 답장 뒤 여백이 지나야 다음 준비된 대사 한 줄
  assert(story().nextAt>=clock.now+QUIET.afterReply);
  s=w.until(story().nextAt-1);assert.equal(group(s).length,log.length);
  s=w.until(story().nextAt);assert.equal(group(s).length,log.length+1);
 }finally{store.db.close();}
});

test('로컬 서버: 두 탭이 함께 보거나 한 탭만 볼 때도 같은 대사는 한 번, 다른 탭의 조회·퇴장이 진행을 바꾸지 않음',()=>{
 const {store,clock,sid,app,tab,story}=local();
 try{
  const a=tab('tab_test_000a'),b=tab('tab_test_000b');a.look();
  // 탭 B는 친구 목록(신호 없는 조회)만 본다: 탭 A의 진행에는 영향이 없고 B의 조회로 대사가 생기지도 않는다
  let s;
  for(let i=0;i<4;i++){
   const due=story().nextAt;
   while(clock.now+2000<due){clock.now+=2000;a.look();const n=store.all("SELECT 1 FROM messages WHERE session_id=?",sid).length;s=app.snapshot(sid);assert.equal(s.messages.length,n);assert.equal(s.watching,false);assert.deepEqual(s.typing,[]);}
   clock.now=due;s=app.snapshot(sid);assert.equal(s.messages.length,i); // 예정 시각이 돼도 B의 조회는 도착시키지 않는다
   s=a.look();assert.equal(s.messages.length,i+1);
  }
  // B가 단톡에 들어왔다가 나간다: A는 계속 보고 있으므로 멈추지 않는다
  b.look();app.leave(sid,b.signal());
  s=a.until(story().nextAt);assert.equal(s.messages.length,5);
  // 둘 다 보고 있을 때 같은 시각에 겹쳐 조회해도 한 줄만
  b.look();const due=story().nextAt;
  while(clock.now+3000<due){clock.now+=3000;a.look();b.look();}
  clock.now=due;const both=[a.look(),b.look(),a.look(),b.look()];
  for(const x of both)assert.equal(x.messages.length,6);
  // A가 떠나도 B가 보고 있으면 이어지고, 마지막 탭까지 떠나면 멈춘다
  app.leave(sid,a.signal());s=b.until(story().nextAt);assert.equal(s.messages.length,7);
  app.leave(sid,b.signal());clock.now+=600000;assert.equal(app.snapshot(sid).messages.length,7);
  const texts=app.snapshot(sid).messages.map(m=>`${m.sender}:${m.text}`);assert.equal(new Set(texts).size,7);
 }finally{store.db.close();}
});

test('답장 연결: 준비된 대사는 실제로 저장된 대상 메시지에만 답장으로 이어지고, 찾지 못하면 독립 문장으로 보냄',()=>{
 // 대본의 순번(re)은 같은 묶음의 앞선 대사만 가리키고, 대체 문장은 이름 호명 없이도 독립적으로 읽힌다
 const names={momo:'서연',joy:'지민',dongdong:'다인',musique:'수민',cell:'채은',jadu:'유리',dan:'다은',hoi:'지우',loop:'유나',seori:'서아'};
 let linked=0;
 for(const ep of episodes)for(const b of ep.beats)b.lines.forEach(([sender,text,link],i)=>{
  if(!link)return;linked++;
  assert(Number.isInteger(link.re)&&link.re>=0&&link.re<i);assert.notEqual(b.lines[link.re][0],sender);assert.equal(typeof link.alt,'string');assert(link.alt.length>0);assert(!link.alt.includes(names[b.lines[link.re][0]]));
 });
 assert(linked>=2);
 const at=(id,text)=>{for(const [e,ep] of episodes.entries())for(const [bi,b] of ep.beats.entries())for(const [li,l] of b.lines.entries())if(ep.id===id&&l[1]===text)return{e,bi,li,b};};
 const spot=at('familiar-love','나도 멀리 둬봐야겠다.');
 const state={...createStory(0),episode:spot.e,beat:spot.bi,line:spot.li,nextAt:0};
 const log=spot.b.lines.slice(0,spot.li).map(([sender,text],i)=>({id:`msg_real_${i}`,sender,text}));
 // 대상(지민의 질문)이 저장돼 있으면 그 메시지의 실제 ID로 연결하고 문장은 그대로
 let out=advanceStory(state,10,'하늘',{recent:log}).messages[0];
 assert.equal(out.reply_to,'msg_real_2');assert.equal(log[2].sender,'joy');assert.equal(out.text,'나도 멀리 둬봐야겠다.');
 // 대상이 없거나(이력 없음·다른 문장), 그 뒤에 사용자가 말했으면 연결하지 않고 독립 문장으로 보낸다
 for(const recent of [null,[],log.filter(m=>m.id!=='msg_real_2'),[...log,{id:'u1',sender:'user',text:'잠깐만'}],log.map(m=>({...m,id:undefined}))]) {
  out=advanceStory(state,10,'하늘',{recent}).messages[0];assert.equal(out.reply_to,null);assert.equal(out.text,'충전할 때 폰을 좀 멀리 둬봐야겠다.');
 }
 // 대본 순번과 같은 숫자의 메시지가 있어도 ID로 쓰지 않는다
 out=advanceStory(state,10,'하늘',{recent:[{id:'2',sender:'momo',text:'딴소리'}]}).messages[0];assert.equal(out.reply_to,null);
 // 독립 문장도 이어하기 복원에서 같은 대사로 인정한다
 const history=[...spot.b.lines.slice(0,spot.li).map(([sender,text])=>({sender,text,created_at:1})),{sender:'seori',text:'충전할 때 폰을 좀 멀리 둬봐야겠다.',created_at:2}];
 const restored=restoreStory(100,history);assert.equal(restored.episode,spot.e);assert.equal(restored.beat,spot.bi+1);
});

test('로컬 서버: 답장으로 이어진 준비된 대사는 같은 방에 먼저 도착한 실제 메시지를 가리킴',()=>{
 const {store,clock,sid,tab,story}=local();
 try{
  const w=tab();w.look();let s;
  for(let i=0;i<400;i++){s=w.until(story().nextAt);if(group(s).some(m=>m.text==='나도 멀리 둬봐야겠다.'))break;}
  const replies=group(s).filter(m=>m.reply_to);assert.equal(replies.length,6);
  for(const m of replies){
   const target=s.messages.find(x=>x.id===m.reply_to);
   assert(target,'대상 메시지가 실제로 있음');assert.equal(target.thread_id,'group');assert(target.seq<m.seq,'먼저 도착한 메시지');assert.notEqual(target.sender,m.sender);
  }
  assert.deepEqual(replies.slice(-1).map(m=>[m.sender,s.messages.find(x=>x.id===m.reply_to).sender]),[['seori','joy']]);
  assert.equal(s.messages.find(x=>x.id===replies.at(-1).reply_to).text,'나도 그래서 충전할 땐 침대에서 멀리 둬');
  // 본문에 이름을 넣지 않아도 답장 대상으로 구분한다
  const texts=group(s).map(m=>m.text);
  assert(texts.includes('하늘, 지금 뭐 하다가 왔어?'));
  assert(!texts.some(x=>/나는 지민|나 다인|다인 인사만|하늘[은는이가]/.test(x)));
  assert(!texts.some(x=>/^얘 인사만|^너는 웃는소리/.test(x)));
 }finally{store.db.close();}
});

test('로컬 서버: 보는 중 기록이 없는 이전 저장분은 초기화되지 않고 그 위치에서 이어짐',()=>{
 const {store,clock,sid,app,tab,story}=local();
 try{
  const w=tab();w.look();let s;for(let i=0;i<5;i++)s=w.until(story().nextAt);
  const ids=s.messages.map(m=>m.id);
  // 이번 변경 이전의 진행도 모양으로 되돌린다(watch·seenAt 없음)
  const old=story();delete old.watch;delete old.seenAt;store.sql('UPDATE sessions SET story=? WHERE id=?',JSON.stringify(old),sid);
  clock.now+=86400000;s=app.snapshot(sid);assert.deepEqual(s.messages.map(m=>m.id),ids);assert.equal(story().line,old.line);
  const next=tab('tab_test_0009');s=next.look();assert.deepEqual(s.messages.map(m=>m.id),ids);
  assert.equal(story().episode,old.episode);assert.equal(story().beat,old.beat);assert.equal(story().line,old.line);assert.deepEqual(story().memories,old.memories);
  s=next.until(story().nextAt);assert.equal(s.messages.length,6);assert.deepEqual(s.messages.slice(0,5).map(m=>m.id),ids);
  assert.equal(s.messages.at(-1).text,'하늘, 지금 뭐 하다가 왔어?');
 }finally{store.db.close();}
});

test('느린 연결에서도 인사 전 자동 첫 대사가 진행되고 명시적 퇴장은 즉시 멈춤',()=>{
 const {store,clock,sid,app,tab,story}=local();
 try{
  const w=tab();const first=w.look();assert.equal(first.messages.length,0);
  const due=story().nextAt;
  clock.now+=11000; // 10초 이상 걸린 요청 뒤에 4초를 추가로 기다리지 않고 다시 조회
  const next=w.look();assert(clock.now>=due);assert.equal(next.messages.length,1);
  assert.equal(next.messages[0].sender,'joy');
  app.leave(sid,w.signal());clock.now+=15000;
  assert.equal(app.snapshot(sid).messages.length,1);
  assert.equal(app.snapshot(sid).watching,false);
 }finally{store.db.close();}
});

test('인용한 말에도 다시 답장할 수 있고, 대상이 독립 문장으로 도착했어도 실제 ID를 찾아 연결한다',()=>{
 const spot=(()=>{for(const [e,ep] of episodes.entries())for(const [b,beat] of ep.beats.entries())for(const [l,line] of beat.lines.entries())if(line[2]&&beat.lines[line[2].re][2])return{e,b,l,beat,line};})();
 assert(spot);const targetIndex=spot.line[2].re,rootIndex=spot.beat.lines[targetIndex][2].re;
 for(const missing of [false,true]){
  let state={...createStory(0),episode:spot.e,beat:spot.b,line:0,nextAt:0};const log=[];
  for(let i=0;i<=spot.l;i++){
   const out=advanceStory(state,state.nextAt,'하늘🙂',{recent:log});
   log.push({...out.messages[0],id:missing&&i===rootIndex?null:`real_reply_${i}`});state=out.state;
  }
  assert.equal(log[targetIndex].reply_to,missing?null:`real_reply_${rootIndex}`);
  assert.equal(log[targetIndex].text,missing?spot.beat.lines[targetIndex][2].alt:spot.beat.lines[targetIndex][1]);
  assert.equal(log[spot.l].reply_to,`real_reply_${targetIndex}`);
 }
});
