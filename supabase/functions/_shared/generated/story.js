// 자동 생성 파일 — scripts/sync-functions.mjs 가 만든다. 직접 고치지 말 것.
// Authored fiction. Only delivered lines and completed public conversations enter memory.
export const STORY_VERSION = 2;
import { pace, seeded, asksUser, isShort, QUIET, WATCH } from './pacing.js';
const beat = (lines, pause = 24000, memory = null) => ({ lines, pause, memory, choice:null });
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
      ['joy','어 {nickname} 들어왔다'], ['joy','안녕ㅋㅋ 나는 지민!'],
      ['dan','반가워, {nickname}. 편하게 끼어들어도 돼'],
      ['dongdong','나 다인ㅋㅋ'], ['joy','다인 인사만 보면 되게 얌전하지ㅋㅋ'], ['dongdong','처음부터 뭘해야되는데ㅋㅋ'],
    ],16000,'지민·다은·다인이 유저에게 처음 인사했다.'),
    beat([
      ['momo','{nickname} 안녕ㅋㅋ 나 서연'], ['momo','여기 다 실제로 아는 사이처럼 보이지'],
      ['dan','소모 몇 번 했는데 다 같이 나온 적은 없어'], ['joy','다인이랑 다은은 그때 카페에서 봤고'],
      ['dongdong','서연은 난 아직 못봣어'], ['momo','그러니까ㅋㅋ 채팅은 많이 했는데'],
    ],20000,'일부 인물은 소모임에서 만났지만 다인과 서연은 아직 직접 만난 적 없다.'),
    beat([
      ['joy','근데 닉네임만 아는데도 말투 보면 누군지 알겠더라'], ['dongdong','지민 너는 웃는소리가 너무커'],
      ['joy','채팅인데 뭔 소리야ㅋㅋ'], ['dan','{nickname}, 우리는 지금 그냥 수다 중이었어. 소개 길게 안 해도 돼'],
      ['momo','{nickname}는 들어오기 전에 무슨 얘기 하나 보고 있었어?'],
    ],80000),
  ] },
  { id:'love-and-action', title:'좋아하는데 잘해주지 못할 수도 있나', cast:['momo','cell','jadu','loop'], beats:[
    beat([
      ['jadu','좋아하긴 하는데 잘해줄 자신은 없다는 말 있잖아'], ['loop','난 그말 들으면 일단 짜증날듯'],
      ['momo','좋아하는 거랑 잘 사귀는 건 다를 수는 있지'], ['cell','근데 그 말을 듣는 쪽은 뭘 해야 해?'],
      ['momo','기다려주라는 뜻이면 나도 싫어. 그냥 자기가 못 하겠다는 말일 수도 있고'],
    ],22000,'유리는 좋아하는 감정과 잘해주는 행동이 다를 수 있는지 화두를 꺼냈다. 특정 인물의 연애 경험은 아니다.'),
    beat([
      ['cell','나는 마음이 있다는 걸 계속 설명해야 하는 관계는 못 하겠어. 행동이 너무 다르면'],
      ['jadu','잘해주는데 마음은 없는 건 또 싫잖아'], ['loop','둘중하나만 주는 가게야 여기?'],
      ['momo','ㅋㅋ 둘 다 필요한데 뭐가 없을 때 더 못 버티냐는 거지'],
    ],26000,'채은은 말과 행동이 계속 다른 관계는 어렵다고 했고 유리는 행동만 있고 마음이 없는 관계도 원치 않는다고 했다.'),
    beat([
      ['jadu','나는 좋아한다는 말 들으면 못해준 것도 자꾸 사정이 있었겠지 하게 돼'],
      ['cell','사정이 있는 거랑 네가 계속 참아야 하는 건 다른데',{re:0,alt:'유리야 사정이 있는 거랑 네가 계속 참아야 하는 건 다른데'}], ['loop','유리한테 하는 말인데 나도 좀 찔림'],
      ['momo','{nickname}는 어때? 좋아하는 마음이 확실하면 좀 기다릴 수 있는 편이야?'],
    ],95000),
  ] },
  { id:'familiar-love', title:'설레지 않는 날에도 사랑일까', cast:['musique','joy','dan','seori'], beats:[
    beat([
      ['joy','난 좋아하면 별말 아닌 것도 웃기던데'], ['musique','안 웃기기 시작하면?'], ['joy','그러면 좀 큰일인데ㅋㅋ'],
      ['dan','매번 재밌어야 하는 것도 힘들겠다'], ['joy','그 사람 앞에서 내가 재밌어야 할까 봐 더 힘들 수도'],
    ],23000),
    beat([
      ['seori','말 없어도 안 불편하면 좋겠어.'], ['musique','나도. 각자 딴 거 해도 되고'],
      ['joy','근데 같이 있는데 계속 각자 폰만 보면 서운하지 않아?'],
      ['dan','가끔 눈 마주치고 뭐 보냐고 물어보면 괜찮을 것 같은데'], ['seori','계속 폰만 보는 건 다른 얘기지.',{re:2,alt:'지민 말대로 계속 폰만 보는 건 다른 얘기지.'}],
    ],26000,'서아와 수민은 침묵과 각자 보내는 시간도 편한 관계를 이야기했고 지민은 무관심하게 느껴질 수도 있다고 했다.'),
    beat([
      ['musique','편한 거랑 관심 없는 건 다르니까'], ['joy','그래서 헷갈려. 익숙해진 건지 마음이 없어진 건지'],
      ['dan','{nickname}는 같이 있을 때 어떤 순간에 아직 나 좋아하는구나 싶어?'],
    ],95000),
  ] },
  { id:'contact-and-space', title:'연락이 적으면 마음도 적은 걸까', cast:['hoi','dongdong','loop','seori'], beats:[
    beat([
      ['loop','좋아하는 사람 답장 늦으면 나도 늦게 해야지 하다가 못함'], ['dongdong','오면 그냥 보내면되지ㅋㅋ'],
      ['loop','나만 기다린거 같아서 괜히'], ['hoi','답장 빨리 한다고 지는 건 아니잖아'],
      ['loop','그건 맞지 근데 나만 계속 기다리는건 싫어'],
    ],24000),
    beat([
      ['seori','나는 혼자 있는 시간도 필요해. 사귀어도.'], ['dongdong','나도 내꺼 하다가 얘기할거 생기면 보내는게 좋아'],
      ['hoi','못 볼 때 미리 말해주면 난 괜찮아. 계속 확인하진 않아도'],
      ['loop','일일보고 해달라는게 아니라 나 잊었나 싶지만 않으면 돼'], ['seori','그건 알 것 같아.'],
    ],26000,'연락 빈도와 관심은 같지 않을 수 있으며 혼자 있는 시간과 안심할 수 있는 연락에 각자 다른 비중을 뒀다.'),
    beat([
      ['dongdong','{nickname}는 연락 자주 하는게 좋아 아니면 각자 할일 하다가 몰아서 얘기하는거?'],
      ['hoi','꼭 둘 중 하나일 필요는 없고. 네가 편한 정도가 있을 테니까'],
    ],95000),
  ] },
  { id:'past-love', title:'좋았던 기억이 남으면 아직 좋아하는 걸까', cast:['joy','jadu','dan','momo'], beats:[
    beat([
      ['joy','헤어지고 나서도 좋은 기억은 좋았다고 해도 되는 거겠지'], ['jadu','그럼. 끝이 안 좋으면 좋았던 것도 취소해야 해?'],
      ['momo','그 사람 다시 만나고 싶은 거랑 그때가 좋았던 건 다르지'], ['joy','주변에서 좋게 말하면 아직 못 잊었냐고 해서'],
    ],26000,'이별 후 새로운 사람을 만나고 싶어 방에 들어온 지민이 좋은 기억을 말하는 것과 재회를 원하는 건 다른지 물었다. 전 연인 신원과 이별 사유는 공개하지 않았다.'),
    beat([
      ['dan','좋았던 건 남겨도 되는데 지금 만나는 사람이 계속 비교당하면 힘들겠지'],
      ['jadu','다음엔 이러지 말아야지 하는 것도 결국 전에 겪어서 아는 거잖아'],
      ['momo','응. 근데 새 사람이 전 사람이랑 다르다는 것도 봐야 하고'], ['joy','아 그건 맞아. 혼자 미리 겁먹는 거'],
    ],26000),
    beat([
      ['dan','{nickname}는 예전에 만난 사람이든 그냥 좋아했던 사람이든, 그 뒤로 생각이 달라진 게 있어?'],
      ['jadu','누구였는지나 무슨 일이었는지는 안 말해도 돼. 이제 이런 건 중요하다 싶은 거'],
    ],100000),
  ] },
  { id:'different-values', title:'좋아하는데 안 맞으면 어디까지 맞출까', cast:['cell','musique','dongdong','momo'], beats:[
    beat([
      ['cell','나는 생각이 다른 사람이 재밌어. 근데 사귀면 어떨지는 또 모르겠어'],
      ['musique','뭐가 다른데'], ['cell','예를 들면 나는 얘기해서 풀고 싶은데 상대는 그냥 넘어가고 싶어 하는 거'],
      ['dongdong','그건 취향 다른거보다 훨씬 힘들거같은데'], ['momo','먹는 거 다른 거랑 서운할 때 하는 행동 다른 건 다르지'],
    ],24000),
    beat([
      ['musique','좋아하는 게 달라도 무시만 안 하면 돼. 같이 좋아하라고는 안 하니까'],
      ['cell','나는 이유 듣는 건 좋아해. 나랑 다르다고 틀린 건 아니고'],
      ['dongdong','근데 나보고 바꾸라고만 하면 안만날래'], ['momo','맞춰보는 건 할 수 있는데 내가 다 없어지면 좀'],
    ],26000,'수민은 취향을 존중하는 태도, 채은은 다른 의견의 이유, 다인은 일방적으로 바꾸라는 요구를 이야기했다.'),
    beat([
      ['cell','{nickname}는 다른 건 맞춰도 이것만큼은 안 된다 싶은 게 있어?'],
      ['musique','아직 생각 안 해봤어도 되고. 막상 만나봐야 알기도 하니까'],
    ],100000),
  ] },
  { id:'after-an-argument', title:'서운할 때 바로 말하는 사람과 시간이 필요한 사람', cast:['dan','hoi','loop','jadu'], beats:[
    beat([
      ['loop','난 싸우면 잠은 자고 다시 얘기하고싶어'], ['jadu','나는 그러면 밤새 신경 쓰일 것 같아'],
      ['hoi','내일 얘기하자고 말은 하고 자면?'], ['jadu','그럼 좀 낫지. 그냥 답이 없어지면 끝난 건가 싶을 것 같고'],
    ],24000),
    beat([
      ['dan','나는 바로 풀고 싶은데 상대는 아직 화났을 수도 있으니까'], ['loop','맞아 나 말하다가 더 이상하게 말할때 잇어'],
      ['hoi','시간 필요하다는 말은 해주는 게 좋겠다. 얼마쯤 있다 얘기할지도'],
      ['jadu','나도 기다리면서 계속 답 보내라고 하는 건 안 해야겠네'],
    ],26000,'갈등 뒤 대화를 미루는 것과 설명 없이 연락을 끊는 것을 구분하고 서로 기다릴 수 있는 약속을 이야기했다.'),
    beat([
      ['dan','{nickname}는 서운하면 그때 말이 나오는 편이야, 좀 정리하고 말하는 편이야?'],
      ['loop','말하다가 나중에 아 그말은 하지말걸 하는건 나만 그러는거 아니지ㅋㅋ'],
    ],95000),
  ] },
  { id:'next-love', title:'다음에 누군가를 좋아하게 된다면', cast:['seori','momo','jadu','joy'], beats:[
    beat([
      ['jadu','다음엔 어떤 사람 만나고 싶냐고 하면 조건은 잘 모르겠어'], ['joy','난 말 잘 통하는 사람'],
      ['momo','잘 통한다는 것도 사람마다 다르잖아'], ['joy','내가 말 고르고 있지 않아도 되는 사람? 웃기려고 애쓰는 거 말고'],
      ['seori','그건 좋네.'],
    ],24000),
    beat([
      ['momo','나는 별일 아닌 걸 서로 얘기하게 되는 사람이 좋아. 오늘 뭐 먹었는지 같은 거'],
      ['jadu','난 그런 거 기억해주면 좋더라'], ['joy','서아는?'], ['seori','내가 말할 때까지 기다려주는 사람. 대신 관심은 있었으면 좋겠어.'],
      ['joy','기다리기만 하고 관심 없으면 안 되고'], ['seori','응. 그건 다르니까.'],
    ],27000,'서연은 담백한 일상 교류, 유리는 작은 일상을 기억하는 다정함, 서아는 자기 속도를 존중하면서 관심을 보이는 태도를 이야기했다.'),
    beat([
      ['jadu','{nickname}는 앞으로 누군가 만나면 어떤 사이였으면 좋겠어?'],
      ['momo','이상형 말고 네가 어떻게 지내고 싶은지. 아까 얘기랑 이어져도 되고'],
    ],100000),
  ] },
  { id:'meeting-someone', title:'채팅으로 알던 사람을 만나고 싶어지는 때', cast:['musique','cell','hoi','dongdong','loop'], beats:[
    beat([
      ['musique','난 여기 아직 아무도 못 봤네'], ['dongdong','맞아 채팅에선 되게 오래 본거같은데'],
      ['cell','나도 다인은 아직 못 봤어'], ['dongdong','지민 통해서 본거같은 착각만ㅋㅋ'],
      ['hoi','직접 보면 또 다르긴 하지. 모르는 사람이 되는 건 아니지만'],
    ],24000,'수민은 아직 소모임에 나오지 않았고 채은과 다인도 직접 만난 적 없음을 확인했다.'),
    beat([
      ['loop','난 만나면 채팅보다 말못할까봐 좀 긴장돼'], ['musique','말 안 해도 되는데'],
      ['loop','수민이 그러니까 진짜 별일아닌거같네ㅋㅋ'], ['cell','만나봐야만 진짜인 건 아니잖아. 여기서 얘기한 것도 얘기한 거고'],
      ['hoi','응. 만나고 싶어질 때 만나면 되지'],
    ],26000),
    beat([
      ['hoi','{nickname}는 대화하다가 언제 이 사람 좀 더 알아보고 싶다 싶어?'],
      ['dongdong','난 내 얘기만 안하고 자기생각 얘기해줄때'], ['cell','나도. 같은 생각이어야 하는 건 아니고'],
    ],100000),
  ] },
  { id:'courtship-pace', title:'썸은 얼마나 오래 타야 해?', cast:['momo','musique','dan','jadu','loop'], beats:[
    beat([
      ['loop','썸은 보통 얼마나 타야 사귀는거야'], ['momo','보통이 있나ㅋㅋ 난 말 잘 통하면 금방 좋아질 수도 있는데'],
      ['musique','난 좀 걸려. 몇 번 얘기해봐야'], ['dan','좋아지는 거랑 사귀어도 되겠다 싶은 건 또 다르지 않아?'],
      ['momo','응. 빨리 좋아졌다고 바로 사귀자고 하는 건 아니고'], ['jadu','난 내 마음 알아보는 데도 시간이 걸리는 편이야'],
    ],26000,'서연은 호감이 빨리 생길 수 있고 수민과 유리는 천천히 알아가는 편이다. 다은은 호감이 생기는 속도와 교제를 결정하는 속도를 구분했다.'),
    beat([
      ['momo','근데 나는 더 알아보고 싶은데 상대가 벌써 사귀자고 하면?'],
      ['dan','좋은 마음은 말해주고 아직 결정은 못 하겠다고 할 것 같아'],
      ['loop','그럼 상대가 기다리다가 마음 식을까봐 신경쓰이진 않아?'],
      ['jadu','신경 쓰이지. 근데 놓치기 싫어서 사귀면 내 마음은 나중에 따라오나 싶고'],
      ['musique','아직 모르는 걸 안다고 할 수는 없으니까'],
      ['dan','{nickname}는 상대가 너보다 훨씬 빠르면 어때? 너도 좀 빨라질 수 있어, 아니면 부담돼?'],
    ],100000,'상대의 빠른 호감이 반가운 것과 아직 준비되지 않은 교제에 동의하는 것은 다르다는 이야기를 나눴다.'),
    beat([
      ['loop','반대로 나는 확실한데 상대가 몇 달째 알아가는 중이라고 하면'],
      ['jadu','나는 만나면서 조금씩 가까워지는 게 느껴지면 기다릴 수 있을 것 같아'],
      ['momo','계속 처음이랑 똑같으면?'], ['jadu','그러면 나도 힘들지. 천천히 가는 건지 나만 좋아하는 건지 모르니까'],
      ['musique','느린 사람도 관심은 표현할 수 있잖아. 먼저 얘기하거나'],
      ['loop','맞아. 사귀자는 대답 말고 나랑 더 알아가고 싶긴 한지'],
      ['momo','{nickname}는 상대가 정말 느리면 뭘 보고 기다릴 수 있을 것 같아? 기다리는 건 안 맞아도 되고'],
    ],100000,'유리는 서로 가까워지는 게 느껴지면 기다릴 수 있다고 했고, 서연과 유나는 관계가 변하지 않을 때의 불확실함을 짚었다. 느린 속도만으로 관심 유무를 단정하지 않았다.'),
    beat([
      ['dan','한 사람만 계속 참고 있는 거면 맞춘다고 하긴 어렵겠다'],
      ['musique','난 빨리 결정은 못 해도 더 자주 얘기하는 건 할 수 있어'],
      ['jadu','나는 조금 더 기다릴 수는 있는데 언제까지든 괜찮다고는 못 할 것 같아'],
      ['loop','속도 안 맞으면 좋아해도 안될수는 있네'],
      ['momo','응. 빨리 마음 정하는 것도 천천히 보는 것도 잘못은 아니니까'],
      ['dan','{nickname}는 썸에서 어느 정도 시간이 필요해? 날짜보다 꼭 알아봐야 하는 게 있을 수도 있고'],
    ],100000,'속도를 맞추는 것은 한쪽의 무기한 기다림이나 준비되지 않은 교제 약속이 아니며 서로 가능한 교류를 이야기하는 것으로 정리했다. 유저의 속도나 선택은 아직 정해지지 않았다.'),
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
    rule:'소모임 참석 기록과 실제 공개된 대화만 안다. 직업으로 공동 작업이나 만남의 과거를 만들지 않는다. 사랑·연애 화제에서는 유저의 실제 의견에 먼저 반응하고 자기 의견을 보탠다. 다수 인물이 차례로 질문하거나 경험 공개를 강요하지 않는다. 유저가 가치관을 밝히면 각자의 기존 취향과 맞는 구체적인 지점을 기억한다. 침묵은 기다리고 화제 전환은 따른다. 고정 썸이나 유저의 답변·감정을 미리 만들지 않는다.' };
}
// 다음에 나올 준비된 대사가 앞 대사 뒤 얼마 만에 도착하는지(pacing.js의 pace)를 구한다.
// 같은 진행 위치에서는 항상 같은 값이라 도착 시각과 입력 중 구간이 서로 어긋나지 않는다.
export function storyPace(state, nickname = '') {
  const b=episodes[state?.episode]?.beats[state?.beat], line=b?.lines[state?.line];
  if(!line || state.finished) return null;
  const prev=state.line>0 ? b.lines[state.line-1] : null;
  let shortRun=0;
  for(let i=state.line-1;i>=0 && isShort(b.lines[i][1]);i--) shortRun++;
  return { sender:line[0], ...pace({ text:renderStoryText(line[1],nickname), speaker:line[0],
    prevText:prev ? renderStoryText(prev[1],nickname) : '', prevSpeaker:prev ? prev[0] : null, shortRun,
    askedUser:Boolean(prev) && asksUser(prev[1]), rand:seeded(`${state.startedAt}:${state.episode}:${state.beat}:${state.line}`) }) };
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
    state.nextAt=now+Math.max(b.pause,asksUser(text) ? QUIET.beatQuestion : 0);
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
