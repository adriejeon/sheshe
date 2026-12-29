// 자동 생성 파일 — scripts/sync-functions.mjs 가 만든다. 직접 고치지 말 것.
// Authored fiction. Only delivered lines and completed public conversations enter memory.
// 대사 톤만 수정하며 에피소드·묶음·줄 수를 유지해 저장된 진행 위치를 그대로 잇는다.
export const STORY_VERSION = 2;
import { pace, seeded, asksUser, isShort, QUIET, WATCH, WELCOME } from './pacing.js';
const beat = (lines, pause = 8000, memory = null) => ({ lines, pause, memory, choice:null });
// 대사는 [인물, 문장] 또는 [인물, 문장, { re, alt }].
//   re   같은 묶음에서 먼저 나온 대사의 순번. 도착할 때 그 대사가 실제로 저장된 메시지를 찾아 답장으로 잇는다.
//        순번은 대본 안의 표시일 뿐 메시지 ID로 쓰지 않는다.
//   alt  저장된 대상 메시지를 찾지 못했을 때 대신 보내는, 이름 호명 없이도 독립적으로 읽히는 문장.
// 다른 인물의 말에 반응할 때는 본문에 이름을 반복하기보다 실제 메시지에 답장으로 잇는다.

// 익명 단톡에서 열린 소모임의 참석 기록만 공유된 배경이다. 고정 썸·공동 직업 이력은 없다.
export const meetups = [
  { id:'coffee', members:['joy','dongdong','dan'], description:'첫 카페 소모임에서 얼굴을 본 사이. 다른 참석자나 구체적인 사건은 미정.' },
  { id:'dinner', members:['hoi','loop','jadu','dan'], description:'저녁 식사 소모임에서 얼굴을 본 사이. 직장이나 학교에서 만난 관계는 아니다.' },
  { id:'weekend', members:['momo','cell','joy'], description:'주말 카페 소모임에서 얼굴을 본 사이. 함께 촬영하거나 음악 작업을 한 과거는 없다.' },
];
export const socialLinks = meetups.map(m => ({members:m.members, dynamic:m.description}));
export const roomPremise = '각자 다른 일을 하며 익명 단톡에서 알게 된 성인들이다. 소모임은 몇 번 열렸고, 같은 모임 참석자끼리만 얼굴을 안다. 함께 참석한 기록이 없는 조합은 아직 직접 만난 적 없다. 수민·서아는 아직 소모임에 나오지 않았고 유저도 기존 소모임에 참석하지 않았다. 얼굴을 안다고 실명·직장·주소·사생활까지 아는 것은 아니다. 고정 커플이나 지정된 짝사랑 상대는 없다. 관심은 실제 주고받은 말에서 생긴다.';

export const episodes = [
  { id:'welcome', title:'어서와, 편하게 얘기해', cast:['joy','dan','dongdong','momo'], beats:[
    beat([
      ['joy','어서와ㅋㅋ'],
      ['joy','반가워!'],
      ['dan','안녕ㅎㅎ'],
      ['dongdong','하이ㅋㅋ'],
      ['joy','난 잠깐 쉬면서 보고 있었어'],
      ['dongdong','{nickname}, 지금 뭐 하다가 왔어?'],
    ],2500,'지민·다은·다인이 유저에게 인사했고 다인은 유저가 무엇을 하다 왔는지 물었다. 유저의 답은 아직 정해지지 않았다.'),
    beat([
      ['momo','안녕ㅋㅋ'],
      ['momo','난 이제 일 좀 끝났어'],
      ['dan','오 고생했어', {re:1,alt:'다들 오늘도 고생이네'}],
      ['joy','난 집에서 쉬는 중'],
      ['dongdong','난 아직 할거 남앗어ㅠ'],
      ['momo','{nickname}, 쉬는 날엔 보통 뭐 해?'],
    ],3000,'서연은 일이 끝났고 다인은 할 일이 남았다고 했다. 서연은 유저가 쉬는 날 무엇을 하는지 물었다. 유저의 취향은 아직 정해지지 않았다.'),
    beat([
      ['joy','밥 얘기하니까 나도 배고파'],
      ['dongdong','나 점심 아직'],
      ['joy','아직도? 뭐라도 먹어ㅋㅋ', {re:1,alt:'나도 뭐 좀 먹어야겠다ㅋㅋ'}],
      ['dan','난 먹고 들어왔어'],
      ['momo','{nickname}, 점심은 먹었어?'],
    ],12000),
  ] },
  { id:'love-and-action', title:'점심 아직도 못 골랐어', cast:['momo','cell','jadu','loop'], beats:[
    beat([
      ['jadu','점심 아직도 못 골랐어'],
      ['loop','나도 배달앱만 보고잇음'],
      ['momo','난 김밥 먹으려고'],
      ['cell','오 김밥 괜찮다'],
      ['momo','{nickname}, 점심엔 보통 뭐 먹어?'],
    ],7000,'유리와 유나는 점심을 고르지 못했고 서연은 김밥을 먹으려고 한다고 했다. 서연은 유저의 평소 점심 메뉴를 물었다.'),
    beat([
      ['cell','김밥에 라면도 먹고 싶네'],
      ['jadu','아 나 지금 국물 먹고 싶어졌어'],
      ['loop','나도 라면ㅠ'],
      ['momo','난 집에 라면 있어서 그거 먹을까 해'],
    ],8500,'채은이 김밥에 라면도 먹고 싶다고 하자 유리와 유나도 라면이나 국물 이야기를 했고 서연은 집에 라면이 있다고 했다.'),
    beat([
      ['jadu','난 귀찮아서 그냥 시키려고'],
      ['cell','메뉴 고르면 알려줘ㅋㅋ', {re:0,alt:'나도 메뉴 좀 더 봐야겠다ㅋㅋ'}],
      ['loop','나도 아직 못고름ㅋㅋ'],
      ['momo','{nickname}, 오늘 점심은 뭐 먹었어?'],
    ],20000),
  ] },
  { id:'familiar-love', title:'충전기 갖고 오는 게 귀찮아', cast:['musique','joy','dan','seori'], beats:[
    beat([
      ['joy','아 폰 배터리 3퍼야'],
      ['musique','충전해', {re:0,alt:'나도 충전 좀 해야겠다'}],
      ['joy','충전기 다른 방에 있어'],
      ['dan','ㅋㅋㅋㅋ 가져와', {re:2,alt:'충전기 가지러 가는 것도 귀찮긴 해ㅋㅋ'}],
      ['joy','응ㅋㅋ {nickname}, 지금 폰으로 들어왔어?'],
    ],7500),
    beat([
      ['seori','나 침대에서 폰 보다 맨날 늦게 자'],
      ['musique','나도 잘 시간 넘겨서 봐'],
      ['joy','나도 그래서 충전할 땐 침대에서 멀리 둬'],
      ['dan','알람 끄러 일어나기 귀찮겠다ㅋㅋ'],
      ['seori','나도 멀리 둬봐야겠다.', {re:2,alt:'충전할 때 폰을 좀 멀리 둬봐야겠다.'}],
    ],8500,'서아와 수민은 자기 전에 폰을 오래 본다고 했고 지민은 충전할 때 침대에서 멀리 둔다고 했다.'),
    beat([
      ['musique','난 알람 끄고 다시 누울 것 같아'],
      ['joy','나도ㅋㅋ 일어난 김에 씻어야 되는데'],
      ['dan','{nickname}, 자기 전에 폰 오래 보는 편이야?'],
    ],20000),
  ] },
  { id:'contact-and-space', title:'보내고 나서 오타 발견함', cast:['hoi','dongdong','loop','seori'], beats:[
    beat([
      ['loop','아 답장 잘못 보냇어'],
      ['dongdong','다른사람한테?', {re:0,alt:'나도 가끔 답장 잘못보내ㅋㅋ'}],
      ['loop','아니ㅋㅋ 오타나서 말이 이상해짐'],
      ['hoi','수정해서 보내', {re:2,alt:'나도 오타 나면 다시 보내'}],
      ['loop','응 다시 보냇어ㅋㅋ {nickname}, 너도 오타 잘 나?'],
    ],8000),
    beat([
      ['seori','나는 무음이라 늦게 볼 때 있어'],
      ['dongdong','나도 수업끝나야 봐ㅋㅋ'],
      ['hoi','나도 일할 때는 못 보고. 쉬면 몰아서 읽어'],
      ['loop','난 진동 울리면 거의 바로 봐'],
      ['seori','나는 진동도 꺼놨어'],
    ],8500,'서아는 무음과 진동을 꺼두며 다인과 지우는 일하는 동안 답장이 늦을 수 있다고 했다. 유나는 진동이 울리면 바로 본다고 했다.'),
    beat([
      ['dongdong','난 답장하려고 켯다가 딴거 보고잇음'],
      ['hoi','{nickname}, 톡 오면 바로 답하는 편이야?'],
    ],20000),
  ] },
  { id:'past-love', title:'빨래 개는 건 나중에', cast:['joy','jadu','dan','momo'], beats:[
    beat([
      ['joy','빨래 다 됐다'],
      ['jadu','널러 가?', {re:0,alt:'나도 빨래 좀 해야겠다'}],
      ['momo','난 아직 세탁기도 안 돌림'],
      ['joy','응ㅋㅋ {nickname}, 집안일 중엔 뭐가 제일 귀찮아?'],
    ],8500,'지민은 빨래가 다 됐다고 했고 서연은 아직 세탁기를 돌리지 않았다고 했다. 지민은 유저에게 어떤 집안일이 귀찮은지 물었다.'),
    beat([
      ['dan','난 빨래는 개는 게 더 귀찮아'],
      ['jadu','나 마른 건 건조대에서 꺼내 입어'],
      ['momo','ㅋㅋㅋㅋ'],
      ['joy','다 널었다'],
    ],8500),
    beat([
      ['dan','난 오늘 집에 있으려고'],
      ['jadu','{nickname}, 오늘은 집에 있어?'],
    ],22000),
  ] },
  { id:'different-values', title:'맵기 고르기 실패', cast:['cell','musique','dongdong','momo'], beats:[
    beat([
      ['cell','떡볶이 매워'],
      ['musique','몇 단계 시켰는데', {re:0,alt:'난 떡볶이는 순한 맛으로 시켜'}],
      ['cell','보통 맛. 보통이 아닌데'],
      ['dongdong','그래서 난 순한맛ㅋㅋ'],
      ['momo','{nickname}, 매운 거 잘 먹어?'],
    ],8000),
    beat([
      ['musique','계란찜 같은 거 같이 먹어'],
      ['cell','난 주먹밥도 시킬걸'],
      ['dongdong','지금 시켜ㅋㅋ'],
      ['momo','주먹밥도 은근 배불러'],
    ],8500,'매운 떡볶이와 함께 먹는 음식으로 수민은 계란찜을 이야기했고 채은은 주먹밥도 시킬걸 그랬다고 했다.'),
    beat([
      ['cell','난 다음엔 순한 맛 시켜야겠다'],
      ['musique','{nickname}, 제일 자주 먹는 메뉴는 뭐야?'],
    ],22000),
  ] },
  { id:'after-an-argument', title:'나가기 전에 또 옷 고르는 중', cast:['dan','hoi','loop','jadu'], beats:[
    beat([
      ['loop','나 나가려는데 뭐입지'],
      ['jadu','난 패딩 입었어'],
      ['hoi','오늘 춥더라'],
      ['jadu','{nickname}, 평소에는 어떤 스타일로 입어?'],
    ],8000),
    beat([
      ['dan','나도 패딩 말고는 못 입겠어'],
      ['loop','카페만 갔다올건데 또 고민중ㅋㅋ'],
      ['hoi','안에서는 벗으면 되지', {re:1,alt:'난 안에서 벗을 수 있게 입고 나가'}],
      ['jadu','맞아 난 어차피 벗을 거라고 막 입고 나감'],
    ],8500,'유나는 카페에 나가려고 옷을 고르고 있었고 다은·지우·유리가 따뜻한 옷 이야기를 보탰다.'),
    beat([
      ['dan','옷은 다 골랐어?'],
      ['loop','응 패딩입음ㅋㅋ', {re:0,alt:'나 패딩입음ㅋㅋ'}],
    ],20000),
  ] },
  { id:'next-love', title:'밥 먹고 카페 가?', cast:['seori','momo','jadu','joy'], beats:[
    beat([
      ['jadu','데이트하면 밥 먹고 카페 가?'],
      ['joy','응 거의ㅋㅋ'],
      ['momo','난 카페에서 디저트도 먹고 싶은데'],
      ['joy','밥 먹고 나면 배불러'],
      ['seori','{nickname}, 데이트하면 뭐 하는 게 좋아?'],
    ],8000),
    beat([
      ['momo','나 지금 빵 먹고 싶다'],
      ['jadu','나도 아까부터 빵집 검색 중'],
      ['joy','무슨 빵 좋아해?'],
      ['seori','소금빵', {re:2,alt:'난 소금빵 좋아해'}],
      ['joy','따뜻한 거?', {re:3,alt:'난 빵은 따뜻할 때 먹는 게 좋더라'}],
      ['seori','응. 바로 나온 거', {re:4,alt:'난 바로 나온 빵이 좋아'}],
    ],9000,'서연은 빵을 먹고 싶다고 했고 유리는 빵집을 검색 중이라고 했다. 서아는 바로 나온 따뜻한 소금빵을 좋아한다고 했다.'),
    beat([
      ['jadu','난 빵이랑 커피 같이 먹고 싶어'],
      ['momo','{nickname}, 카페 가면 뭐 시켜?'],
    ],22000),
  ] },
  { id:'meeting-someone', title:'단톡에서는 말 잘하는데', cast:['musique','cell','hoi','dongdong','loop'], beats:[
    beat([
      ['musique','나 아직 소모 한 번도 안 나갔네'],
      ['dongdong','그러게 아직 못봣다', {re:0,alt:'나도 아직 못 본 사람이 많아'}],
      ['cell','우리도 아직 못 봤네', {re:1,alt:'나도 아직 못 본 사람이 많아'}],
      ['dongdong','우리 맨날 얘기만 햇어ㅋㅋ', {re:2,alt:'맨날 여기서만 얘기하네ㅋㅋ'}],
      ['hoi','{nickname}, 처음 보는 사람들이랑도 말 편하게 하는 편이야?'],
    ],8000,'수민은 아직 소모임에 나오지 않았고 채은과 다인도 직접 만난 적 없음을 확인했다.'),
    beat([
      ['loop','나 처음보면 말 잘못해'],
      ['musique','채팅에선 많이 하잖아', {re:0,alt:'직접 만나면 또 다르긴 하겠네'}],
      ['loop','그거랑 다르지ㅋㅋ', {re:1,alt:'나 채팅이랑 직접 만나는 건 좀 달라ㅋㅋ'}],
      ['cell','나도 처음엔 좀 조용해'],
      ['hoi','좀 앉아 있으면 괜찮아지더라'],
    ],8500),
    beat([
      ['hoi','여기서는 말하기 편하니까'],
      ['dongdong','난 실제로도 말많음ㅋㅋ'],
      ['cell','{nickname}, 여기서는 편하게 얘기해도 돼ㅋㅋ'],
    ],22000),
  ] },
  { id:'courtship-pace', title:'좋아하면 말 더 걸게 돼?', cast:['momo','musique','dan','jadu','loop'], beats:[
    beat([
      ['loop','너네 좋아하는사람 생기면 티나?'],
      ['momo','난 좀 날걸. 말 계속 걸어서'],
      ['musique','난 잘 모르겠어'],
      ['dan','본인만 모를 수도ㅋㅋ', {re:2,alt:'본인만 모르는 경우도 있겠지ㅋㅋ'}],
      ['momo','주변에서 먼저 알 때도 있지'],
      ['jadu','{nickname}, 좋아하면 먼저 말 거는 편이야?'],
    ],8500,'서연은 호감이 있으면 말을 더 건다고 했고 수민은 자기 모습이 어떤지 잘 모르겠다고 했다. 유리는 유저가 먼저 말을 거는 편인지 물었다. 유저의 연락 방식은 아직 정해지지 않았다.'),
    beat([
      ['momo','먼저 뭐라고 보내는 게 제일 어렵더라'],
      ['dan','난 그냥 지금 뭐 해 하고 보내'],
      ['loop','난 보내놓고 기다리는게 더 힘듬'],
      ['jadu','맞아ㅋㅋ'],
      ['musique','딴 거 해'],
      ['dan','그게 잘 안돼ㅋㅋ'],
    ],22000,'서연은 먼저 메시지를 시작하는 말을 고민하고 다은은 일상적인 안부를 보낸다고 했다. 유나는 답장을 기다리는 게 힘들다고 했고 유리가 동의했다. 수민은 다른 일을 하자고 했고 다은은 잘 안 된다고 했다.'),
    beat([
      ['loop','잘자 했는데 또 말걸면 이상한가'],
      ['jadu','할 얘기 생겼으면 보내도 되지'],
      ['momo','나도 까먹기 전에 보내'],
      ['jadu','상대가 잘 수도 있고'],
      ['musique','자면 내일 보겠지'],
      ['loop','그치ㅋㅋ 난 괜히 신경쓰이더라'],
      ['momo','{nickname}, 연락할 때 신경 쓰이는 거 있어?'],
    ],22000,'잠들기 전 인사 이후 할 말이 생기는 경우와 다음 날 답장하는 이야기를 나눴다. 유저의 연락 방식은 정해지지 않았다.'),
    beat([
      ['dan','근데 상대 답장이 짧으면 뭐 보내?'],
      ['musique','난 잠깐 딴 거 해'],
      ['jadu','나도 할 말 없으면 그냥 놔둬'],
      ['loop','나만 뭐보낼지 고민하네ㅋㅋ'],
      ['momo','매번 이어가려고 하면 할 말 더 없어'],
      ['dan','맞아ㅋㅋ'],
    ],22000,'짧은 답장에 억지로 말을 이어가기보다 잠깐 다른 일을 하거나 나중에 보내는 방법을 이야기했다.'),
  ] },
];

export function renderStoryText(text, nickname) {
  const name=String(nickname ?? '');
  // 끝의 꾸밈 이모지·공백·문장부호를 제외하고, 분해된 한글도 합쳐 받침을 확인한다.
  const spoken=name.normalize('NFC').replace(/[\p{P}\p{S}\p{M}\p{Cf}\s]+$/gu,'');
  const last=Array.from(spoken).at(-1), digit=['영','일','이','삼','사','오','육','칠','팔','구'];
  const code=(/^[0-9]$/.test(last || '') ? digit[Number(last)] : last)?.codePointAt(0);
  const jong=code>=0xAC00 && code<=0xD7A3 ? (code-0xAC00)%28 : null;
  const forms=[['은','는'],['이','가'],['을','를'],['과','와'],['이랑','랑'],['이라고','라고'],['이라도','라도'],['이나','나'],['이든','든'],['으로','로']];
  const pairs=new Map(forms.flatMap(pair=>pair.map(form=>[form,pair])));
  // 긴 조사를 먼저 읽는다. "이랑"의 "이"만 "가"로 바꾸는 식의 부분 치환을 막는다.
  return String(text).replace(/\{nickname\}(?:(이라고|이라도|이랑|이든|이나|으로|라고|라도|랑|든|나|은|는|이|가|을|를|과|와|로)(?=$|[\s\p{P}\p{S}]|도|만|부터|까지))?/gu,(_,particle)=>{
    // 영어 등 발음을 알 수 없는 이름은 추측하지 않고 원래 조사를 둔다. 본문에서는 호명을 최소화한다.
    if(!particle || jong===null)return name+(particle || '');
    const pair=pairs.get(particle), consonant=particle==='으로' || particle==='로' ? jong!==0 && jong!==8 : jong!==0;
    return name+pair[consonant?0:1];
  });
}

export function createStory(now) {
  return { version:STORY_VERSION, episode:0, beat:0, line:0, nextAt:now+1200, startedAt:now, memories:[], choice:null, choices:{}, greeted:false, finished:false };
}

// ── 진행도 복원 ─────────────────────────────────────────────────────────────
// 저장된 진행도가 없거나 깨졌을 때, 실제로 도착한 단톡 메시지만 근거로 위치를 다시 잡는다.
// 대사가 남아 있지 않은 부분의 기억·선택은 만들지 않는다.
const escapeRe = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function lineTest(text) {
  if (!text.includes('{nickname}')) return value => value === text;
  // 대화명은 나중에 바뀌었을 수 있으므로 이름 자리와 바로 뒤 조사는 느슨하게 맞춘다.
  const rule = new RegExp('^' + text.split(/\{nickname\}[은는이가을를과와]?/).map(escapeRe).join('.{1,20}?') + '$');
  return value => rule.test(value);
}
const stamp = value => typeof value === 'number' ? value : Date.parse(value);

export function validStory(story) {
  if (!story || story.version !== STORY_VERSION || typeof story !== 'object' || !Array.isArray(story.memories) || !story.choices || typeof story.choices !== 'object') return false;
  if (!Number.isFinite(story.startedAt)) return false;
  // 뒤에 에피소드가 추가되면 이전 완주 세션도 도착한 이력부터 새 부분을 잇는다.
  if (story.finished) return story.episode === episodes.length - 1;
  const lines = episodes[story.episode]?.beats[story.beat]?.lines;
  return Boolean(lines) && Number.isInteger(story.line) && story.line >= 0 && story.line < lines.length && Number.isFinite(story.nextAt);
}

export function restoreStory(now, groupMessages = []) {
  const log = groupMessages.filter(m => m && typeof m.text === 'string');
  const spoken = log.filter(m => m.sender !== 'user');
  const beats = episodes.flatMap((ep, e) => ep.beats.map((b, i) => ({ e, i, b })));
  let last = -1, lastEnd = -1; const complete = new Set();
  beats.forEach(({ b }, index) => {
    // 답장 대상을 찾지 못해 보낸 독립 문장(alt)도 같은 대사로 본다.
    const tests = b.lines.map(([, text, link]) => { const main = lineTest(text), alt = link?.alt ? lineTest(link.alt) : null; return value => main(value) || Boolean(alt) && alt(value); });
    let best = 0, bestEnd = -1;
    for (let at = 0; at < spoken.length; at++) {
      let n = 0;
      while (n < b.lines.length && at + n < spoken.length && spoken[at + n].sender === b.lines[n][0] && tests[n](spoken[at + n].text)) n++;
      if (n >= best && n > 0) { best = n; bestEnd = at + n - 1; }
    }
    // 한 줄만 맞은 경우는 짧은 일상어("아", "고마워.")와 우연히 겹칠 수 있어 충분히 긴 대사만 인정한다.
    if (best >= Math.min(2, b.lines.length) || best === 1 && b.lines[0][1].length >= 8) {
      last = index; lastEnd = bestEnd;
      if (best === b.lines.length) complete.add(index);
    }
  });
  const started = Math.min(now, ...log.map(m => stamp(m.created_at)).filter(Number.isFinite));
  const story = { version:STORY_VERSION, episode:0, beat:0, line:0, nextAt:now+8000, startedAt:started, memories:[], choice:null, choices:{},
    greeted:true, welcomeReply:log.some(m => m.sender === 'user'), finished:false, restoredAt:now };
  // 이력은 있는데 준비된 대사가 하나도 없으면(자동 대화 이전 버전) 이미 방에 있던 사람이다.
  // 입장 환영만 건너뛰고 다음 에피소드부터 잇는다.
  const next = last < 0 ? beats.findIndex(x => x.e === 1) : last + 1;
  if (last >= 0) {
    story.visibleEpisode = beats[last].e;
    story.memories = beats.slice(0, last + 1).filter((x, index) => complete.has(index) && x.b.memory).map(x => x.b.memory).slice(-12);
    // 질문이 마지막 메시지로 남아 있을 때만 아직 열려 있는 선택으로 본다.
    if (complete.has(last) && beats[last].b.choice && spoken[lastEnd] === log.at(-1)) story.choice = beats[last].b.choice;
  }
  if (next >= beats.length || next < 0) { story.finished = true; story.nextAt = null; story.episode = episodes.length - 1; }
  else { story.episode = beats[next].e; story.beat = beats[next].i; }
  return story;
}

// 진행도가 있으면 그대로, 없으면 이력 유무로 신규 방문과 이어하기를 가른다.
// history는 필요할 때만 부른다: 단톡 메시지 [{sender,text,created_at}] (오래된 순).
export function ensureStory(story, now, history = () => []) {
  if (validStory(story)) return story;
  const log = history() || [];
  const restored = log.length ? restoreStory(now, log) : createStory(now);
  // 구버전에서 이미 인사한 세션은 일부 환영 대사가 우연히 같아도 새 소개를 반복하지 않는다.
  if (log.length && story?.version !== undefined && story.version !== STORY_VERSION && restored.episode === 0) {
    Object.assign(restored, { episode:1, visibleEpisode:1, beat:0, line:0, choice:null, greeted:true });
  }
  return restored;
}

export function storyView(story, now = Date.now()) {
  const ep=episodes[story?.visibleEpisode ?? story?.episode] || episodes[0];
  return { id:ep.id, title:ep.title, topic:ep.title, cast:ep.cast, day:story ? Math.max(1,Math.floor((now-story.startedAt)/86400000)+1) : 1 };
}
export function storyContext(story, cast, attention = {}) {
  return { situation:storyView(story).topic,
    premise:roomPremise,
    relationships:socialLinks.filter(link=>link.members.some(id=>cast.includes(id))),
    witnessed_memories:story?.memories || [], player_choices:story?.choices || {}, attention,
    rule:'소모임 참석 기록과 실제 공개된 대화만 안다. 직업으로 공동 작업이나 만남의 과거를 만들지 않는다. 기본은 밥·일상·가벼운 장난이다. 연애 얘기도 답장이나 데이트 취향처럼 편하게 나누고 관계 분석이나 심오한 질문으로 키우지 않는다. 유저가 먼저 진지한 고민을 꺼내면 그때 그 말에 맞춰 듣는다. 단톡 대화의 중심은 유저다. 자기들끼리 짧게 얘기한 뒤 한 명이 유저를 불러 취향이나 근황을 묻는다. 유저의 실제 답을 먼저 받아서 이어가며 한 번에 여러 명이 질문하거나 사용자 대신 답하지 않는다. 답하지 않아도 재촉하지 않는다. 유저가 가치관을 밝히면 각자의 기존 취향과 맞는 구체적인 지점을 기억한다. 침묵은 기다리고 화제 전환은 따른다. 고정 썸이나 유저의 답변·감정을 미리 만들지 않는다.' };
}
// 다음에 나올 준비된 대사가 앞 대사 뒤 얼마 만에 도착하는지(pacing.js의 pace)를 구한다.
// 같은 진행 위치에서는 항상 같은 값이라 도착 시각과 입력 중 구간이 서로 어긋나지 않는다.
export function storyPace(state, nickname = '') {
  const b=episodes[state?.episode]?.beats[state?.beat], line=b?.lines[state?.line];
  if(!line || state.finished) return null;
  const prev=state.line>0 ? b.lines[state.line-1] : null;
  let shortRun=0;
  for(let i=state.line-1;i>=0 && isShort(b.lines[i][1]);i--) shortRun++;
  const p = pace({ text:renderStoryText(line[1],nickname), speaker:line[0],
    prevText:prev ? renderStoryText(prev[1],nickname) : '', prevSpeaker:prev ? prev[0] : null, shortRun,
    askedUser:Boolean(prev) && asksUser(prev[1]), rand:seeded(`${state.startedAt}:${state.episode}:${state.beat}:${state.line}`) });
  if (state.episode === 0) {
    const total = Math.round(Math.max(WELCOME.gap[0], Math.min(WELCOME.gap[1], p.total * WELCOME.speed)));
    const read = Math.round(p.read * WELCOME.speed);
    const type = Math.min(Math.max(700, Math.round(p.type * WELCOME.speed)), total - Math.max(300, read));
    return { sender:line[0], read, think:total-read-type, type, wait:0, total };
  }
  return { sender:line[0], ...p };
}
// 다음 준비된 대사의 입력 중 구간 { sender, from, until }. 도착 일정에서 추정한 연출이며 대사 내용은 담지 않는다.
export function storyTyping(state, nickname = '') {
  if(!state || state.finished || !Number.isFinite(state.nextAt)) return null;
  const p=storyPace(state,nickname); if(!p) return null;
  const from=Math.max(state.nextAt-p.type, Number.isFinite(state.pacedAt) ? state.pacedAt+300 : -Infinity);
  return { sender:p.sender, from, until:state.nextAt };
}
// ── 보는 중(presence) ───────────────────────────────────────────────────────
// 자동 단톡은 사용자가 단톡 화면을 보고 있는 동안에만 진행한다. 화면(탭)마다 '보는 중' 신호를 주기적으로 보내고,
// 진행도 안의 watch = { [viewer]: { at, n, left? } }에 탭별로 남긴다.
//   at    그 탭의 마지막 신호 시각          n  탭이 매기는 순번(늦게 도착한 이전 신호를 걸러낸다)
//   left  그 탭이 떠났다고 알린 뒤의 표시(같은 탭의 더 늦은 순번만 다시 들어올 수 있다)
// seenAt은 누군가 마지막으로 보고 있던 시각이다. 그 뒤로 아무도 보지 않은 시간은 진행 시간으로 치지 않는다.
// 이 항목들이 없는 이전 저장분도 그대로 유효하다(validStory는 이 값들을 요구하지 않는다).
const VIEWER = /^[a-zA-Z0-9_-]{8,40}$/;
export function parseWatch(value) {
  const n = Number(value?.n);
  return value && typeof value.viewer === 'string' && VIEWER.test(value.viewer) && Number.isSafeInteger(n) && n > 0 ? { viewer:value.viewer, n } : null;
}
const liveLease = (lease, now) => Boolean(lease) && !lease.left && Number.isFinite(lease.at) && now - lease.at <= WATCH.ttl;
export const isWatched = (story, now) => Object.values(story?.watch || {}).some(lease => liveLease(lease, now));
// 다른 탭의 기록 중 아직 의미 있는 것만 남긴다(이 탭의 자리는 호출한 쪽이 새로 채운다).
function keptWatch(watch, now, viewer) {
  const rows = Object.entries(watch && typeof watch === 'object' ? watch : {})
    .filter(([id, l]) => id !== viewer && l && Number.isFinite(l.at) && Number.isFinite(l.n) && now - l.at <= WATCH.keep)
    .sort((a, b) => b[1].at - a[1].at).slice(0, WATCH.viewers - 1);
  return Object.fromEntries(rows);
}
// 입장 뒤 첫 말풍선까지: 방을 훑어볼 여백 + 그 대사의 머뭇거림·입력 시간.
function enterLead(state, now, nickname) {
  const p = storyPace(state, nickname);
  if (!p) return WATCH.lead[0];
  const gap = WATCH.enter[0] + seeded(`enter:${now}:${state.episode}:${state.beat}:${state.line}`)() * (WATCH.enter[1] - WATCH.enter[0]);
  return Math.round(Math.max(WATCH.lead[0], Math.min(WATCH.lead[1], gap + p.think + p.type)));
}
// '보는 중' 신호 한 건을 반영한다. { state, stale, advance }
//   stale    같은 탭의 더 새로운 신호(또는 퇴장)가 이미 처리됐다. 아무것도 바꾸지 않는다.
//   advance  이 탭이 직전 신호부터 계속 보고 있었다. 이때만 다음 대사를 도착시킬 수 있다.
// 방에 (다시) 들어온 신호는 대사를 도착시키지 않고, 지금부터 여백을 두고 이어지도록 다음 도착 시각만 다시 잡는다.
export function touchWatch(current, now, nickname, viewer, n) {
  const mine = current.watch?.[viewer];
  if (mine && n <= mine.n) return { state:current, stale:true, advance:false };
  const state = structuredClone(current), watch = keptWatch(state.watch, now, viewer);
  const advance = liveLease(mine, now), watched = Object.values(watch).some(lease => liveLease(lease, now));
  if (!advance && !state.finished) {
    const lead = enterLead(state, now, nickname);
    let nextAt;
    if (watched) nextAt = Math.max(state.nextAt, now + lead); // 다른 탭이 보고 있었다: 흐름은 그대로, 방금 들어온 화면에 한꺼번에 뜨지 않게만 한다.
    else {
      // 아무도 보지 않던 시간은 건너뛴다. 떠날 때 남아 있던 대기만 이어받고, 최소한 입장 여백은 둔다.
      const frozen = Number.isFinite(state.seenAt) ? Math.min(state.seenAt, now) : now;
      nextAt = now + Math.max(lead, Math.min(WATCH.resumeMax, Math.max(0, state.nextAt - frozen)));
    }
    if (nextAt !== state.nextAt) { state.nextAt = nextAt; state.pacedAt = now; }
  }
  watch[viewer] = { at:now, n };
  state.watch = watch; state.seenAt = now;
  return { state, stale:false, advance };
}
// 같은 신호(n)로 보고 있던 시간을 이어 준다. 답장을 생성하는 동안 방을 보고 있었던 경우에 쓴다. 대사는 진행하지 않는다.
export function renewWatch(current, now, viewer, n) {
  const mine = current?.watch?.[viewer];
  if (!mine || mine.left || mine.n !== n) return current;
  const state = structuredClone(current);
  state.watch[viewer] = { at:now, n }; state.seenAt = now;
  return state;
}
// 탭이 단톡 화면을 떠났다. 다른 탭의 기록은 건드리지 않는다. 바뀐 것이 없으면 null.
export function leaveWatch(current, now, viewer, n) {
  if (!current || typeof current !== 'object') return null;
  const mine = current.watch?.[viewer];
  if (mine && n <= mine.n) return null;
  const state = structuredClone(current), watch = keptWatch(state.watch, now, viewer);
  if (liveLease(mine, now)) state.seenAt = now; // 방금까지 보고 있었다.
  watch[viewer] = { at:now, n, left:true };
  state.watch = watch;
  return state;
}

// recent: 최근 단톡 메시지 [{ id, sender, text }] (오래된 순). 답장으로 이을 실제 메시지를 여기서 찾는다.
export function advanceStory(current, now, nickname, { busyUntil = 0, pending = false, recent = null } = {}) {
  const state=structuredClone(current);
  if(state.finished || pending) return {state,messages:[]};
  if(busyUntil>now) {state.nextAt=Math.max(state.nextAt,busyUntil+QUIET.afterReply);return {state,messages:[]};}
  if(state.nextAt>now) return {state,messages:[]};
  if(now-state.nextAt>QUIET.resumeGrace) {
    // 오래 자리를 비웠다 돌아온 경우: 밀린 대사를 재접속 순간에 던지지 않고, 지금부터 쓰는 것처럼 잠깐 뒤에 잇는다.
    const p=storyPace(state,nickname);
    state.pacedAt=now;state.nextAt=now+Math.max(1500,Math.min(8000,p.think+p.type));
    return {state,messages:[]};
  }
  const ep=episodes[state.episode], b=ep.beats[state.beat], [sender,text,link]=b.lines[state.line];
  let body=text, replyTo=null;
  if(link) {
    // 대상 대사가 실제로 저장돼 있고 그 뒤에 사용자가 말하지 않았을 때만 그 메시지 ID로 답장을 잇는다.
    const target=b.lines[link.re], log=Array.isArray(recent) ? recent : [];
    const possible=[target[1],target[2]?.alt].filter(Boolean).map(value=>renderStoryText(value,nickname));
    for(let i=log.length-1;i>=0 && log[i].sender!=='user';i--) if(log[i].sender===target[0] && possible.includes(log[i].text) && log[i].id) {replyTo=log[i].id;break;}
    if(!replyTo) body=link.alt || text;
  }
  state.visibleEpisode=state.episode;
  if(state.line===0)state.choice=null;
  const at=now; // Resume at a natural pace even after a long offline period: no backlog dump.
  const messages=[{sender,text:renderStoryText(body,nickname),at,reply_to:replyTo}];
  if(state.episode===0 && state.beat===0) state.greeted=true;
  state.line++;state.pacedAt=now;
  if(state.line<b.lines.length) {
    // 대사 길이·화자·맥락에 따른 간격: 읽고, 머뭇거리고, 입력하는 시간.
    state.nextAt=now+storyPace(state,nickname).total;
  } else {
    if(b.memory) state.memories=[...state.memories,b.memory].slice(-12);
    state.choice=b.choice || null;state.line=0;state.beat++;
    // 묶음 사이는 읽고 끼어들 여백. 사용자에게 묻고 끝났다면 답할 시간을 충분히 둔다.
    const questionPause = state.episode === 0 ? WELCOME.questionPause : QUIET.beatQuestion;
    state.nextAt=now+Math.max(b.pause,asksUser(text) ? questionPause : 0);
    if(state.beat>=ep.beats.length) {
      state.beat=0;
      if(state.episode===episodes.length-1) {state.finished=true;state.nextAt=null;}
      else state.episode++;
    }
  }
  return {state,messages};
}

export function interruptStory(current, now, text) {
  const state=structuredClone(current);
  // 가치관·경험 답변은 정답 선택지로 처리하지 않고 AI가 실제 의미에 답한다.
  let reply=null, attentionTarget=null;
  if(!reply && !state.welcomeReply && state.episode===0 && /^(?:(?:다들|모두)\s*)?(?:안녕(?:하세요)?|반가워(?:요)?|하이|잘\s?부탁해(?:요)?)[!~.ㅋㅎ\s]*$/.test(text)) {
    reply=[['joy','안녕ㅋㅋ'],['dan','지금 뭐 하고 있어?']];state.greeted=true;state.welcomeReply=true;
  }
  // Abandon only the rest of the current conversational beat, not the entire episode.
  // A new beat starts with its own subject; a dangling punchline never follows the user's unrelated turn.
  if(state.line>0 || reply && state.episode===0 && state.beat===0) {
    state.line=0;state.beat++;
    if(state.beat>=episodes[state.episode].beats.length){state.beat=0;if(state.episode<episodes.length-1)state.episode++;else state.finished=true;}
  }
  if(!state.finished) {state.nextAt=now+QUIET.afterUser;state.pacedAt=now;}
  return {state,reply,attentionTarget};
}
export function attentionLevel(relation) {
  if((relation?.familiarity || 0)>=4 && relation.interest>=7) return '서로 취향을 알아가며 더 말을 걸고 싶은 단계. 실제 공개된 유저 말에서만 세부사항을 기억한다.';
  if((relation?.familiarity || 0)>=2 && relation.interest>=3) return '몇 번 말이 통한 새 친구. 가벼운 호기심과 장난이 늘어날 수 있다.';
  return '아직 알아가는 새 친구. 환영하되 연애 감정이나 친밀한 과거를 만들지 않는다.';
}
