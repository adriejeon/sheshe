// 상태 조회가 응답 없이 남아도 다음 조회를 막지 않는다. 응답 본문을 읽는 시간도 포함한다.
export async function withDeadline(operation, timeoutMs = 20000) {
 const controller = new AbortController();
 let timer;
 const expired = new Promise((_, reject) => {
  timer = setTimeout(() => {
   reject(new Error('연결이 늦어지고 있어. 다시 연결하고 있어.'));
   controller.abort();
  }, timeoutMs);
 });
 try { return await Promise.race([Promise.resolve().then(() => operation(controller.signal)), expired]); }
 finally { clearTimeout(timer); }
}
