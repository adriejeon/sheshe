// Edge Function의 HTTP 층: CORS, 인증, 본문 검사, 오류 응답.
// verifyUser(token)은 Supabase Auth가 검증한 사용자 ID를 돌려준다. 요청 본문의 사용자 정보는 쓰지 않는다.
import { AppError } from './ai.js';

export const defaultOrigins = ['https://adriejeon.github.io', 'http://localhost:3000', 'http://127.0.0.1:3000'];
export const parseOrigins = value => { const list = String(value || '').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean); return list.length ? list : defaultOrigins; };

export function createHandler({ engine, verifyUser, allowedOrigins = defaultOrigins, maxBody = 350000, log = console.error }) {
  return async function handler(req) {
    const origin = req.headers.get('origin');
    const allowed = Boolean(origin) && allowedOrigins.includes(origin);
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    if (allowed) Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '86400' });
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers });
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers });
      if (origin && !allowed) throw new AppError(403, '접근할 수 없는 요청이야.');
      if (req.method !== 'GET' && req.method !== 'POST') throw new AppError(404, '찾을 수 없는 요청이야.');
      const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') || '')?.[1];
      const userId = token ? await verifyUser(token) : null;
      if (!userId) throw new AppError(401, '연결을 확인해줘.', 'UNAUTHORIZED');
      const url = new URL(req.url);
      const path = url.pathname.replace(/^.*\/api(\/|$)/, '').replace(/\/+$/, '');
      let body;
      if (req.method === 'POST') {
        if (!String(req.headers.get('content-type')).startsWith('application/json')) throw new AppError(415, '요청 형식이 맞지 않아.');
        const raw = await req.text();
        if (raw.length > maxBody) throw new AppError(413, '내용이 너무 커. 조금 줄여줘.');
        try { body = JSON.parse(raw || '{}'); if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error(); }
        catch { throw new AppError(400, '요청 내용을 읽지 못했어.'); }
      }
      return json(200, await engine.handle(userId, req.method, path, body, Object.fromEntries(url.searchParams)));
    } catch (error) {
      if (error instanceof AppError) return json(error.status, { error: error.message, code: error.code });
      // 대화 내용이나 키가 로그에 남지 않도록 오류 종류만 기록한다.
      log('sheshe api error', String(error?.message || error).slice(0, 80));
      return json(500, { error: '잠깐 문제가 생겼어. 다시 시도해줘.', code: 'ERROR' });
    }
  };
}
