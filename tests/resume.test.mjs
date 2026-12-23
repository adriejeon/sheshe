// 첫 방문과 이어하기 구분: 중복 환영·중복 대사·이력 유실을 막는 회귀 테스트.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {episodes,createStory,advanceStory,restoreStory,ensureStory,validStory} from '../public/story.js';
import {createStore,createApp} from '../server.mjs';
import {watcher} from './watching.mjs';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const WELCOME='어 하늘 들어왔다';
const onboard=(store,sid,nickname='하늘')=>store.sql('UPDATE sessions SET profile=? WHERE id=?',JSON.stringify({nickname,age:23,onboarded:true}),sid);
const count=(messages,text)=>messages.filter(m=>m.text===text).length;
function play(lines,nickname='하늘') {
 let state=createStory(0),now=0;const log=[];
 for(let i=0;i<lines;i++){now=state.nextAt;const out=advanceStory(state,now,nickname);log.push({sender:out.messages[0].sender,text:out.messages[0].text,created_at:now});state=out.state;}
 return {state,log,now};
}

test('이력이 없을 때만 새 환영을 만들고, 정상 진행도는 건드리지 않음',()=>{
 const fresh=ensureStory(null,1000,()=>[]);assert.deepEqual([fresh.episode,fresh.beat,fresh.line,fresh.greeted],[0,0,0,false]);
 const saved=play(4).state;let asked=0;
 assert.equal(ensureStory(saved,9999,()=>{asked++;return [{sender:'joy',text:'x'}];}),saved);assert.equal(asked,0);
 assert.equal(validStory({...saved,episode:99}),false);assert.equal(validStory({...saved,line:999}),false);assert.equal(validStory({...saved,memories:null}),false);
});

test('진행도 없는 구버전 이력: 환영을 반복하지 않고 기억·선택·위치를 지어내지 않음',()=>{
 const legacy=[{sender:'momo',text:'오늘의 노동요!!',created_at:5000},{sender:'joy',text:'노래는 출근했네',created_at:6000},{sender:'user',text:'안녕',created_at:7000}];
 const story=restoreStory(900000,legacy);
 assert.equal(story.episode,1);assert.equal(story.beat,0);assert.equal(story.line,0);
 assert.deepEqual(story.memories,[]);assert.deepEqual(story.choices,{});assert.equal(story.choice,null);
 assert.equal(story.greeted,true);assert.equal(story.startedAt,5000);assert(story.nextAt>900000);
 const next=advanceStory(story,story.nextAt,'하늘');
 assert.equal(next.messages[0].text,episodes[1].beats[0].lines[0][1]);assert(!next.messages[0].text.includes('들어왔다'));
});

test('도착한 대사만으로 위치를 되찾고, 끝까지 도착한 묶음의 기억만 복구함',()=>{
 const total=n=>episodes[0].beats.slice(0,n).reduce((sum,b)=>sum+b.lines.length,0);
 // 환영 첫 묶음(6줄) 전체 + 둘째 묶음 3줄까지 도착한 상태에서 진행도를 잃음
 const {state,log,now}=play(total(1)+3);
 const story=restoreStory(now+60000,log);
 assert.equal(story.episode,0);assert.equal(story.beat,2);assert.equal(story.line,0); // 끊긴 묶음의 나머지는 건너뜀
 assert.deepEqual(story.memories,[episodes[0].beats[0].memory]);assert.deepEqual(state.memories,story.memories);
 // 남은 대사를 끝까지 재생해도 이미 도착한 대사는 다시 나오지 않음
 const seen=new Set(log.map(m=>`${m.sender}:${m.text}`));let s=story,steps=0;
 while(!s.finished&&steps++<400){const out=advanceStory(s,s.nextAt,'하늘');for(const m of out.messages)assert(!seen.has(`${m.sender}:${m.text}`),m.text);s=out.state;}
 assert(s.finished);
 // 대화명을 바꾼 뒤에도 같은 위치를 찾음
 const renamed=restoreStory(now+60000,log.map(m=>({...m,text:m.text.replaceAll('하늘','수아')})));
 assert.deepEqual([renamed.episode,renamed.beat],[0,2]);
 // 새 가치관 질문은 준비된 선택지로 복구하지 않음
 const asked=play(total(3));assert.equal(restoreStory(asked.now+1,asked.log).choice,null);
 assert.equal(restoreStory(asked.now+1,[...asked.log,{sender:'user',text:'음',created_at:asked.now}]).choice,null);
 // 흔한 한 줄이 우연히 같다고 해서 진행 위치로 보지 않음
 assert.equal(restoreStory(1000,[{sender:'jadu',text:'아'},{sender:'seori',text:'고마워.'}]).episode,1);
 // 전부 도착했으면 끝난 상태
 const all=play(episodes.reduce((n,e)=>n+e.beats.reduce((k,b)=>k+b.lines.length,0),0));
 assert.equal(restoreStory(all.now+1,all.log).finished,true);
});

test('로컬 서버: 새로고침·재입장·재실행에도 환영은 한 번, 진행도를 잃어도 반복하지 않음',()=>{
 const dir=mkdtempSync(join(tmpdir(),'sheshe-resume-'));const path=join(dir,'db.sqlite');let store=createStore(path);let now=Date.now();
 try{
   const sid=store.createSession().id;let app=createApp({store,now:()=>now});
   assert.equal(app.snapshot(sid).messages.length,0);assert.equal(store.session(sid).story,null); // 입장 전에는 시작하지 않음
   onboard(store,sid);const clock={get now(){return now},set now(v){now=v}};const w=watcher(x=>app.snapshot(sid,x),clock);
   // 앱만 켜 두고 단톡에 들어가지 않으면 시작하지 않음
   for(let i=0;i<5;i++){now+=6000;assert.equal(app.snapshot(sid).messages.length,0);}
   assert.equal(store.session(sid).story,null);
   w.look();let s=w.until(store.session(sid).story.nextAt);assert.equal(count(s.messages,WELCOME),1);
   for(let i=0;i<5;i++)s=w.look(); // 같은 시각의 반복 조회
   assert.equal(s.messages.length,1);
   for(let i=0;i<3;i++)s=w.until(store.session(sid).story.nextAt);
   const before=s.messages.map(m=>m.id);assert.equal(before.length,4);
   store.db.close();store=createStore(path);app=createApp({store,now:()=>now}); // 서버·탭 재실행
   s=app.snapshot(sid);assert.deepEqual(s.messages.map(m=>m.id),before);
   // 진행도만 사라진 저장분(구버전·부분 유실): 이력은 그대로, 환영은 다시 나오지 않음
   store.sql('UPDATE sessions SET story=NULL WHERE id=?',sid);
   now+=3600000;s=app.snapshot(sid);assert.deepEqual(s.messages.map(m=>m.id),before);
   s=w.look();assert.deepEqual(s.messages.map(m=>m.id),before); // 재입장한 순간에도 그대로
   for(let i=0;i<40;i++)s=w.until(store.session(sid).story.nextAt);
   assert.equal(count(s.messages,WELCOME),1);assert.equal(count(s.messages,'안녕ㅋㅋ 나는 지민!'),1);
   assert.equal(new Set(s.messages.map(m=>`${m.sender}:${m.text}`)).size,s.messages.length);
   assert.deepEqual(s.messages.slice(0,4).map(m=>m.id),before);
 }finally{store.db.close();rmSync(dir,{recursive:true,force:true});}
});

test('로컬 서버: 자동 대화 이전 버전의 대화가 남은 세션에는 환영 도입부를 보내지 않음',()=>{
 const store=createStore();let now=Date.now();
 try{
   const sid=store.createSession().id;onboard(store,sid);
   store.message(sid,'group','momo','오늘의 노동요!!');store.message(sid,'group','user','다들 안녕');store.message(sid,'group','joy','어 새로 온 사람 있다');
   const app=createApp({store,now:()=>now});
   const clock={get now(){return now},set now(v){now=v}};const w=watcher(x=>app.snapshot(sid,x),clock);
   let s=app.snapshot(sid);assert.equal(s.messages.length,3);
   s=w.look();assert.equal(s.messages.length,3);
   for(let i=0;i<12;i++)s=w.until(store.session(sid).story.nextAt);
   assert.equal(s.messages.length,15);assert.equal(s.messages.slice(0,3).map(m=>m.text).join('|'),'오늘의 노동요!!|다들 안녕|어 새로 온 사람 있다');
   assert(!s.messages.some(m=>/들어왔다|나는 지민!|반가워, 하늘/.test(m.text)));
   assert.deepEqual(store.session(sid).story.memories.filter(m=>m.includes('입장')),[]);
 }finally{store.db.close();}
});

test('로컬 서버: 명시적으로 처음부터 시작하면 이력을 비우고 환영을 새로 한 번 진행하며 쿠키로 같은 세션을 이어감',async t=>{
 let now=Date.now();const app=createApp({databasePath:':memory:',mode:'demo',now:()=>now});const server=http.createServer(app.handler);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.close();app.store.db.close();});
 const base=`http://127.0.0.1:${server.address().port}`;
 const first=await fetch(base+'/api/state');const cookie=first.headers.get('set-cookie').split(';')[0];
 const call=async(path,body)=>{const r=await fetch(base+path,{method:body?'POST':'GET',headers:{cookie,...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)});return {r,body:await r.json()};};
 const clock={get now(){return now},set now(v){now=v}};const w=watcher(q=>call('/api/state?'+new URLSearchParams(q)),clock);
 const nextAt=()=>app.store.get('SELECT story FROM sessions').story && JSON.parse(app.store.get('SELECT story FROM sessions').story).nextAt;
 await call('/api/profile',{nickname:'하늘',age:23});now+=1200;
 let state=await call('/api/state');assert.equal(state.body.messages.length,0); // 단톡에 들어가기 전에는 시작하지 않음
 await w.look();state=await w.untilAsync(nextAt());assert.equal(count(state.body.messages,WELCOME),1);
 // 재접속: 같은 쿠키를 다시 내려 만료를 미루고 같은 대화를 돌려줌
 assert.equal(state.r.headers.get('set-cookie').split(';')[0],cookie);
 state=await call('/api/state');assert.equal(state.body.messages.length,1);
 await call('/api/message',{threadId:'joy',text:'안녕',requestId:'resume_reset_001'});
 const reset=await call('/api/reset',{});assert.equal(reset.body.messages.length,0);assert.equal(reset.body.profile.nickname,'하늘');
 now+=1200;state=await call('/api/state');assert.equal(state.body.messages.length,0);
 await w.look();state=await w.untilAsync(nextAt());assert.equal(count(state.body.messages,WELCOME),1);assert.equal(state.body.messages.length,1);
});

test('로컬 서버: 자리를 비운 사이의 답장은 원래 도착 시각으로 한 번만 남고 자동 대사가 몰려오지 않음',async()=>{
 const store=createStore();let now=Date.now();
 try{
   const sid=store.createSession().id;onboard(store,sid);const app=createApp({store,now:()=>now,random:()=>0.5});app.snapshot(sid);
   await app.sendMessage(sid,{threadId:'group',text:'안녕!',requestId:'offline_time_001'});
   const due=store.all('SELECT deliver_at FROM outbox WHERE session_id=? ORDER BY deliver_at',sid).map(m=>m.deliver_at);assert.equal(due.length,2);
   const sent=now;now+=6*3600000; // 여섯 시간 뒤 재접속
   let s=app.snapshot(sid);const replies=s.messages.filter(m=>m.sender!=='user');
   assert.deepEqual(replies.map(m=>m.created_at),due);assert(replies.every(m=>m.created_at<sent+120000));
   for(let i=0;i<3;i++)s=app.snapshot(sid);
   assert.equal(s.messages.filter(m=>m.sender!=='user').length,2); // 재조회에도 중복·몰아치기 없음
   for(let i=0;i<20;i++){now+=6000;s=app.snapshot(sid);}
   assert.equal(s.messages.filter(m=>m.sender!=='user').length,2); // 단톡을 보지 않으면 준비된 대사는 오지 않음
   const clock={get now(){return now},set now(v){now=v}};const w=watcher(x=>app.snapshot(sid,x),clock);
   s=w.look();assert.equal(s.messages.filter(m=>m.sender!=='user').length,2); // 입장한 순간에도 그대로
   s=w.until(store.session(sid).story.nextAt);assert.equal(s.messages.filter(m=>m.sender!=='user').length,3); // 이후에는 한 줄씩
 }finally{store.db.close();}
});

// ── 브라우저 저장 데모(local-api.js): 실제 빌드 산출물을 localStorage 대역으로 실행 ──
function storage(initial={}) {
 const data=new Map(Object.entries(initial));
 return {data,getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>{data.set(k,String(v));},removeItem:k=>{data.delete(k);}};
}
let tabs=0;
const openTab=dir=>import(`${pathToFileURL(join(dir,'local-api.js')).href}?tab=${++tabs}`); // 탭마다 새 모듈 = 새로고침·재실행
test('브라우저 저장: 새로고침·다른 탭·구버전 저장분·초기화에서 환영과 이력을 올바르게 처리',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'sheshe-pages-'));const realNow=Date.now;let now=realNow();
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 t.after(()=>{Date.now=realNow;if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;rmSync(dir,{recursive:true,force:true});});
 execFileSync(process.execPath,['scripts/build-pages.mjs','local'],{cwd:ROOT,env:{...process.env,PAGES_OUT:dir},stdio:'pipe'});
 const KEY='sheshe:state:v1';let store=storage();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get:()=>store});
 Date.now=()=>now;

 // 신규 방문: 입장 전에는 아무것도 시작하지 않고, 입장 뒤 환영이 한 번 도착
 let tab=await openTab(dir),second=tab;
 assert.equal((await tab.handle('state')).messages.length,0);assert.equal(JSON.parse(store.getItem(KEY)).story,null);
 const clock={get now(){return now},set now(v){now=v}};const nextAt=()=>JSON.parse(store.getItem(KEY)).story.nextAt;
 const tabA=watcher(q=>tab.handle('state',undefined,q),clock,'tab_test_000a'),tabB=watcher(q=>second.handle('state',undefined,q),clock,'tab_test_000b');
 await tab.handle('profile',{nickname:'하늘',age:23});now+=1200;
 let s=await tab.handle('state');assert.equal(s.messages.length,0);assert.equal(JSON.parse(store.getItem(KEY)).story,null); // 단톡에 들어가기 전에는 시작하지 않음
 await tabA.look();s=await tabA.untilAsync(nextAt());assert.equal(count(s.messages,WELCOME),1);
 await tab.handle('message',{threadId:'joy',text:'나만 아는 얘기',requestId:'local_resume_001'});
 // 새로고침·탭 재실행·두 번째 탭: 같은 저장분을 이어감
 second=await openTab(dir);tab=await openTab(dir);
 const [a,b]=await Promise.all([tab.handle('state'),second.handle('state')]);
 assert.deepEqual(a.messages.map(m=>m.id),b.messages.map(m=>m.id));assert.equal(count(a.messages,WELCOME),1);
 assert(a.messages.some(m=>m.text==='나만 아는 얘기'));
 // 두 탭이 함께 단톡을 보고 있어도 같은 시각의 동시 조회는 한 줄만 만든다
 await tabA.look();await tabB.look();const due=nextAt();
 while(now+4000<due){now+=4000;await tabA.look();await tabB.look();}
 now=due;const both=await Promise.all([tabA.look(),tabB.look(),tabA.look()]);
 for(const state of both)assert.equal(state.messages.filter(m=>m.thread_id==='group').length,2);
 // 중복 전송 요청은 한 번만 저장
 await second.handle('message',{threadId:'joy',text:'나만 아는 얘기',requestId:'local_resume_001'});
 assert.equal(count((await tab.handle('state')).messages,'나만 아는 얘기'),1);

 // 진행도와 일부 항목이 없는 구버전 저장분: 대화를 지우지 않고 환영도 반복하지 않음
 const old=JSON.parse(store.getItem(KEY));const kept=old.messages.map(m=>m.id);
 delete old.story;delete old.relations;delete old.turns;delete old.outbox;
 store=storage({[KEY]:JSON.stringify(old)});tab=await openTab(dir);
 now+=3600000;s=await tab.handle('state');assert.deepEqual(s.messages.map(m=>m.id),kept);assert.equal(s.profile.nickname,'하늘');
 s=await tabA.look();assert.deepEqual(s.messages.map(m=>m.id),kept);
 for(let i=0;i<30;i++)s=await tabA.untilAsync(nextAt());
 assert.equal(count(s.messages,WELCOME),1);assert.equal(new Set(s.messages.map(m=>`${m.sender}:${m.text}`)).size,s.messages.length);
 // 자동 대화 이전의 단톡만 남은 저장분: 환영 도입부 없이 다음 이야기부터
 store=storage({[KEY]:JSON.stringify({profile:{nickname:'하늘',onboarded:true},scene:0,seq:2,threads:{group:0},messages:[
   {seq:1,id:'m1',thread_id:'group',sender:'momo',text:'오늘의 노동요!!',created_at:1,display_time:'10:42'},{seq:2,id:'m2',thread_id:'group',sender:'user',text:'안녕',created_at:2,display_time:'10:43'}]})});
 tab=await openTab(dir);s=await tab.handle('state');assert.equal(s.messages.length,2);
 s=await tabA.look();assert.equal(s.messages.length,2);
 for(let i=0;i<8;i++)s=await tabA.untilAsync(nextAt());
 assert.equal(s.messages.length,10);assert(!s.messages.some(m=>/들어왔다|나는 지민!/.test(m.text)));assert.deepEqual(s.messages.slice(0,2).map(m=>m.id),['m1','m2']);

 // 명시적 초기화: 이 키의 대화만 비우고 프로필은 남기며 환영을 새로 한 번
 s=await tab.handle('reset',{});assert.equal(s.messages.length,0);assert.equal(s.profile.nickname,'하늘');
 now+=1200;s=await tab.handle('state');assert.equal(s.messages.length,0);
 await tabA.look();s=await tabA.untilAsync(nextAt());assert.equal(count(s.messages,WELCOME),1);assert.equal(s.messages.length,1);

 // 읽을 수 없는 저장분은 덮어쓰기 전에 따로 보관
 store=storage({[KEY]:'{"messages":[{"text":"잘린 저장분'});tab=await openTab(dir);
 assert.equal((await tab.handle('state')).messages.length,0);assert.equal(store.getItem(`${KEY}:unreadable`),'{"messages":[{"text":"잘린 저장분');
});

// ── Supabase 연결 클라이언트: 익명 세션 식별자(토큰)를 탭 사이에서 잃지 않는지 ──
test('Supabase 클라이언트: 다른 탭이 먼저 갱신한 토큰을 이어받고 새 익명 사용자를 만들지 않음',async t=>{
 const saved={document:Object.getOwnPropertyDescriptor(globalThis,'document'),localStorage:Object.getOwnPropertyDescriptor(globalThis,'localStorage'),fetch:globalThis.fetch};
 t.after(()=>{for(const key of ['document','localStorage']){if(saved[key])Object.defineProperty(globalThis,key,saved[key]);else delete globalThis[key];}globalThis.fetch=saved.fetch;});
 const base='https://demo.supabase.co',STORE=`sheshe:auth:${base}`;
 const store=storage({[STORE]:JSON.stringify({access_token:'access-1',refresh_token:'refresh-1',expires_at:1})}); // 만료된 토큰이 저장된 재방문
 Object.defineProperty(globalThis,'document',{configurable:true,value:{querySelector:q=>({content:q.includes('url')?base:'publishable-key'})}});
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get:()=>store});
 const calls=[];let valid='refresh-1',generation=1,signups=0;
 globalThis.fetch=async(url,init)=>{
   const path=String(url).slice(base.length);calls.push(path);const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
   if(path.startsWith('/auth/v1/token')){
     const {refresh_token}=JSON.parse(init.body);
     if(refresh_token!==valid)return json(400,{error_code:'refresh_token_already_used'});
     generation++;valid=`refresh-${generation}`;return json(200,{access_token:`access-${generation}`,refresh_token:valid,expires_in:3600});
   }
   if(path.startsWith('/auth/v1/signup')){signups++;return json(200,{access_token:'access-new-user',refresh_token:'refresh-new-user',expires_in:3600});}
   return json(200,{user:init.headers.Authorization});
 };
 const file=pathToFileURL(join(ROOT,'public/supabase-api.js')).href;
 const tabA=await import(`${file}?tab=a`),tabB=await import(`${file}?tab=b`); // 두 탭 모두 옛 토큰을 메모리에 들고 시작
 assert.equal((await tabA.handle('state')).user,'Bearer access-2');
 // 탭 B의 메모리에는 이미 교체된 refresh-1이 남아 있다. 저장된 새 토큰을 이어받아야 한다.
 assert.equal((await tabB.handle('state')).user,'Bearer access-2');
 assert.equal(signups,0);assert.equal(JSON.parse(store.getItem(STORE)).refresh_token,'refresh-2');
 assert.equal(calls.filter(p=>p.startsWith('/auth/v1/token')).length,1);
 // 저장된 토큰까지 실제로 폐기된 경우에만 새 익명 사용자로 시작
 valid='revoked-elsewhere';store.setItem(STORE,JSON.stringify({access_token:'access-2',refresh_token:'refresh-2',expires_at:1}));
 const tabC=await import(`${file}?tab=c`);assert.equal((await tabC.handle('state')).user,'Bearer access-new-user');assert.equal(signups,1);
});
