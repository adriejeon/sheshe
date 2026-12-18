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

// 창작한 고정 대화. 원본 기록 대신 말의 호흡과 주제 전환 방식만 참고한다.
// 입장/시간 이동 시 저장되는 대화이므로 AI 호출 없이 읽을 수 있다.
export const scenes = [
  { id: 'morning', title: '노동요만 출근함', time: '10:42', topic: '몸만 출근한 사람들', cast: ['momo', 'joy', 'dan', 'dongdong'], next: '점심으로', seed: [
    ['momo', '오늘의 노동요!!', 'music'],
    ['joy', '노래는 출근했네'],
    ['momo', '나는 아직 침대에 마음 두고 옴'],
    ['dan', '재택이라며ㅋㅋ'],
    ['momo', '그래서 더 가까워'],
    ['joy', '퇴사 유혹 도보 3초'],
    ['dan', '난 아침부터 숫자가 안 맞아'],
    ['joy', '내 월급도'],
    ['dan', '그 숫자 말고ㅋㅋ'],
    ['dongdong', '첫수업 끝낫다'],
    ['dongdong', '아침 안먹고 와서 매트가 식빵같애'],
    ['momo', '그건 먹지 마ㅋㅋ'],
    ['dan', '다음 수업 전에 뭐라도 먹어'],
    ['joy', '어 새로 온 사람 있다'],
    ['momo', '어서와ㅋㅋ 여긴 지금 다들 일하는 척 중'],
    ['dan', '난 진짜 일하고 있었는데ㅋㅋ'],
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
    ['musique', '난 애니 노래 틀어놓고 일해'],
    ['jadu', '나는 가사 있으면 원고에 섞여ㅋㅋ'],
    ['cell', '아 그건 좀 위험하다ㅋㅋ'],
  ] },
  { id: 'evening', title: '집에 가는 길이 길다', time: '18:12', topic: '집순이의 귀가 동선', cast: ['momo', 'dan', 'seori', 'dongdong'], next: '밤의 수다로', seed: [
    ['dan', '난 퇴근. 오늘 숫자 다 맞췄다'],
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
  const pool = scenes[state.scene].cast;
  const mentioned = pool.filter(id => text.includes(names[id]) || id === replySender);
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
    } else if (/직업|무슨 일 해|어디서 일/.test(question)) text = `${c.job}${c.id === 'seori' ? '이야. 외근이 좀 있어.' : '로 일하고 있어.'}`;
    else if (/몇 살|몇살|나이/.test(question)) text = `${c.age}살이야. ${c.id === 'joy' ? '마음은 아직 방학 중ㅋㅋ' : ''}`;
    else { const options = demoLines[c.id][trait] || demoLines[c.id].default; text = options[(count + i) % options.length]; }
    return { speaker: c.id, text, reply_to: context.reply_to || null };
  });
  return { messages, signals, usage: {} };
}
