// sheshe API (Supabase Edge Function).
// 브라우저 → Authorization: Bearer <Supabase Auth 사용자 토큰> → 여기서 검증 → sheshe_* DB 함수.
// 비밀 값은 Supabase Secrets에서만 읽는다: OPENAI_API_KEY, (자동 주입) SUPABASE_SECRET_KEYS / SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createEngine } from '../_shared/engine.js';
import { createHandler, parseOrigins } from '../_shared/http.js';
import { createOpenAIResponder } from '../_shared/ai.js';
import { demoResponder } from '../_shared/generated/core.js';
import cards from '../_shared/generated/cards.js';

const env = (name: string) => Deno.env.get(name) ?? '';
function serverKey(): string {
  try { const keys = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); if (typeof keys.default === 'string' && keys.default) return keys.default; } catch { /* 레거시 키로 넘어간다. */ }
  return env('SUPABASE_SERVICE_ROLE_KEY');
}

const admin = createClient(env('SUPABASE_URL'), serverKey(), { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const isDemo = env('DEMO_MODE') === 'true' || !env('OPENAI_API_KEY');
const limit = (name: string, fallback: number) => { const n = Number(env(name)); return Number.isInteger(n) && n > 0 ? n : fallback; };

const engine = createEngine({
  cards,
  mode: isDemo ? 'demo' : 'live',
  perUser: limit('MAX_SESSION_CALLS', 100),
  perDay: limit('MAX_DAILY_CALLS', 6000),
  respond: isDemo ? demoResponder : createOpenAIResponder({ apiKey: env('OPENAI_API_KEY'), model: env('OPENAI_MODEL') || 'gpt-6-luna' }),
  rpc: async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await admin.rpc(fn, args);
    if (error) throw new Error(`db ${fn} ${error.code ?? ''}`);
    return data;
  },
});

Deno.serve(createHandler({
  engine,
  allowedOrigins: parseOrigins(env('ALLOWED_ORIGINS')),
  verifyUser: async (token: string) => {
    const { data, error } = await admin.auth.getUser(token);
    return error ? null : data.user?.id ?? null;
  },
}));
