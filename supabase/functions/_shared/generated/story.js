// 자동 생성 파일 — scripts/sync-functions.mjs 가 만든다. 직접 고치지 말 것.
// Authored fiction. Only delivered lines and completed public conversations enter memory.
// 대사 톤만 수정하며 에피소드·묶음·줄 수를 유지해 저장된 진행 위치를 그대로 잇는다.
export const STORY_VERSION = 2;
import { pace, seeded, asksUser, isShort, QUIET, WATCH, WELCOME } from './pacing.js';
const beat = (lines, pause = 8000, memory = null) => ({ lines, pause, memory, choice:null });
// 대사는 [인물, 문장] 또는 [인물, 문장, { re, alt }].
//   re   같은 묶음에서 먼저 나온 대사의 순번. 도착할 때 그 대사가 실제로 저장된 메시지를 찾아 답장으로 잇는다.
//        순번은 대본 안의 표시일 뿐 메시지 ID로 쓰지 않는다.
//   alt  저장된 대상 메시지를 찾지 못했을 때(답장 연결 불가) 대신 보내는, 상대 이름을 넣은 문장.
// 누구에게 하는 말인지 헷갈릴 때만 이름이나 답장을 붙인다. 모든 대사에 이름을 반복하지 않는다.

// 익명 단톡에서 열린 소모임의 참석 기록만 공유된 배경이다. 고정 썸·공동 직업 이력은 없다.
export const meetups = [
  { id:'coffee', members:['joy','dongdong','dan'], description:'첫 카페 소모임에서 얼굴을 본 사이. 다른 참석자나 구체적인 사건은 미정.' },
  { id:'dinner', members:['hoi','loop','jadu','dan'], description:'저녁 식사 소모임에서 얼굴을 본 사이. 직장이나 학교에서 만난 관계는 아니다.' },
  { id:'weekend', members:['momo','cell','joy'], description:'주말 카페 소모임에서 얼굴을 본 사이. 함께 촬영하거나 음악 작업을 한 과거는 없다.' },
];
export const socialLinks = meetups.map(m => ({members:m.members, dynamic:m.description}));
export const roomPremise = '각자 다른 일을 하며 익명 단톡에서 알게 된 성인들이다. 소모임은 몇 번 열렸고, 같은 모임 참석자끼리만 얼굴을 안다. 함께 참석한 기록이 없는 조합은 아직 직접 만난 적 없다. 수민·서아는 아직 소모임에 나오지 않았고 유저도 기존 소모임에 참석하지 않았다. 얼굴을 안다고 실명·직장·주소·사생활까지 아는 것은 아니다. 고정 커플이나 지정된 짝사랑 상대는 없다. 관심은 실제 주고받은 말에서 생긴다.';

export const episodes = [
  { id:'welcome', title:'닉네임은 익숙한데 얼굴은 아직', cast:['joy','dan','dongdong','momo'], beats:[
    beat([
      ['joy','어 {nickname} 들어왔다'],
      ['joy','안녕ㅋㅋ 나는 지민!'],
      ['dan','반가워, {nickname}. 편하게 끼어들어도 돼'],
      ['dongdong','나 다인ㅋㅋ'],
      ['joy','다인 인사만 보면 되게 얌전하지ㅋㅋ'],
      ['dongdong','처음부터 뭘해야되는데ㅋㅋ'],
    ],2500,'지민·다은·다인이 유저에게 처음 인사했다.'),
    beat([
      ['momo','{nickname} 안녕ㅋㅋ 나 서연'],
      ['momo','여기 다 실제로 아는 사이처럼 보이지'],
      ['dan','소모 몇 번 했는데 다 같이 나온 적은 없어'],
      ['joy','다인이랑 다은은 그때 카페에서 봤고'],
      ['dongdong','서연은 난 아직 못봣어'],
      ['momo','그러니까ㅋㅋ 채팅은 많이 했는데'],
    ],3000,'일부 인물은 소모임에서 만났지만 다인과 서연은 아직 직접 만난 적 없다.'),
    beat([
      ['joy','근데 닉네임만 아는데도 말투 보면 누군지 알겠더라'],
      ['dongdong','지민 너는 웃는소리가 너무커'],
      ['joy','채팅인데 뭔 소리야ㅋㅋ'],
      ['dan','{nickname}, 소개는 천천히 해도 돼ㅋㅋ'],
      ['momo','{nickname}는 들어오기 전에 무슨 얘기 하나 보고 있었어?'],
    ],12000),
  ] },
  { id:'love-and-action', title:'메뉴만 고르다 점심 끝나겠어', cast:['momo','cell','jadu','loop'], beats:[
    beat([
      ['jadu','점심 뭐 먹지. 배달앱만 십 분째 보고 있어'],
      ['loop','난 사진보다가 더 배고파짐'],
      ['momo','나도ㅋㅋ 결국 맨날 먹던 거 시켜'],
      ['cell','그럴 거면 십 분은 왜 쓴 거야'],
      ['momo','다른 것도 구경은 해야지ㅋㅋ'],
    ],7000,'유리는 점심 메뉴를 고르며 배달앱을 보고 있었고 서연은 결국 늘 먹던 것을 시킨다고 했다.'),
    beat([
      ['cell','난 먹고 싶은 거 없으면 덮밥'],
      ['jadu','난 국물 있는 거. 날 추우니까'],
      ['loop','나 떡볶이 담앗다가 최소주문 못채워서 나옴'],
      ['momo','ㅋㅋ 배달비까지 보면 갑자기 집에 뭐 있나 찾게 돼'],
    ],8500,'채은은 덮밥, 유리는 국물 있는 음식을 골랐고 서연과 유나는 배달비 이야기를 나눴다.'),
    beat([
      ['jadu','집에 계란은 있는데 밥이 없어'],
      ['cell','유리야 그럼 계란부터 먹어ㅋㅋ', {re:0,alt:'유리야 그럼 계란부터 먹어ㅋㅋ'}],
      ['loop','나도 냉장고 한번 열어봐야겟다'],
      ['momo','{nickname}는 밥 먹었어? 메뉴 좀 빌리자ㅋㅋ'],
    ],20000),
  ] },
  { id:'familiar-love', title:'같이 영상 보다가 딴 길로 샘', cast:['musique','joy','dan','seori'], beats:[
    beat([
      ['joy','웃긴 거 하나 보려다가 삼십 분 날림'],
      ['musique','뭐 봤는데'],
      ['joy','다시 찾으려니까 안 보여ㅋㅋ'],
      ['dan','저장 안 했어?'],
      ['joy','웃느라 그걸 못 했지'],
    ],7500),
    beat([
      ['seori','나는 보다가 잠들었어.'],
      ['musique','나도. 폰 떨어뜨리고 깸'],
      ['joy','근데 같이 있는데 계속 각자 폰만 보면 서운하지 않아?'],
      ['dan','웃긴 거 있으면 옆에 보여주면 되지ㅋㅋ'],
      ['seori','계속 폰만 보는 건 다른 얘기지.', {re:2,alt:'지민 말대로 계속 폰만 보는 건 다른 얘기지.'}],
    ],8500,'서아와 수민은 영상을 보다 잠든 이야기를 했고, 지민은 같이 있을 때 각자 폰만 보는 건 서운하다고 했다.'),
    beat([
      ['musique','옆에서 웃는데 안 보여주면 궁금하긴 해'],
      ['joy','맞아 혼자 보지 말고 같이 웃자고ㅋㅋ'],
      ['dan','{nickname}는 짧은 영상 보기 시작하면 멈출 수 있어?'],
    ],20000),
  ] },
  { id:'contact-and-space', title:'답장은 빠른데 오타가 많음', cast:['hoi','dongdong','loop','seori'], beats:[
    beat([
      ['loop','답장 늦게 해야지 해놓고 알림 뜨면 바로 누름'],
      ['dongdong','오면 그냥 보내면되지ㅋㅋ'],
      ['loop','쓰다가 지우는거 보일까봐 괜히 급해짐'],
      ['hoi','그래서 오타가 그렇게 많아?'],
      ['loop','맞아 보내고나서 읽어ㅋㅋ'],
    ],8000),
    beat([
      ['seori','나는 무음이라 늦게 볼 때 있어.'],
      ['dongdong','나도 수업끝나야 봐ㅋㅋ'],
      ['hoi','나도 일할 때는 못 보고. 쉬면 몰아서 읽어'],
      ['loop','난 알림 없나 봣다가 배터리만 확인함'],
      ['seori','충전이나 해놔.'],
    ],8500,'서아는 무음 설정 때문에, 다인과 지우는 일하는 동안 답장이 늦을 수 있다고 했다. 유나는 알림을 자주 확인한다고 했다.'),
    beat([
      ['dongdong','{nickname}는 답장 바로 하는편이야? 난 보다가 까먹을때도 잇어'],
      ['hoi','생각날 때 답하면 되지ㅋㅋ'],
    ],20000),
  ] },
  { id:'past-love', title:'노래 하나에 빨래가 밀림', cast:['joy','jadu','dan','momo'], beats:[
    beat([
      ['joy','노래 한 곡만 듣고 빨래 널랬는데 계속 듣는 중'],
      ['jadu','그럼 빨래는 언제 널어ㅋㅋ'],
      ['momo','일단 일어나면서 들어ㅋㅋ'],
      ['joy','지금 제일 좋은 부분이라 못 일어나'],
    ],8500,'지민은 노래를 듣다가 빨래 널기를 미루고 있었고 유리와 서연이 장난스럽게 재촉했다.'),
    beat([
      ['dan','빨래 널면서 들으면 안 돼?ㅋㅋ'],
      ['jadu','한 곡만 더가 제일 안 끝나'],
      ['momo','나도ㅋㅋ 노래 고르다가 할 일 까먹어'],
      ['joy','이제 일어남. 이어폰 끼고 가면 되네'],
    ],8500),
    beat([
      ['dan','{nickname}는 요즘 뭐 자주 들어?'],
      ['jadu','추천 받으면 나도 틀어놓고 일하려고ㅋㅋ'],
    ],22000),
  ] },
  { id:'different-values', title:'입맛 다르면 두 개 시키면 되지', cast:['cell','musique','dongdong','momo'], beats:[
    beat([
      ['cell','매운 거 먹고 싶은데 또 못 먹겠어'],
      ['musique','얼마나 매운데'],
      ['cell','먹으면 맛있는데 다음 입이 무서운 정도'],
      ['dongdong','그럼 덜맵게 시켜ㅋㅋ'],
      ['momo','꼭 주문할 때는 할 수 있을 것 같더라'],
    ],8000),
    beat([
      ['musique','난 안 매운 걸로 따로 먹을래'],
      ['cell','같이 시키면 내 거 한 입 줄게'],
      ['dongdong','나는 한입이라더니 많이먹는 사람 조심해야돼'],
      ['momo','다인 얘기야?ㅋㅋ'],
    ],8500,'수민은 안 매운 음식을 따로 먹겠다고 했고 채은은 나눠 먹자고 했다. 다인은 한 입만 먹겠다는 말로 장난을 쳤다.'),
    beat([
      ['cell','{nickname}는 매운 거 잘 먹어? 난 맵찔이까진 아닌데'],
      ['musique','채은 아까 다음 입이 무섭다며'],
    ],22000),
  ] },
  { id:'after-an-argument', title:'나가기 직전에 옷 갈아입는 사람', cast:['dan','hoi','loop','jadu'], beats:[
    beat([
      ['loop','옷 다입엇는데 다시 갈아입고싶어'],
      ['jadu','왜? 불편해?'],
      ['hoi','밖에 춥대. 따뜻하게 입어'],
      ['jadu','안에 하나 더 입으면 되지ㅋㅋ'],
    ],8000),
    beat([
      ['dan','나도 나가기 직전에 꼭 갈아입어'],
      ['loop','난 그러다 지각해ㅋㅋ 옷만 세벌 입고'],
      ['hoi','오늘은 그냥 따뜻한 거 입고 나가'],
      ['jadu','근데 입던 게 침대 위에 쌓여 있어'],
    ],8500,'유나는 외출 직전 옷을 다시 고르고 있었고 다은도 비슷하다고 했다. 지우는 따뜻하게 입으라고 했다.'),
    beat([
      ['dan','{nickname}는 나갈 준비 빨리 하는 편이야?'],
      ['loop','난 준비는 빠른데 옷고르다 늦어ㅋㅋ'],
    ],20000),
  ] },
  { id:'next-love', title:'데이트 코스보다 중요한 빵집', cast:['seori','momo','jadu','joy'], beats:[
    beat([
      ['jadu','데이트하면 밥집 먼저 골라 카페 먼저 골라?'],
      ['joy','난 일단 밥ㅋㅋ'],
      ['momo','카페 디저트 보고 밥 조절해야지'],
      ['joy','그럼 밥을 조금 먹어?'],
      ['seori','아니. 빵을 포장해.'],
    ],8000),
    beat([
      ['momo','난 걷다가 빵집 있으면 꼭 들어가'],
      ['jadu','나도. 배불러도 구경은 해'],
      ['joy','서아는 무슨 빵 사?'],
      ['seori','소금빵. 따뜻하면 두 개.'],
      ['joy','하나는 걸어가면서?'],
      ['seori','응. 집에 갈 때 하나 남아야지.'],
    ],9000,'서연과 유리는 빵집 구경을 좋아하고 서아는 따뜻한 소금빵을 두 개 사서 하나는 집에 가져간다고 했다.'),
    beat([
      ['jadu','{nickname}는 빵 뭐 좋아해?'],
      ['momo','여기 지금 배부른 사람도 빵 얘기하는 중ㅋㅋ'],
    ],22000),
  ] },
  { id:'meeting-someone', title:'단톡에선 시끄러운데 만나면 조용함', cast:['musique','cell','hoi','dongdong','loop'], beats:[
    beat([
      ['musique','난 여기 아직 아무도 못 봤네'],
      ['dongdong','맞아 채팅에선 되게 오래 본거같은데'],
      ['cell','나도 다인은 아직 못 봤어'],
      ['dongdong','지민 통해서 본거같은 착각만ㅋㅋ'],
      ['hoi','다인은 채팅에서도 목소리 들리는 것 같아ㅋㅋ'],
    ],8000,'수민은 아직 소모임에 나오지 않았고 채은과 다인도 직접 만난 적 없음을 확인했다.'),
    beat([
      ['loop','난 만나면 처음 십분은 조용해'],
      ['musique','그다음엔?'],
      ['loop','그다음엔 원래대로ㅋㅋ'],
      ['cell','십 분만 조용한 거구나'],
      ['hoi','물 마시다 보면 금방 지나가ㅋㅋ'],
    ],8500),
    beat([
      ['hoi','{nickname}는 처음 보면 낯가려?'],
      ['dongdong','난 조용히 잇어야지 했다가 맨날 말많이함'],
      ['cell','다인은 그럴 것 같아ㅋㅋ'],
    ],22000),
  ] },
  { id:'courtship-pace', title:'썸 타면 티 나는 편?', cast:['momo','musique','dan','jadu','loop'], beats:[
    beat([
      ['loop','너네 좋아하는사람 생기면 티나?'],
      ['momo','난 말 자꾸 걸어ㅋㅋ 별 얘기도 아닌데'],
      ['musique','난 좀 지나야 알아'],
      ['dan','다른 사람은 이미 다 알 수도 있어ㅋㅋ'],
      ['momo','맞아 혼자만 비밀임'],
      ['jadu','나는 답장 쓰는 데 오래 걸려'],
    ],8500,'서연은 호감이 생기면 자꾸 말을 걸고, 수민은 자기 호감을 알아차리는 데 시간이 걸리며 유리는 답장을 쓰는 데 오래 걸린다고 했다.'),
    beat([
      ['momo','보낼까 말까 하다가 결국 뭐 해 보냄'],
      ['dan','뭐 하는지 궁금하면 보내면 되지ㅋㅋ'],
      ['loop','난 보내고나서 알림 기다려'],
      ['jadu','나도. 폰 내려놨다가 다시 봐'],
      ['musique','다들 바쁘네'],
      ['dan','{nickname}는 먼저 말 잘 걸어?'],
    ],22000,'서연과 유나는 메시지를 보내고 답장을 기다리는 이야기를 나눴다. 특정 상대나 교제 사실은 공개하지 않았다.'),
    beat([
      ['loop','썸이면 잘자 보내고 진짜 바로 자?'],
      ['jadu','졸리면 자긴 자ㅋㅋ'],
      ['momo','난 답 오면 한 번 더 얘기해'],
      ['jadu','그러다가 잠깨는거지'],
      ['musique','그러고 다음 날 커피 찾음ㅋㅋ'],
      ['loop','결국 수면시간만 줄어듦'],
      ['momo','{nickname}는 밤에 얘기하다 늦게 잔 적 있어?'],
    ],22000,'잠들기 전 답장 때문에 늦게 자거나 다음 날 커피를 찾는 이야기를 나눴다.'),
    beat([
      ['dan','답장할 말 고민하다가 그냥 ㅋㅋ 보낼 때도 있어'],
      ['musique','나는 할 말 없으면 나중에 보내'],
      ['jadu','나는 보냈다가 너무 짧나 싶고'],
      ['loop','거기다 ㅋ 하나 더붙여ㅋㅋ'],
      ['momo','ㅋㅋ랑 ㅋㅋㅋ는 좀 다르긴 해'],
      ['dan','난 웃긴 만큼 보내는데ㅋㅋ'],
    ],22000,'다은과 유리는 짧은 답장을 고민한다고 했고 수민은 할 말이 없으면 나중에 보낸다고 했다. 유나는 웃음 글자 수로 장난을 쳤다.'),
  ] },
];

export function renderStoryText(text, nickname) {
  const last=String(nickname).codePointAt(String(nickname).length-1);
  const final=last>=0xAC00 && last<=0xD7A3 && (last-0xAC00)%28!==0;
  for(const [a,b] of [['은','는'],['이','가'],['을','를'],['과','와']]) {
    text=text.replaceAll(`{nickname}${a}`,`${nickname}${final?a:b}`).replaceAll(`{nickname}${b}`,`${nickname}${final?a:b}`);
  }
  return text.replaceAll('{nickname}',nickname);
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
    // 답장 연결 대신 이름을 넣어 보낸 문장(alt)도 같은 대사로 본다.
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
    rule:'소모임 참석 기록과 실제 공개된 대화만 안다. 직업으로 공동 작업이나 만남의 과거를 만들지 않는다. 기본은 밥·일상·가벼운 장난이다. 연애 얘기도 답장이나 데이트 취향처럼 편하게 나누고 관계 분석이나 심오한 질문으로 키우지 않는다. 유저가 먼저 진지한 고민을 꺼내면 그때 그 말에 맞춰 듣는다. 다수 인물이 차례로 질문하거나 경험 공개를 강요하지 않는다. 유저가 가치관을 밝히면 각자의 기존 취향과 맞는 구체적인 지점을 기억한다. 침묵은 기다리고 화제 전환은 따른다. 고정 썸이나 유저의 답변·감정을 미리 만들지 않는다.' };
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
    const target=b.lines[link.re], want=renderStoryText(target[1],nickname), log=Array.isArray(recent) ? recent : [];
    for(let i=log.length-1;i>=0 && log[i].sender!=='user';i--) if(log[i].sender===target[0] && log[i].text===want && log[i].id) {replyTo=log[i].id;break;}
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
    reply=[['joy','{nickname} 안녕ㅋㅋ 기다렸어'],['dan','반가워. 여기서는 편하게 얘기해도 돼']];state.greeted=true;state.welcomeReply=true;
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
