// GitHub Pages용 정적 사이트를 docs/ 에 만든다.
//   npm run build:pages           서버 없이 브라우저 저장만 쓰는 데모(local)
//   npm run build:pages:supabase  Supabase Auth + Edge Function 연결. SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY 필요
// 값은 환경 변수나 .env.pages 에서 읽는다. 비밀 키(sb_secret_…, service_role)는 넣을 수 없다.
import { cpSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = resolve(ROOT, 'public'), OUT = resolve(ROOT, process.env.PAGES_OUT || 'docs');
const backend = process.argv[2] || process.env.SHESHE_BACKEND || 'local';
if (!['local', 'supabase'].includes(backend)) throw new Error('SHESHE_BACKEND는 local 또는 supabase여야 해요.');

const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const metas = [`<meta name="sheshe-backend" content="${backend}" />`];
let skip = ['supabase-api.js'];
if (backend === 'supabase') {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) throw new Error('SUPABASE_URL이 없거나 형식이 달라요.');
  if (!key) throw new Error('SUPABASE_PUBLISHABLE_KEY(또는 SUPABASE_ANON_KEY)가 필요해요.');
  let role = '';
  try { role = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString()).role || ''; } catch { /* JWT가 아닌 새 형식 키 */ }
  if (key.startsWith('sb_secret_') || role === 'service_role') throw new Error('비밀 키는 정적 사이트에 넣을 수 없어요. publishable(anon) 키를 쓰세요.');
  metas.push(`<meta name="sheshe-supabase-url" content="${esc(url)}" />`, `<meta name="sheshe-supabase-key" content="${esc(key)}" />`);
  skip = ['local-api.js', 'core.js', 'story.js', 'pacing.js'];
}

rmSync(OUT, { recursive: true, force: true });
cpSync(PUBLIC, OUT, { recursive: true, filter: src => !src.endsWith('.md') && !src.endsWith('.DS_Store') && !skip.includes(basename(src)) });

if (backend === 'local') {
  // 공개 프로필에 필요한 값만 내보낸다. 비공개 캐릭터 카드는 정적 사이트에 싣지 않는다.
  const { characters } = JSON.parse(readFileSync(resolve(ROOT, 'design/runtime_character_cards.v1.json'), 'utf8'));
  const cards = characters.map(c => {
    const ext = ['png', 'webp', 'jpg', 'jpeg'].find(e => existsSync(resolve(PUBLIC, 'avatars', `${c.id}.${e}`))) || 'png';
    const photos = (c.photos || [`avatars/${c.id}.${ext}`]).map(p=>`${p}?v=17`);
    return { id: c.id, nickname: c.public_card.nickname, age: c.public_card.age, job: c.public_card.job, avatar: photos[0], photos };
  });
  writeFileSync(resolve(OUT, 'local-data.js'), `export const cards = ${JSON.stringify(cards, null, 1)};\n`);
}

const index = resolve(OUT, 'index.html');
const html = readFileSync(index, 'utf8');
const marked = html.replace('<meta name="theme-color"', `${metas.join('\n    ')}\n    <meta name="theme-color"`);
if (marked === html) throw new Error('index.html에서 theme-color 메타 태그를 찾지 못했어요.');
writeFileSync(index, marked);
writeFileSync(resolve(OUT, '.nojekyll'), '');
console.log(`${basename(OUT)}/ 생성 완료 · 백엔드: ${backend === 'supabase' ? 'Supabase 연결' : '브라우저 저장 데모'}`);
