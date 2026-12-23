// 테스트용 Postgres(PGlite, WASM)를 Supabase와 비슷하게 꾸미고 마이그레이션을 적용한다.
// 원격 Supabase나 외부 AI에는 접속하지 않는다.
import { PGlite } from 'npm:@electric-sql/pglite@0.3';
import { createEngine } from '../functions/_shared/engine.js';
import { demoResponder } from '../functions/_shared/generated/core.js';
import cards from '../functions/_shared/generated/cards.js';

const migrationsDir = new URL('../migrations/', import.meta.url);

export async function createDb() {
  const pg = new PGlite();
  // Supabase 기본 환경 흉내: 역할, auth 스키마, public 스키마의 기본 권한(새 테이블·함수가 브라우저 역할에 열림).
  await pg.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid());
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  const files = [...Deno.readDirSync(migrationsDir)].map(f => f.name).filter(n => n.endsWith('.sql')).sort();
  for (const name of files) await pg.exec(await Deno.readTextFile(new URL(name, migrationsDir)));

  // Edge Function과 같은 방식: service_role로 sheshe_* 함수를 이름 붙인 인자로 호출, 호출마다 한 트랜잭션.
  const rpc = (fn, args = {}) => pg.transaction(async tx => {
    await tx.exec('set local role service_role');
    const keys = Object.keys(args);
    const result = await tx.query(`select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as value`, keys.map(k => args[k]));
    return result.rows[0].value;
  });
  // 브라우저가 PostgREST로 직접 접근하는 상황: 역할과 JWT의 sub만 설정한다.
  const as = (role, userId, sql, params = []) => pg.transaction(async tx => {
    await tx.exec(`set local role ${role}`);
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId || '']);
    return (await tx.query(sql, params)).rows;
  });
  const newUser = async () => (await pg.query('insert into auth.users default values returning id')).rows[0].id;
  const sql = async (text, params = []) => (await pg.query(text, params)).rows;
  return { pg, rpc, as, newUser, sql };
}

export async function fixture(options = {}) {
  const db = await createDb();
  const engine = createEngine({ cards, rpc: db.rpc, respond: demoResponder, mode: 'demo', stories:false, delivery: false, sleep: () => new Promise(r => setTimeout(r, 5)), ...options });
  return { ...db, engine, cards, close: () => db.pg.close() };
}

let n = 0;
export const requestId = () => `request_${String(++n).padStart(6, '0')}`;
export const send = (engine, userId, text, extra = {}) => engine.handle(userId, 'POST', 'message', { threadId: 'group', text, requestId: requestId(), ...extra });

// 단톡 화면을 보고 있는 탭 한 개: 4초 이내 간격으로 '보는 중' 신호를 붙여 상태를 조회한다. clock = { now } (읽고 쓰기).
export function watching(engine, user, clock, id = 'tab_test_0001') {
  let n = 0;
  const signal = () => ({ watch: 'group', viewer: id, n: ++n });
  const look = () => engine.handle(user, 'GET', 'state', undefined, signal());
  const until = async t => { while (clock.now + 4000 < t) { clock.now += 4000; await look(); } clock.now = Math.max(clock.now, t); return look(); };
  return { id, signal, look, until };
}
