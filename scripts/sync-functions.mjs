// Edge Function이 쓰는 공유 파일을 supabase/functions/_shared/generated/ 로 복사한다: npm run sync:functions
// (배포 번들은 supabase/functions 안의 파일만 확실히 포함하므로 복사본을 둔다. 직접 고치지 말 것.)
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'supabase/functions/_shared/generated');
const banner = '// 자동 생성 파일 — scripts/sync-functions.mjs 가 만든다. 직접 고치지 말 것.\n';

export function generated() {
  const { characters } = JSON.parse(readFileSync(resolve(ROOT, 'design/runtime_character_cards.v1.json'), 'utf8'));
  const cards = characters.map(c => {
    const ext = ['png', 'webp', 'jpg', 'jpeg'].find(e => existsSync(resolve(ROOT, 'public/avatars', `${c.id}.${e}`))) || 'png';
    const photos = (c.photos || [`avatars/${c.id}.${ext}`]).map(p=>`${p}?v=17`);
    return { id: c.id, public_card: c.public_card, conversation_persona: c.conversation_persona, own_private_card: c.own_private_card, avatar: photos[0], photos };
  });
  return {
    'story.js': banner + readFileSync(resolve(ROOT, 'public/story.js'), 'utf8'),
    'pacing.js': banner + readFileSync(resolve(ROOT, 'public/pacing.js'), 'utf8'),
    'core.js': banner + readFileSync(resolve(ROOT, 'public/core.js'), 'utf8'),
    'photo-gallery.js': banner + readFileSync(resolve(ROOT, 'public/photo-gallery.js'), 'utf8'),
    'cards.js': `${banner}export default ${JSON.stringify(cards, null, 1)};\n`,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(OUT, { recursive: true });
  for (const [name, text] of Object.entries(generated())) writeFileSync(resolve(OUT, name), text);
  console.log('supabase/functions/_shared/generated 갱신 완료');
}
