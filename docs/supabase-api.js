// Supabase 연결 모드(GitHub Pages)용 클라이언트.
// 익명 로그인으로 받은 토큰을 이 브라우저에 보관하고, 모든 요청을 Edge Function `api`로 보낸다.
// 여기에는 프로젝트 URL과 publishable(anon) 키만 있다. 비밀 키는 브라우저에 오지 않는다.
const meta = name => document.querySelector(`meta[name="${name}"]`)?.content || '';
const URL_BASE = meta('sheshe-supabase-url').replace(/\/+$/, '');
const KEY = meta('sheshe-supabase-key');
const STORE = `sheshe:auth:${URL_BASE}`;
const offline = '연결을 확인해줘.';

let session = null;
try { session = JSON.parse(localStorage.getItem(STORE)); } catch { /* 새로 로그인한다. */ }
if (!session?.access_token || !session?.refresh_token) session = null;

function keep(data) {
  if (!data?.access_token || !data?.refresh_token) throw new Error(offline);
  session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600) };
  try { localStorage.setItem(STORE, JSON.stringify(session)); } catch { /* 저장하지 못하면 이번 방문에만 유지된다. */ }
  return session.access_token;
}
async function auth(path, body) {
  let res;
  try { res = await fetch(`${URL_BASE}/auth/v1/${path}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw new Error(offline); }
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
}
async function signIn() {
  const r = await auth('signup', { data: {}, gotrue_meta_security: {} });
  if (!r.ok) throw new Error(offline);
  return keep(r.data);
}
async function refresh() {
  const r = await auth('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
  if (r.ok) return keep(r.data);
  // 토큰이 폐기된 경우에만 새 익명 사용자로 시작한다. 일시적인 오류면 기존 대화를 지키기 위해 그대로 둔다.
  if (r.status === 400 || r.status === 401 || r.status === 403) { session = null; return signIn(); }
  throw new Error(offline);
}
let inflight = null;
function token(force = false) {
  if (!force && session && session.expires_at - 60 > Date.now() / 1000) return Promise.resolve(session.access_token);
  inflight ||= (session ? refresh() : signIn()).finally(() => { inflight = null; });
  return inflight;
}

export async function handle(path, body) {
  if (!URL_BASE || !KEY) throw new Error(offline);
  const call = async accessToken => {
    try {
      return await fetch(`${URL_BASE}/functions/v1/api/${path}`, { method: body === undefined ? 'GET' : 'POST',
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
