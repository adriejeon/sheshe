// Supabase 연결 모드(GitHub Pages)용 클라이언트.
// 익명 로그인으로 받은 토큰을 이 브라우저에 보관하고, 모든 요청을 Edge Function `api`로 보낸다.
// 여기에는 프로젝트 URL과 publishable(anon) 키만 있다. 비밀 키는 브라우저에 오지 않는다.
import { withDeadline } from './request-deadline.js?v=20261229-3';
const meta = name => document.querySelector(`meta[name="${name}"]`)?.content || '';
const URL_BASE = meta('sheshe-supabase-url').replace(/\/+$/, '');
const KEY = meta('sheshe-supabase-key');
const STORE = `sheshe:auth:${URL_BASE}`;
const offline = '연결을 확인해줘.';

const fresh = s => Boolean(s) && s.expires_at - 60 > Date.now() / 1000;
function stored() {
  try { const s = JSON.parse(localStorage.getItem(STORE)); return s?.access_token && s?.refresh_token ? s : null; }
  catch { return null; /* 새로 로그인한다. */ }
}
let session = stored();
// 다른 탭이 먼저 로그인하거나 토큰을 갱신했으면 그 값을 따른다.
// 메모리에 남은 옛 토큰으로 갱신하다 거절당해 새 익명 사용자(=빈 대화)로 바뀌는 일을 막는다.
function adopt() {
  const other = stored();
  if (!other || other.refresh_token === session?.refresh_token) return false;
  session = other; return true;
}

function keep(data) {
  if (!data?.access_token || !data?.refresh_token) throw new Error(offline);
  session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600) };
  try { localStorage.setItem(STORE, JSON.stringify(session)); } catch { /* 저장하지 못하면 이번 방문에만 유지된다. */ }
  return session.access_token;
}
async function auth(path, body) {
  try {
    return await withDeadline(async signal => {
      const res = await fetch(`${URL_BASE}/auth/v1/${path}`, { method: 'POST', signal, headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
    });
  } catch { throw new Error(offline); }
}
async function signIn() {
  const r = await auth('signup', { data: {}, gotrue_meta_security: {} });
  if (!r.ok) throw new Error(offline);
  return keep(r.data);
}
const revoked = r => r.status === 400 || r.status === 401 || r.status === 403;
async function refresh() {
  let r = await auth('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
  if (r.ok) return keep(r.data);
  if (revoked(r) && adopt()) {
    // 이 탭이 쓰던 토큰은 다른 탭이 이미 교체했다. 저장된 새 토큰으로 같은 사용자를 이어간다.
    if (fresh(session)) return session.access_token;
    r = await auth('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
    if (r.ok) return keep(r.data);
  }
  // 토큰이 폐기된 경우에만 새 익명 사용자로 시작한다. 일시적인 오류면 기존 대화를 지키기 위해 그대로 둔다.
  if (revoked(r)) { session = null; return signIn(); }
  throw new Error(offline);
}
// 로그인·갱신은 탭 사이에서 한 번에 하나만 실행하고, 차례가 오면 다른 탭의 결과부터 확인한다.
const exclusive = fn => globalThis.navigator?.locks?.request ? navigator.locks.request(`${STORE}:lock`, fn) : fn();
let inflight = null;
function token(force = false) {
  if (!force && fresh(session)) return Promise.resolve(session.access_token);
  inflight ||= exclusive(async () => {
    const rejected = force ? session?.access_token : null;
    adopt();
    if (fresh(session) && session.access_token !== rejected) return session.access_token;
    return session ? refresh() : signIn();
  }).finally(() => { inflight = null; });
  return inflight;
}

// query: 주소 질의 값(상태 조회의 '단톡 보는 중' 신호). keepalive: 화면을 떠나는 순간에도 요청이 끝까지 가게 한다.
export async function handle(path, body, query, { keepalive = false, signal } = {}) {
  if (!URL_BASE || !KEY) throw new Error(offline);
  const call = async accessToken => {
    try {
      return await fetch(`${URL_BASE}/functions/v1/api/${path}${query ? `?${new URLSearchParams(query)}` : ''}`, { method: body === undefined ? 'GET' : 'POST', keepalive, signal,
        headers: { apikey: KEY, Authorization: `Bearer ${accessToken}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body) });
    } catch { throw new Error(offline); }
  };
  let res = await call(await token());
  if (res.status === 401) res = await call(await token(true));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || offline);
  return data;
}
