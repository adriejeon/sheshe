// 자동 생성 파일 — scripts/sync-functions.mjs 가 만든다. 직접 고치지 말 것.
// 서버(server.mjs)와 정적 배포용 브라우저 백엔드(local-api.js)가 함께 쓰는 순수 로직.
export const profiles = {
  momo: ['오늘의 노동요 담당 🎧', '짧은 장난, 가끔은 긴 이야기.', '오늘은 재택 중'],
  joy: ['일단 웃고 보자', '출근은 했는데 마음은 아직 이불 속.', '오전 수다 담당'],
  dongdong: ['수업 사이에 잠깐!', '우리 강아지 사진 볼 사람?', '수업 쉬는 시간'],
  musique: ['취향은 확실한 편', '늦게 읽어도 답은 해.', '집중하는 중'],
  cell: ['좋아하는 것들로 채우기', '전시, 음악, 그리고 조금 긴 이야기.', '전시 준비 중'],
  jadu: ['한 페이지씩, 천천히', '우리 모두 알을 깨고 나오자.', '원고 읽는 중'],
  dan: ['잘 먹고 잘 자자', '어제 하던 이야기, 마저 들려줘.', '사무실에 있어'],
  hoi: ['시간이 맞으면, 또 봐', '교대근무 중. 조금 늦어도 읽고 있어.', '근무 중'],
  loop: ['밤에 더 말이 많음', '커피 두 잔째. 아직 대기 중.', '현장 대기 중'],
  seori: ['집순이 맞는데?', '오늘은 잠깐 나온 거야.', '이동 중'],
};

export const defaultProfile = () => ({ nickname: '나', age: null, status: '오늘도 천천히, 편하게.', avatar: null, onboarded: false });

export const scenes = [
  { id: 'morning', title: '오전의 수다', time: '10:42', topic: '출근길에 뭐 들어?', cast: ['momo', 'joy', 'dan', 'dongdong'], next: '점심으로', seed: [
    ['momo', '오늘의 노동요!!', 'music'],
    ['joy', '노동은 빼고 요만 하면 안 되나'],
    ['dan', '모모 어제 늦게 잤다며. 오늘은 좀 괜찮아?'],
    ['momo', '눈 반만 뜨고 일하는 중ㅋㅋ'],
    ['dongdong', '첫 수업 끝!! 다들 아침먹엇어?'],
    ['joy', '새로 온 사람 있다ㅋㅋ 어서와!'],
    ['dan', '편하게 있어. 오늘 뭐 하고 있었어?'],
  ] },
  { id: 'lunch', title: '점심의 취향', time: '12:25', topic: '좋아하는 것 하나씩', cast: ['cell', 'musique', 'jadu', 'joy'], next: '퇴근 시간으로', seed: [
    ['cell', '밥 먹으면서 전시 자료 보는데 또 취향 하나 생겼어.'],
    ['joy', '밥도 취향껏 먹고 있는 거지?'],
    ['jadu', '밥 먹을 때까지 일하면 책에서 배운 게 없는데ㅋㅋ'],
    ['musique', '애니 얘기했어? 나 늦게 읽었네.'],
  ] },
  { id: 'evening', title: '퇴근하자', time: '18:12', topic: '오늘 하루는 어땠어?', cast: ['momo', 'dan', 'seori', 'dongdong'], next: '밤의 수다로', seed: [
    ['dan', '다들 오늘도 고생했어. 밥은 챙겨 먹고 가.'],
    ['seori', '나 집 가는 중. 잠깐 들렀다 갈 데는 있어.'],
    ['momo', '집순이 오늘도 바쁘네ㅋㅋ'],
    ['dongdong', '나 이제 저녁수업 들어가!! 이따올게'],
  ] },
  { id: 'night', title: '밤의 잡담', time: '22:38', topic: '아직 안 자는 사람', cast: ['hoi', 'loop', 'musique', 'cell'], next: '다음 날 아침으로', seed: [
    ['loop', '으아 오늘 커피 2잔 마셔따'],
    ['hoi', '나는 이제 잠깐 쉬는 중. 아직 안 자는 사람 있어?'],
    ['musique', '나. 오늘도 개피곤해.'],
    ['cell', '나도. 아까 하던 이야기 이제 다 읽었어.'],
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
  const pool = scenes[state.scene].cast;
  const mentioned = pool.filter(id => text.includes(names[id]) || id === replySender);
  const signals = detectSignals(text).map(s => s.trait);
  const ranked = [...pool].sort((a, b) => {
    const score = id => signals.reduce((n, trait) => n + (weights[id][trait] || 0), 0);
    return score(b) - score(a) || ((pool.indexOf(a) + state.turn_count) % pool.length) - ((pool.indexOf(b) + state.turn_count) % pool.length);
  });
  return [...new Set([...mentioned, ...ranked])].slice(0, 2);
}

const demoLines = {
  momo: { daily: ['나도 지금 눈 반만 뜨고 일하는 중ㅋㅋ', '일단 오늘도 살아서 퇴근하자!!'], care: ['고마워ㅋㅋ 네 얘기도 들려줘.', '그 말 기억해준 거 좀 좋네ㅋㅋ'], arts: ['노동요 얘기는 언제든 환영ㅋㅋ 요즘 뭐 들어?', '이런 얘기하다 보면 일하는 거 잠깐 잊게 돼ㅋㅋ'], thoughtful: ['그건 한 가지 기준으로만 보기엔 좀 복잡한 것 같아. 네가 그렇게 느낀 이유도 궁금해.'], default: ['오늘 뭐 하고 있었어?ㅋㅋ', '잠깐 쉬는 중!! 이제 좀 살겠다ㅋㅋ'] },
  joy: { humor: ['아ㅋㅋㅋㅋ 말 잘하네', '이 정도면 오늘의 드립으로 공지 올려야 됨'], daily: ['출근하자마자 퇴근하고 싶은 것도 경력으로 쳐주나', '나 사무실인데 마음은 이미 집임ㅋㅋ'], care: ['잠깐 장난 안 칠게. 무슨 일 있었어?', '그거는 좀 속상했겠다. 더 얘기해봐.'], default: ['이 방 적응 빠르네ㅋㅋ', '알잘딱깔센으로 쉬엄쉬엄 하자ㅋㅋ'] },
  dongdong: { arts: ['취향 얘기 좋다ㅋㅋ 다들 그런 데이트도 좋아해?', '난 또 이런 얘기 나오면 못 지나감ㅋㅋ'], care: ['나 이제 쉬는시간!! 무슨일있엇어?', '지금은 들을 수 잇어. 천천히 얘기해.'], default: ['다들 좋아하는 스타일이 어떻게 돼?', '우리 강아지 사진 보면 바로 기분 풀림ㅋㅋ', '수업 하나 끝나니까 이야기 엄청 쌓엿네ㅋㅋ'] },
  musique: { hobby: ['이누야샤!! 내 최애야', '이 얘기는 나도 끼어야지. 뭐부터 봤어?'], care: ['어떤 상황인데? 해결할 방법 있는지 같이 보자.', '그 부분부터 하나씩 정리해보면 되겠다.'], default: ['아 오늘도 개피곤해.', '늦게 읽었네. 아까 네 말에 동의해.'] },
  cell: { arts: ['난 취향 얘기할 때 왜 좋아하는지도 듣는 게 재밌더라. 너는 어떤 부분이 좋았어?', '그런 감상도 있네. 나는 맥락을 알면 다르게 보이는 작품들이 좋더라.'], thoughtful: ['생각이 다르면 오히려 더 얘기해보고 싶어. 왜 그렇게 느꼈어?', '그건 한쪽 답만 있는 얘기는 아닌 것 같아. 나는 경험에 따라 달라지는 것도 흥미롭더라.'], default: ['내가 좋아하는 것들이랑 연결해서 생각하게 되네.', '아까 그 얘기 좀 더 해줘. 네 관점이 궁금해.'] },
  jadu: { thoughtful: ['사랑은 결국 예외를 만들어가는 일이 아닐까 싶어. 평소의 나와 다른 선택을 하게 되잖아.', '다른 생각이라는 건 알겠어. 다만 나는 사랑을 손익으로만 설명하고 싶지는 않아.'], care: ['오늘 많이 지쳤구나. 우선 네 얘기부터 들을게.', '그 얘기를 꺼내는 것도 쉽지 않았겠다. 지금 제일 마음에 걸리는 건 뭐야?'], daily: ['그런 소소한 얘기 들으면 사람을 조금 더 알게 되는 것 같아.', '나는 지금 읽던 거 잠깐 덮었어. 너는 좀 쉬고 있어?'], default: ['아직 방이 조금 낯설긴 한데, 이런 얘기는 편하다ㅋㅋ', '책 얘기하다가 밥 얘기하면 또 금방 친해지지ㅋㅋ'] },
  dan: { care: ['늦게 읽었네. 얘기해줘서 고마워.', '우선 들어줄게. 같이 생각해보자.'], daily: ['오늘도 고생했어. 밥은 챙겨 먹었어?', '아까 말한 일은 좀 괜찮아졌어?'], default: ['그 말에 공감이 된다.', '천천히 얘기해. 나도 이제 읽고 있어.'] },
  hoi: { care: ['지금 잠깐 쉬는 중이야. 어떻게 된 일인지 같이 생각해보자.', '내가 할 수 있는 게 있는지 같이 보자.'], daily: ['오늘 따뜻하게 입었어?', '오늘 하루는 어땠어? 이제 잠깐 읽었어.'], default: ['아까 네가 한 말 이제 읽었어.', '잠깐 시간 맞았네. 뭐 하고 있었어?'] },
  loop: { care: ['아구 그런일이 잇엇어? 내가 같이 투덜거려주께', '오늘 진짜 고생햇네. 일단 커피 말고 맛잇는 거 먹자ㅋㅋ'], daily: ['으아 오늘 커피 2잔 마셔따', '나 지금 대기 중ㅋㅋ 잠깐 떠들다 가야지'], humor: ['아ㅋㅋㅋㅋ 나 지금 혼자 웃고잇어', '이거 대기하다가 보면 위험해 웃참 못함ㅋㅋ'], default: ['아구 피고내... 다들 뭐해?', '잠깐 조용해서 들어왓어ㅋㅋ'] },
  seori: { care: ['그랬구나. 무슨 일 있었는지 말해봐.', '오늘 좀 힘들었겠다. 듣고 있어.'], humor: ['나 집순이 맞아. 오늘은 잠깐 나온 거고.', '그 말은 좀 웃겼다.'], daily: ['나 이동 중이야. 너는 뭐 해?', '집 가는 중. 잠깐 들를 데는 있어.'], default: ['뭐 해? 나 잠깐 시간 났어.', '이제 읽었어. 아까 그 얘기 더 해봐.'] },
};

export function demoResponder(context) {
  const signals = detectSignals(context.user_message);
  const trait = ['care', 'thoughtful', 'hobby', 'arts', 'humor', 'daily'].find(t => signals.some(s => s.trait === t));
  const count = context.group_history.length + context.own_private_history.length;
  const messages = context.characters.map((c, i) => {
    let text;
    const question = context.user_message;
    if (context.initiating) {
      text = { momo: '오늘 바빠?ㅋㅋ 아까 얘기 좀 더 하고 싶어서.', joy: '아까 네 드립 아직 생각남ㅋㅋ 여기서도 말 걸어봄', dongdong: '수업 잠깐 쉬는중!! 강아지 얘기 더 해도 돼?', musique: '오늘 좀 쉬고 있어?', jadu: '오늘은 어땠어? 아까 네 얘기가 생각나서.', dan: '오늘도 고생했어. 이제 좀 쉬고 있어?', hoi: '오늘 따뜻하게 입었어?', loop: '안 자? 나 잠깐 대기중ㅋㅋ', seori: '뭐 해? 나 잠깐 시간 났어.' }[c.id];
    } else if (/직업|무슨 일 해|어디서 일/.test(question)) text = `${c.job}${c.id === 'seori' ? '이야. 외근이 좀 있어.' : '로 일하고 있어.'}`;
    else if (/몇 살|몇살|나이/.test(question)) text = `${c.age}살이야. ${c.id === 'joy' ? '마음은 아직 방학 중ㅋㅋ' : ''}`;
    else { const options = demoLines[c.id][trait] || demoLines[c.id].default; text = options[(count + i) % options.length]; }
    return { speaker: c.id, text, reply_to: context.reply_to || null };
  });
  return { messages, signals, usage: {} };
}
