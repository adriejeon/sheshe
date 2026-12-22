// 자동 생성 파일 — scripts/sync-functions.mjs 가 만든다. 직접 고치지 말 것.
// 서버(server.mjs)와 정적 배포용 브라우저 백엔드(local-api.js)가 함께 쓰는 순수 로직.
export const profiles = {
  "momo": [
    "작업 중",
    "",
    "작업 중"
  ],
  "joy": [
    "",
    "",
    "잠깐 쉬는 중"
  ],
  "dongdong": [
    "답장 좀 느려요",
    "",
    "쉬는 시간"
  ],
  "musique": [
    "",
    "",
    "잠깐 쉬는 중"
  ],
  "cell": [
    "연락은 톡으로",
    "",
    "촬영 대기 중"
  ],
  "jadu": [
    "마감 중",
    "",
    "작업 중"
  ],
  "dan": [
    "요즘 바쁨",
    "",
    "잠깐 쉬는 중"
  ],
  "hoi": [
    "답장 늦을 수 있어요",
    "",
    "이동 중"
  ],
  "loop": [
    "",
    "",
    "잠깐 쉬는 중"
  ],
  "seori": [
    "연습 중",
    "",
    "이동 중"
  ]
};

// 체험용으로 압축한 실제 시간. 생성한 답장은 outbox에 저장하고 도착할 때만 공개한다.
export const replyRhythms = {
  momo: { style: 'mixed', first: [5000, 14000], busy: [22000, 45000], gap: [800, 1900], maxBubbles: 3 },
  joy: { style: 'burst', first: [1000, 3500], busy: [5000, 11000], gap: [350, 1100], maxBubbles: 4 },
  dongdong: { style: 'burst', first: [6000, 14000], busy: [25000, 55000], gap: [400, 1300], maxBubbles: 4 },
  musique: { style: 'compact', first: [9000, 20000], busy: [30000, 60000], gap: [1400, 2800], maxBubbles: 2 },
  cell: { style: 'collected', first: [10000, 24000], busy: [30000, 65000], gap: [1800, 3500], maxBubbles: 1 },
  jadu: { style: 'collected', first: [10000, 23000], busy: [30000, 60000], gap: [1600, 3200], maxBubbles: 1 },
  dan: { style: 'compact', first: [3500, 9000], busy: [18000, 35000], gap: [900, 2000], maxBubbles: 2 },
  hoi: { style: 'collected', first: [12000, 28000], busy: [35000, 75000], gap: [1800, 3000], maxBubbles: 1 },
  loop: { style: 'burst', first: [2000, 6000], busy: [18000, 40000], gap: [300, 1000], maxBubbles: 4 },
  seori: { style: 'collected', first: [8000, 18000], busy: [25000, 50000], gap: [1200, 2400], maxBubbles: 1 },
};

export function planDelivery(messages, scene, { now = Date.now(), random = Math.random } = {}) {
  const active = typeof scene === 'object' ? scene.cast : scenes[typeof scene === 'number' ? scene : 0]?.cast || [];
  const lastBySpeaker = new Map();
  const between = ([min, max]) => Math.round(min + Math.max(0, Math.min(1, random())) * (max - min));
  let previous = now;
  return messages.map(m => {
    const id = m.speaker || m.sender, rhythm = replyRhythms[id] || replyRhythms.momo;
    const last = lastBySpeaker.get(id);
    // 접속 중이어도 가끔 작업에 집중하느라 늦게 답한다.
    const busy = !active.includes(id) || random() < 0.22;
    const due = last === undefined ? now + between(busy ? rhythm.busy : rhythm.first) : last + between(rhythm.gap);
    const deliver_at = Math.max(previous + 150, due);
    previous = deliver_at; lastBySpeaker.set(id, deliver_at);
    return { ...m, deliver_at };
  });
}

export const defaultProfile = () => ({ nickname: '', age: null, status: '', avatar: null, photos: [], onboarded: false });

// An unconfigured profile has no inferred name, photo, age or status.
export const normalizeProfile = profile => {
 if (!profile?.onboarded) return defaultProfile();
 const photos = [...new Set((Array.isArray(profile.photos) ? profile.photos : profile.avatar ? [profile.avatar] : []).filter(p => typeof p === 'string' && p))].slice(0,4);
 return { ...defaultProfile(), ...profile, photos, avatar:photos[0] || null };
};

// 이전 버전의 고정 장면: 호환·회귀 테스트에서만 사용한다.
// 실제 서비스의 자동 에피소드와 관계성은 story.js를 기준으로 한다.
export const scenes = [
  { id: 'morning', title: '노동요만 출근함', time: '10:42', topic: '몸만 연습실에 온 사람들', cast: ['momo', 'joy', 'dan', 'dongdong'], next: '점심으로', seed: [
    ['momo', '오늘의 노동요!!', 'music'],
    ['joy', '노래는 출근했네'],
    ['momo', '나는 아직 침대에 마음 두고 옴'],
    ['dan', '작업실이라며ㅋㅋ'],
    ['momo', '그래서 더 가까워'],
    ['joy', '퇴사 유혹 도보 3초'],
    ['dan', '난 아침부터 박자가 안 맞아'],
    ['joy', '내 생활도'],
    ['dan', '그 박자 말고ㅋㅋ'],
    ['dongdong', '첫레슨 끝낫다'],
    ['dongdong', '아침 안먹고 와서 바닥 매트가 식빵같애'],
    ['momo', '그건 먹지 마ㅋㅋ'],
    ['dan', '다음 연습 전에 뭐라도 먹어'],
    ['joy', '어 새로 온 사람 있다'],
    ['momo', '어서와ㅋㅋ 여긴 지금 다들 일하는 척 중'],
    ['dan', '난 진짜 연습하고 있었는데ㅋㅋ'],
  ] },
  { id: 'lunch', title: '취향 발표회 아님', time: '12:25', topic: '밥 먹다가 취향 얘기', cast: ['cell', 'musique', 'jadu', 'joy'], next: '퇴근 시간으로', seed: [
    ['joy', '배는 고픈데 고르기 귀찮아'],
    ['jadu', '난 원고에 국물 튈까 봐 덮었어'],
    ['joy', '일을 덮은 거야 밥을 덮은 거야'],
    ['jadu', '원고ㅋㅋ 밥은 지켜야지'],
    ['cell', '나도 자료 닫고 밥부터 먹는 중'],
    ['cell', '근데 전시 볼 때 설명 먼저 읽어?'],
    ['joy', '난 출구부터 확인해'],
    ['cell', 'ㅋㅋㅋㅋ 난 먼저 보고 나중에 읽어'],
    ['jadu', '난 읽고 봐. 모르고 지나가면 아까워서'],
    ['cell', '난 읽은 대로만 보게 될 때가 있더라'],
    ['musique', '나 이제 읽음'],
    ['musique', '아침 노래 얘기 끝났어?'],
    ['joy', '지금 전시장 출구까지 왔어'],
    ['musique', '빠르네'],
    ['musique', '난 애니 노래 기타로 치는 중'],
    ['jadu', '나는 가사 있으면 원고에 섞여ㅋㅋ'],
    ['cell', '아 그건 좀 위험하다ㅋㅋ'],
  ] },
  { id: 'evening', title: '집에 가는 길이 길다', time: '18:12', topic: '집순이의 귀가 동선', cast: ['momo', 'dan', 'seori', 'dongdong'], next: '밤의 수다로', seed: [
    ['dan', '난 리허설 끝. 오늘 동선 다 맞췄다'],
    ['momo', '내 건 아직 안 맞아ㅋㅋ'],
    ['seori', '나는 집 가는 중이야.'],
    ['dan', '바로 집?ㅋㅋ'],
    ['seori', '빵만 사고.'],
    ['momo', '집 가는 길에 빵집이 있어?'],
    ['seori', '조금 돌아가면 있어.'],
    ['dan', '얼마나 도는데'],
    ['seori', '이십 분 정도.'],
    ['momo', '그건 빵집 가는 길이잖아ㅋㅋ'],
    ['seori', '갔다가 집에 가니까.'],
    ['dongdong', '나도 퇴근하고시퍼'],
    ['dongdong', '근데 저녁수업 아직 두개남앗어'],
    ['dan', '쉬는 시간에 밥은 먹었어?'],
    ['dongdong', '먹엇지ㅋㅋ 강아지가 계속 쳐다봣지만'],
    ['momo', '걔도 저녁 수업 두 개 기다리는 중이네'],
    ['dongdong', '걘 지금 누워잇어 나보다 잘살아'],
  ] },
  { id: 'night', title: '잔다고는 했지', time: '22:38', topic: '답장 기다리는 밤', cast: ['hoi', 'loop', 'musique', 'cell'], next: '다음 날 아침으로', seed: [
    ['loop', '오늘은 진짜 일찍잘거야'],
    ['musique', '몇 시'],
    ['loop', '아까 열시엿는데'],
    ['musique', '이미 실패네'],
    ['loop', '커피가 아직 일하고잇어ㅋㅋ'],
    ['hoi', '나 잠깐 쉬는 중. 아직들 있네'],
    ['cell', '나도 이제 소파에 앉았어'],
    ['loop', '언니 끝나려면 멀엇어?'],
    ['hoi', '응. 좀 더 있어야 돼'],
    ['loop', '그럼 나 안자면 말걸어ㅋㅋ'],
    ['cell', '답장 기다릴 때 원래 폰 뒤집어 놓나'],
    ['musique', '그러고 다시 봐?'],
    ['cell', '응ㅋㅋ 뒤집은 의미가 없어'],
    ['loop', '엎어둬도 머릿속엔 켜져잇음'],
    ['hoi', '기다리는 답장이 따로 있나 보네'],
    ['cell', '그냥 궁금한 사람이면 그렇지'],
    ['musique', '난 알림 오면 봐'],
    ['loop', '이렇게 말하는 사람이 제일빨리봄ㅋㅋ'],
  ] },
];

export function detectSignals(text) {
  const rules = {
    daily: /출근|퇴근|회사|오늘|일하|밥|점심|야근|나도|커피|일상/,
    humor: /ㅋㅋ|ㅎㅎ|웃|장난|드립|재밌|알잘딱|hmh|gmg/i,
    care: /괜찮|잘 잤|잘잤|챙겨|고생|수고|먹었|걱정|기억|들어줄/,
    thoughtful: /생각|의견|왜|사랑|의미|철학|이해|이유/,
    arts: /전시|아티스트|미술|취향|음악|노래|노동요|영화|책|작가|릴스/,
    hobby: /애니|이누야샤|스포츠|축구|야구|게임|일본|취향/,
    calm: /천천히|괜찮아|편하게|차분|기다릴|서두르/,
    independent: /내 생각|나는 그냥|혼자|내 취향|난 그냥|관심 없/,
    direct_interest: /너 좋아|언니 좋아|좋아하는 것 같|많이 좋아|사귀|설레|보고 싶/,
    dismissive: /노잼|취향 구려|멍청|관심 없어|관심없어/,
    universal_flirt: /다 좋아해|모두 좋아|아무나 사귀|다 사귀/,
    patronizing: /그것도 몰라|가르쳐 줄|가르쳐줄|뭘 알아|수준이/,
  };
  return Object.entries(rules).filter(([, rule]) => rule.test(text)).map(([trait]) => ({ trait, evidence: text.slice(0, 120) }));
}
export const weights = {
  momo: { daily: 2, humor: 1, care: 2, thoughtful: 1, direct_interest: -1, universal_flirt: -3, patronizing: -3 },
  joy: { humor: 3, daily: 1, universal_flirt: -3, patronizing: -2, dismissive: -2 },
  dongdong: { independent: 3, humor: 1, care: 1 },
  musique: { hobby: 2, care: 2, thoughtful: 1, dismissive: -3, universal_flirt: -2 },
  cell: { arts: 3, thoughtful: 2, independent: 1, dismissive: -3, universal_flirt: -2 },
  jadu: { daily: 1, care: 3, thoughtful: 1, universal_flirt: -2 },
  dan: { humor: 2, daily: 1, care: 2, universal_flirt: -3 },
  hoi: { calm: 3, daily: 1, care: 1, universal_flirt: -3 },
  loop: { calm: 1, thoughtful: 1, humor: 3, direct_interest: 1, universal_flirt: -3 },
  seori: { calm: 3, humor: 2, care: 1, universal_flirt: -3 },
};

export function chooseCast(state, text, replySender = null, names = {}) {
  const mentions = nickname => {
    if (!nickname) return false;
    const escaped = nickname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[\\s@,])${escaped}(?=$|[\\s.,!?~:…]|(?:아|야|은|는|이|가|을|를|에게|한테|도|랑|씨|언니|님)(?:$|[\\s.,!?~:…]))`).test(text);
  };
  const mentioned = Object.keys(weights).filter(id => mentions(names[id]) || id === replySender);
  if (mentioned.length) return mentioned.slice(0, 2);
  const pool = state.cast || scenes[state.scene].cast;
  const signals = detectSignals(text).map(s => s.trait);
  const ranked = [...pool].sort((a, b) => {
    const score = id => signals.reduce((n, trait) => n + (weights[id][trait] || 0), 0);
    return score(b) - score(a) || ((pool.indexOf(a) + state.turn_count) % pool.length) - ((pool.indexOf(b) + state.turn_count) % pool.length);
  });
  return [...new Set([...mentioned, ...ranked])].slice(0, 2);
}

// 데모는 자유 문맥을 이해하지 않는다. 상담형 문구 대신 캐릭터별 짧은 예문만 사용.
const demoLines = {
  momo: { daily: ['나도 아직 정신 반쯤 침대ㅋㅋ', '일단 퇴근부터 하고 생각하자ㅋㅋ'], care: ['ㅋㅋ 고마워. 좀 살겠네', '그걸 기억하네ㅋㅋ'], arts: ['일할 땐 노래 고르는 게 제일 진심임ㅋㅋ', '나 방금 그 얘기 하려 했는데ㅋㅋ'], thoughtful: ['난 조금 다르게 생각하긴 해. 결과도 봐야 하지 않나 싶어서.'], default: ['나 잠깐 딴짓하러 옴ㅋㅋ', '일이 줄지를 않네ㅋㅋ'] },
  joy: { humor: ['아ㅋㅋㅋㅋ 그쪽으로 가네', '방금 일하다 웃음 새서 망함'], daily: ['출근만 했는데 오늘 할 일 다 한 기분', '퇴근 버튼 어디 없나'], care: ['잠깐. 뭔 일 있었어?', '아 그건 좀 속상한데'], default: ['나 지금 몰래 보고 있음ㅋㅋ', 'ㅋㅋㅋㅋ 여기 적응 끝났네'] },
  dongdong: { arts: ['난 데이트로 가면 재밋을듯ㅋㅋ', '이런 얘기할때만 수업시간 빨리옴'], care: ['나 지금 십분 쉬어 무슨일이야', '아 그랫어? 잠깐 얘기해봐'], default: ['나 없을때 재밋는얘기 다햇지', '우리 강아지만 지금 꿀팔자야ㅋㅋ', '수업끝ㅋㅋ 밀린거 읽는중'] },
  musique: { hobby: ['그건 나도 봤어', '이누야샤 얘기면 나 안 감'], care: ['어디서 막혔는데?', '일단 하나씩 보자'], default: ['이제 읽음', '아 그 얘기였어'] },
  cell: { arts: ['난 처음 볼 때랑 나중에 볼 때가 다르더라', '어느 부분? 난 색 때문에 계속 보게 되던데'], thoughtful: ['난 거기는 좀 생각이 달라', '그렇게 볼 수도 있네. 난 반대로 느꼈어'], default: ['아 그 얘기였구나ㅋㅋ', '난 그게 좀 궁금했어'] },
  jadu: { thoughtful: ['머리로는 알겠는데 마음은 그렇게 안 되더라', '나는 좋아하면 예외가 좀 생기는 편이야'], care: ['아이고. 오늘 쉽지 않았네', '밥부터 먹어. 그건 먹으면서 얘기해도 돼'], daily: ['나도 이제 책 덮었어ㅋㅋ', '밥 먹는 데까지 일 가져오면 안 되는데ㅋㅋ'], default: ['아직 이름이 좀 헷갈려ㅋㅋ', '일단 읽는 중. 끼어들 틈 보고 있어ㅋㅋ'] },
  dan: { care: ['아이고. 그래서 지금은 좀 괜찮아?', '응. 나 보고 있어'], daily: ['나는 이제 퇴근ㅋㅋ', '밥은 먹고 하는 거지?'], default: ['늦게 봤다ㅋㅋ', '나도 그건 그래'] },
  hoi: { care: ['지금은 좀 괜찮아?', '나 잠깐은 얘기할 수 있어'], daily: ['나 이제 잠깐 쉬어', '오늘은 일찍 들어가?'], default: ['아직 있네', '나 이제 봤어'] },
  loop: { care: ['아구 그건 좀 짜증낫겟다', '오늘 커피말고 밥 먹자ㅋㅋ'], daily: ['아구 피고내', '대기중ㅋㅋ 시간 왜케 안가'], humor: ['아ㅋㅋㅋㅋ 나 밖인데', '웃겨서 커피 흘릴뻔ㅋㅋ'], default: ['나 아직 안감ㅋㅋ', '잠깐 들어왓는데 재밋는거 햇네'] },
  seori: { care: ['오늘 힘들었겠다.', '응. 듣고 있어.'], humor: ['나 집순이 맞아.', '그건 좀 웃겼어.'], daily: ['나 아직 밖이야.', '이제 집에 가려고.'], default: ['뭐 해? 나는 잠깐 쉬어.', '이제 봤어.'] },
};

export function demoResponder(context) {
  const signals = detectSignals(context.user_message);
  const trait = ['care', 'thoughtful', 'hobby', 'arts', 'humor', 'daily'].find(t => signals.some(s => s.trait === t));
  const count = context.group_history.length + context.own_private_history.length;
  const messages = context.characters.map((c, i) => {
    let text;
    const question = context.user_message;
    if (context.initiating) {
      text = { momo: '오늘 바빠?ㅋㅋ', joy: '나 여기서도 말 걸어도 됨?ㅋㅋ', dongdong: '나 지금 쉬는중ㅋㅋ 뭐해?', musique: '뭐 하고 있어?', jadu: '나 이제 일 끝났어ㅋㅋ 너는?', dan: '이제 좀 쉬고 있어?', hoi: '아직 안 쉬어?', loop: '안자? 나 아직 대기중ㅋㅋ', seori: '뭐 해? 나 잠깐 쉬어.' }[c.id];
    } else if (/직업|무슨 일 해|어디서 일/.test(question)) text = { momo:'곡 쓰고 녹음하는 일 해ㅋㅋ 싱어송라이터랑 프로듀싱 같이', joy:'패션 숏폼 만들어ㅋㅋ 촬영보다 편집이 더 오래 걸려', dongdong:'댄서야ㅋㅋ 안무도 만들고 레슨도 해', musique:'밴드에서 기타 쳐', cell:'모델 일 하면서 사진 공부해', jadu:'웹툰 스토리 써ㅋㅋ 콘티 붙잡고 사는 중', dan:'뮤지컬 배우야. 지금은 리허설 중', hoi:'비행기에서 일해. 객실 승무원', loop:'DJ야ㅋㅋ 공연이 주로 밤이라', seori:'아이돌 연습생이야. 아직 연습하는 중.' }[c.id];
    else if (/몇 살|몇살|나이/.test(question)) text = `${c.age}살이야. ${c.id === 'joy' ? '마음은 아직 방학 중ㅋㅋ' : ''}`;
    else if (/하루.*어땠|오늘.*어땠/.test(question)) text = `${profiles[c.id][2]}. 조금 정신없긴 했어` ;
    else if (/안녕|반가워|하이/.test(question)) text = c.id === 'seori' ? '안녕. 반가워.' : '안녕ㅋㅋ 반가워';
    else if (/뭐 ?해|뭐하고|뭐 하고|바빠/.test(question)) text = `${profiles[c.id][2]}${c.id === 'seori' ? '.' : 'ㅋㅋ'}`;
    else if (/잘 ?자|굿나잇|잘게/.test(question)) text = '응 잘 자. 푹 쉬어';
    else if (/고마워|고맙/.test(question)) text = c.id === 'seori' ? '응. 고맙긴.' : '에이ㅋㅋ 뭘';
    else if (/힘들|속상|슬퍼|우울|짜증/.test(question)) text = '무슨 일 있었어?';
    else if (/^[ㅋㅎ!?\s]+$/.test(question)) text = c.id === 'seori' ? '좀 웃겼어.' : 'ㅋㅋㅋㅋ';
    else if (/[?？]|어떻게|뭐야|왜|어디|언제/.test(question)) text = '그건 무슨 얘기야? 조금만 더 알려줘';
    else if (trait) { const options = demoLines[c.id][trait]; text = options ? options[(count + i) % options.length] : '응, 듣고 있어'; }
    else text = '응, 듣고 있어';
    return { speaker: c.id, text, reply_to: context.reply_to || null };
  });
  const shaped = messages.flatMap(m => {
    if (replyRhythms[m.speaker]?.style !== 'burst' || context.initiating || !/^(안녕|나 지금|무슨 일)/.test(m.text)) return [m];
    if (m.text.startsWith('안녕')) return [{ ...m, text: '안녕ㅋㅋ' }, { ...m, text: '반가워' }];
    return [m];
  });
  return { messages: shaped, signals, usage: {} };
}
