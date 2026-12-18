// GitHub Pages용 정적 사이트를 docs/ 에 만든다: npm run build:pages
// public/ 을 복사하고, 서버 대신 브라우저 저장(local-api.js)을 쓰도록 표시한다.
import { cpSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = resolve(ROOT, 'public'), OUT = resolve(ROOT, 'docs');

rmSync(OUT, { recursive: true, force: true });
cpSync(PUBLIC, OUT, { recursive: true, filter: src => !src.endsWith('.md') && !src.endsWith('.DS_Store') });

// 공개 프로필에 필요한 값만 내보낸다. 비공개 캐릭터 카드는 정적 사이트에 싣지 않는다.
const { characters } = JSON.parse(readFileSync(resolve(ROOT, 'design/runtime_character_cards.v1.json'), 'utf8'));
const cards = characters.map(c => {
  const ext = ['png', 'webp', 'jpg', 'jpeg'].find(e => existsSync(resolve(PUBLIC, 'avatars', `${c.id}.${e}`))) || 'png';
  return { id: c.id, nickname: c.public_card.nickname, age: c.public_card.age, job: c.public_card.job, avatar: `avatars/${c.id}.${ext}` };
});
writeFileSync(resolve(OUT, 'local-data.js'), `export const cards = ${JSON.stringify(cards, null, 1)};\n`);

const index = resolve(OUT, 'index.html');
const html = readFileSync(index, 'utf8');
const marked = html.replace('<meta name="theme-color"', '<meta name="sheshe-backend" content="local" />\n    <meta name="theme-color"');
if (marked === html) throw new Error('index.html에서 theme-color 메타 태그를 찾지 못했어요.');
writeFileSync(index, marked);
writeFileSync(resolve(OUT, '.nojekyll'), '');
console.log(`docs/ 생성 완료 · 캐릭터 ${cards.length}명`);
