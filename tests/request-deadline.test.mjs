import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { withDeadline } from '../public/request-deadline.js';

test('응답 없는 요청과 본문 읽기도 기한 뒤 중단되고 다음 요청은 성공한다', async () => {
 let signal;
 await assert.rejects(withDeadline(s => { signal=s; return new Promise(() => {}); }, 5), /연결/);
 assert.equal(signal.aborted, true);
 await assert.rejects(withDeadline(async () => {
  const response = { json: () => new Promise(() => {}) };
  return response.json();
 }, 5), /연결/);
 assert.equal(await withDeadline(() => '다시 연결됨'), '다시 연결됨');
 await assert.rejects(withDeadline(() => { throw new Error('실패'); }), /실패/);
});

test('단톡 조회가 멎어도 조회 잠금을 풀고 재시도하며 늦은 응답은 화면을 덮지 않는다', async () => {
 const source=readFileSync(new URL('../public/app.js', import.meta.url),'utf8');
 const refresh=source.slice(source.indexOf('async function refreshState(){'),source.indexOf('// 다음 도착 시각에'));
 let finishOld, calls=0, scheduled=0, notices=0;
 const state={ messages:[], threads:[], pendingReplies:[], typing:[] };
 const context={state, polling:false, refreshFailed:false, pending:null, document:{hidden:false}, watching:true,
  viewerId:'tab_test_0001', watchSeq:0, stateEpoch:0, serverNow:()=>Date.now(),
  withDeadline:operation=>withDeadline(operation,5),
  api:()=>{calls++;return calls===1?new Promise(resolve=>{finishOld=resolve;}):Promise.resolve({...state,now:Date.now()});},
  toast:()=>notices++, scheduleRefresh:()=>scheduled++, syncTyping:()=>{}, Date, Number, JSON };
 runInNewContext(refresh,context);
 await context.refreshState();
 assert.equal(context.polling,false);
 assert.equal(scheduled,1);
 assert.equal(notices,1);
 await context.refreshState();
 assert.equal(calls,2);
 assert.equal(context.refreshFailed,false);
 const now=state.now;
 finishOld({messages:[{seq:99}],threads:[],now:1});
 await Promise.resolve();
 assert.equal(state.messages.length,0);
 assert.equal(state.now,now);
});

test('느린 응답 뒤에는 추가 4초 대기 없이 재조회하며 실패 때는 재시도 간격을 유지',()=>{
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const schedule=source.slice(source.indexOf('function scheduleRefresh('),source.indexOf("document.addEventListener('visibilitychange'"));
 let now=10000,delay;
 const c={state:{pendingReplies:[{deliverAt:999999}]},refreshTimer:null,watching:true,refreshFailed:false,WATCH_BEAT:4000,document:{hidden:false},serverNow:()=>now,
  setTimeout:(fn,ms)=>{delay=ms;return 1;},clearTimeout:()=>{},refreshState:()=>{},Date:{now:()=>now},Number,Math};
 runInNewContext(schedule,c);
 c.scheduleRefresh(false,0);assert.equal(delay,120);
 now=1000;c.scheduleRefresh(false,0);assert.equal(delay,3000);
 c.refreshFailed=true;c.scheduleRefresh(false,0);assert.equal(delay,4000);
 c.refreshFailed=false;c.watching=false;c.scheduleRefresh(false,0);assert.equal(delay,6000);
});
