// 단톡 화면을 보고 있는 탭 한 개를 흉내 낸다. 실제 화면처럼 4초 이내 간격으로 '보는 중' 신호를 붙여 조회한다.
//   send(signal)  신호 { watch:'group', viewer, n }를 붙인 상태 조회
//   clock         { now } 읽고 쓸 수 있는 시계
export function watcher(send, clock, id = 'tab_test_0001') {
  let n = 0;
  const signal = () => ({ watch: 'group', viewer: id, n: ++n });
  const look = () => send(signal());
  // t 시각까지 계속 보고 있다가(4초마다 조회) t에 한 번 더 조회한 결과를 돌려준다.
  const until = t => { while (clock.now + 4000 < t) { clock.now += 4000; look(); } clock.now = Math.max(clock.now, t); return look(); };
  const untilAsync = async t => { while (clock.now + 4000 < t) { clock.now += 4000; await look(); } clock.now = Math.max(clock.now, t); return look(); };
  return { id, signal, look, until, untilAsync };
}
