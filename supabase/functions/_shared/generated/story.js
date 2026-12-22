// 자동 생성 파일 — scripts/sync-functions.mjs 가 만든다. 직접 고치지 말 것.
// Authored fiction. Only delivered lines and revealed memories enter model context.
const beat = (lines, pause = 24000, memory = null, choice = null) => ({ lines, pause, memory, choice });
export const socialLinks = [
  { members:['joy','dongdong'], dynamic:'지민은 다인의 춤 영상을 자주 찍어준다. 둘은 서로 놀리면서도 유독 서로의 반응을 살핀다. 사귀는 사이는 아니다.' },
  { members:['momo','musique'], dynamic:'서연과 수민은 함께 데모 곡을 손본 적이 있다. 말이 많은 서연과 짧게 핵심을 짚는 수민이 음악 얘기에는 잘 맞는다. 관계를 정한 적은 없다.' },
  { members:['hoi','loop'], dynamic:'지우와 유나는 엇갈리는 일정 때문에 늦게 안부를 남기곤 한다. 유나는 지우 앞에서 평소보다 말이 많아지고 지우는 그걸 조용히 짚는다. 독점적인 관계는 아니다.' },
  { members:['cell','seori'], dynamic:'채은은 서아의 연습 사진을 찍어준 적이 있다. 채은의 직설적인 칭찬 앞에서 서아는 짧게 화제를 돌린다. 연애 관계는 미정이다.' },
  { members:['dan','jadu'], dynamic:'다은은 유리의 대본 읽기 상대가 되어준 적이 있다. 유리는 남의 로맨스는 잘 쓰지만 자기 얘기는 피하고 다은은 장난스럽게 그 점을 알아챈다.' },
];

export const episodes = [
  { id:'welcome', title:'새로 온 사람 앞에서만 점잖은 척', cast:['joy','dan','dongdong','momo'], beats:[
    beat([
      ['joy','어 {nickname} 들어왔다'], ['joy','안녕ㅋㅋ 나는 지민!'],
      ['dan','반가워, {nickname}. 편하게 끼어들어도 돼'],
      ['dongdong','아 잠깐 새사람 왓어?'], ['joy','응 방금 네 얘기 안 하던 중'],
      ['dongdong','그 말이 제일수상해'],
    ],14000,'지민과 다은, 다인이 유저의 입장을 알아보고 인사했다.'),
    beat([
      ['momo','{nickname} 안녕ㅋㅋ 여기 처음엔 멀쩡한 방 같지'],
      ['dan','멀쩡해'], ['joy','다은은 본인도 멀쩡하다고 생각함'],
      ['dongdong','언니 어제 대본보다가 본인 대사에 설렌사람'],
      ['dan','상대역 대사였어ㅋㅋ'], ['momo','본인이 읽어줬잖아'],
      ['dan','신입 앞에서 이럴 거야?ㅋㅋ'],
    ],16000,'다은은 대본을 소리 내 읽다가 설렌 일을 방 사람들에게 놀림받는다.'),
    beat([
      ['joy','{nickname}, 여기서 조심할 사람 하나 알려줄까'],
      ['dongdong','본인 소개?'], ['joy','다인은 안 친한 척하다가 강아지 사진 백장 보냄'],
      ['dongdong','그건 특혜인데'], ['dan','말 걸기 부담되면 보고만 있어도 돼. 답장 숙제 없어'],
      ['joy','그래도 내 편 한명쯤 늘었으면 좋겠네ㅋㅋ'],
    ],45000,null,'side'),
  ] },
  { id:'one-person-camera',title:'분명 단체 영상인데 한 사람만 나온다',cast:['joy','dongdong','cell','jadu'],beats:[
    beat([
      ['joy','나 어제 찍은 연습 영상 편집하는데'], ['joy','이거 좀 이상하다'],
      ['dongdong','내가 이상하게 췄어?'], ['joy','아니 네가 너무 많이 나와'],
      ['cell','카메라는 네가 들고 있었잖아'], ['joy','그래서 이상하다고'],
    ],18000,'지민이 찍은 단체 연습 영상에 다인이 유독 많이 나온다.'),
    beat([
      ['dongdong','다른사람도 있었는데 왜 나만찍엇어ㅋㅋ'],
      ['joy','네가 자꾸 카메라 앞에 있어서'], ['cell','구도를 따라간 게 아니라 사람을 따라갔네'],
      ['joy','사진 전공생 입장 금지'], ['jadu','나 이 대사 써도 돼?'],
      ['dongdong','무슨 장르인데'], ['jadu','당사자만 모르는 장르'],
    ],22000,'채은과 유리는 지민의 카메라가 다인만 따라간 일을 장난스럽게 짚었다.'),
    beat([
      ['joy','{nickname}는 찍는 쪽이야 찍히는 쪽이야?'],
      ['cell','둘 다 싫다는 답도 있어'], ['dongdong','난 아무거나 괜차나 잘나오면ㅋㅋ'],
      ['joy','그 잘 나오는 걸 누가 찍어줬는데'], ['dongdong','고마워 지민아'],
      ['joy','아 이렇게 바로 말하면 반칙이지'],
    ],60000,null,'camera'),
  ] },
  { id:'third-audio',title:'12초짜리 음성메시지의 세 번째 테이크',cast:['momo','musique','loop','jadu'],beats:[
    beat([
      ['momo','나 방금 데모 세 번 다시 부름'], ['loop','곡이 어려워?'],
      ['momo','첫 소절이 자꾸 좀'], ['musique','아까 두 번째가 나았어'],
      ['momo','너 다 들었어?'], ['musique','보내줬잖아'],
    ],19000,'서연은 수민에게 같은 데모를 세 번 보내 의견을 들었다.'),
    beat([
      ['loop','둘이만 듣는 음악이 잇네'], ['momo','작업 파일이야ㅋㅋ'],
      ['musique','제목은 아직 없어'], ['jadu','제목만 없는 게 아닐 수도'],
      ['momo','유리 오늘 로맨스 마감이지'], ['jadu','티 나?'], ['musique','많이'],
    ],22000,'유나와 유리가 서연·수민의 음악 작업을 두고 은근히 놀렸다.'),
    beat([
      ['momo','{nickname}는 노래 들을 때 목소리 먼저 들어, 가사 먼저 들어?'],
      ['musique','둘 다 들어도 됨'], ['momo','알지ㅋㅋ 그냥 궁금해서'],
      ['loop','정답 없는 취향조사 시작됏다'], ['momo','네 취향은 이미 너무 알아'],
      ['loop','난 아직 신비주의인줄'],
    ],75000,null,'song'),
  ] },
  { id:'landing',title:'착륙했다는 세 글자를 기다리는 사람',cast:['hoi','loop','dan','joy'],beats:[
    beat([
      ['loop','오늘 왜케 폰을 보게되지'], ['joy','오늘만?'], ['loop','반박은 나중에해ㅋㅋ'],
      ['hoi','착륙했어'], ['loop','아 왓다'], ['dan','뭐가 왔는데ㅋㅋ'],
    ],17000,'유나는 지우의 착륙 연락이 오자 바로 반응했다.'),
    beat([
      ['loop','아니 그냥 사람 온거잖아'], ['hoi','내 비행 시간 외웠어?'],
      ['loop','예전에 말해줫잖아'], ['joy','나는 어제 한 말도 까먹던데'],
      ['loop','조용히해줘'], ['hoi','기억해줬네. 고마워'],
      ['loop','갑자기 정중해지지마 나 곤란해'],
    ],24000,'지우는 유나가 자기 비행 시간을 기억한 데 고맙다고 했다.'),
    beat([
      ['hoi','{nickname}도 아직 여기 있네'], ['dan','유나만 폰 보고 있던 게 아니네ㅋㅋ'],
      ['hoi','아까 들어온 이름 기억나서'], ['joy','난 누가 들어왔는지도 잘 못 보는데'],
      ['hoi','사람마다 다르지'],
    ],65000),
  ] },
  { id:'practice-photo',title:'못 찍혔다던 사진을 지우지 않는 이유',cast:['seori','cell','dongdong','joy'],beats:[
    beat([
      ['seori','채은. 그 사진 지워줘.'], ['cell','아까 연습실에서 찍은 거?'], ['seori','응. 표정 이상해.'],
      ['cell','웃기 직전이라 좋아서 남겼는데'], ['dongdong','오 난 맨날 눈감는순간 찍히는데'],
      ['joy','그것도 찍는 사람이 애정 있어서 그래'], ['dongdong','너도 내 눈감은거 갖고잇지'],
    ],20000,'채은은 서아가 웃기 직전의 연습 사진을 좋아해 남겼다. 서아는 지워 달라고 했다.'),
    beat([
      ['cell','서아 사진은 지웠어. 싫다는데 남기진 않지'], ['seori','고마워.'],
      ['joy','그러고 자기 폰에는 저장한 거 아니지 서아야'],
      ['seori','내가 저장한 건 내가 알아서 해.'], ['dongdong','아ㅋㅋㅋㅋ'],
      ['cell','다음엔 네가 마음에 드는 걸로 찍자'],
    ],24000,'채은은 요청받은 사진을 지웠고 서아는 자기 폰에 저장했는지 확답하지 않았다.'),
    beat([
      ['cell','{nickname}는 자연스러운 사진이 좋아, 잘 준비하고 찍은 사진이 좋아?'],
      ['seori','안 찍히는 선택지는.'], ['cell','있지. 아까도 지워줬잖아'],
      ['seori','응. 그건 좋았어.'],
    ],70000,null,'photo'),
  ] },
  { id:'one-umbrella',title:'우산 하나를 빌렸는데 설명은 세 명이 한다',cast:['dan','jadu','joy','momo'],beats:[
    beat([
      ['jadu','가방 정리하다가 우산 나왔어'], ['dan','내 거네ㅋㅋ'], ['joy','왜 네 우산이 유리 가방에서 나와'],
      ['jadu','지난번 비 왔을 때 빌려줬어'], ['momo','다은은 그날 뭘 쓰고 갔는데'], ['dan','후드'],
    ],19000,'다은은 지난번 비 오는 날 유리에게 우산을 빌려주고 본인은 후드를 쓰고 갔다.'),
    beat([
      ['jadu','우산 두 개라며'], ['dan','극장에 하나 더 있긴 했지'], ['joy','그건 두 개가 아니잖아ㅋㅋ'],
      ['jadu','너 감기 걸린 거 그날 때문이었어?'], ['dan','아니야. 원래 목 조심해야 돼서'],
      ['momo','질문에 대답은 안 했네'],
    ],22000),
    beat([
      ['jadu','다음 비 오는 날은 내가 가져갈게'], ['joy','우산 반납 날짜를 날씨로 잡는 사람 처음 봐'],
      ['dan','맑은 날 줘도 되는데ㅋㅋ'], ['jadu','그럼 핑계가 없잖아'],
      ['jadu','아'], ['momo','봤어'], ['joy','{nickname}도 봤지? 지금 못 본 척하는 중'],
    ],80000,'유리는 우산을 돌려줄 핑계로 다은을 다시 보고 싶다는 듯 말하다 멈췄다. 교제 확정은 아니다.'),
  ] },
  { id:'bread-detour',title:'집순이의 귀가 경로에 두 사람 몫의 빵',cast:['seori','momo','dongdong','hoi'],beats:[
    beat([
      ['seori','집 가는 중.'], ['momo','빵집 안 들르고?'], ['seori','잠깐만.'],
      ['dongdong','집까지 몇분인데'], ['seori','원래 십 분.'], ['momo','빵집 찍으면'], ['seori','삼십 분.'],
    ],17000),
    beat([
      ['hoi','아직도 집순이라고 할 거야?'], ['seori','집에 가져갈 빵 사는 거야.'],
      ['momo','왜 두 봉지야 그러면'], ['seori','내일 것도.'], ['dongdong','어제도 그랫는데ㅋㅋ'],
      ['seori','기억력 다들 좋네.'],
    ],24000),
    beat([
      ['seori','{nickname}는 소금빵 좋아해?'], ['momo','우리한텐 안 물어봤는데ㅋㅋ'],
      ['seori','너는 맨날 똑같은 거 먹잖아.'], ['hoi','새로 알아가는 중인가 보네'],
      ['seori','빵 얘기야.'],
    ],65000,null,'bread'),
  ] },
  { id:'unsent-line',title:'로맨스 작가가 보내지 못한 한 줄',cast:['jadu','dan','cell','loop'],beats:[
    beat([
      ['jadu','한 문장 쓰는 데 삼십 분 걸렸어'], ['loop','마감 심각하네'],
      ['jadu','원고 말고 답장'], ['dan','누구한테?ㅋㅋ'], ['jadu','그걸 쓰다가 말았어'],
      ['cell','상대가 아니라 문장 얘기로 돌아왔네'],
    ],22000),
    beat([
      ['jadu','보고 싶다고 쓰면 너무 직접적인가'], ['dan','보고 싶으면 그렇게 써도 되지'],
      ['loop','지금 이 방 다같이 첨삭하는거 맞지'], ['cell','읽어야 하는 사람이 첨삭 중일 수도'],
      ['jadu','내 원고 얘기였어'], ['loop','아까 원고 아니랫어ㅋㅋ'],
    ],24000,'유리는 보내지 못한 보고 싶다는 답장을 얘기하다 원고라고 말을 바꿨다. 상대는 확정하지 않았다.'),
    beat([
      ['dan','{nickname}는 마음에 드는 사람 생기면 먼저 말하는 편이야?'],
      ['jadu','왜 갑자기 그쪽으로 물어봐ㅋㅋ'], ['dan','우리 얘기만 너무 했잖아'],
      ['cell','질문하는 사람도 대답할 수 있겠지'], ['dan','응. 나는 알아가고 나서'],
    ],85000,null,'approach'),
  ] },
  { id:'first-row',title:'맨 앞자리 하나와 초대받는 기분',cast:['loop','musique','momo','joy','dongdong'],beats:[
    beat([
      ['loop','상상만 해봐 우리끼리 작은 공연을 하면'], ['joy','관객은 서로 하느라 아무도 무대에 못 올라감'],
      ['musique','동시에 하지 마'], ['momo','그걸 해결하네'], ['dongdong','난 춤출때 누가봐주면 더잘함ㅋㅋ'],
    ],18000),
    beat([
      ['joy','알지. 카메라 켜면 제일 먼저 확인하잖아'], ['dongdong','누가찍는지 봐야지'],
      ['momo','아직 그 영상 얘기 유효하구나'], ['loop','이 방은 후속편이 계속나옴'],
      ['musique','다음 곡이나 정해'],
    ],23000,'지민·다인의 카메라 농담이 나중의 공연 상상에서도 다시 이어졌다.'),
    beat([
      ['momo','{nickname}는 여기서 누구 무대가 제일 궁금해?'],
      ['joy','솔직하게 말해ㅋㅋ 상처는 본인이 알아서'], ['dongdong','난 괜차나'],
      ['joy','아직 선택도 안 했는데 왜 먼저 말해'], ['loop','일단 맨앞자리 하나 남겨둠'],
      ['musique','공연부터 만들고'],
    ],60000,null,'stage'),
  ] },
];

const choiceCards = {
  side: { pattern:/(?:지민|다인)(?:이)?\s*(?:편|쪽)|(?:난|나는|전|저는)\s*(?:지민|다인)/, options:{
    joy:[['joy','좋아 {nickname} 내 편 확보ㅋㅋ'],['dongdong','나 아직 아무것도 안햇는데ㅋㅋ']],
    dongdong:[['dongdong','오 {nickname} 안목잇네ㅋㅋ'],['joy','처음부터 쉽지 않은 신입이네ㅋㅋ']],
  } },
  camera:{pattern:/찍(?:는|히는)|카메라|촬영|사진/,options:{
    behind:[['joy','찍는 쪽이구나ㅋㅋ 동료 발견'],['cell','보는 취향도 좀 궁금하네']],
    front:[['cell','찍히는 쪽이구나. 본인이 좋아하는 각도 있으면 좋지'],['joy','일단 다인 카메라 독점 끝ㅋㅋ']],
  }},
  song:{pattern:/목소리|가사/,options:{
    voice:[['momo','목소리 먼저 듣는구나. 그럼 첫 소절 더 신경 쓰이겠는데ㅋㅋ'],['musique','안 꾸민 목소리도 괜찮던데']],
    lyrics:[['musique','가사는 오래 남지'],['momo','{nickname}한테는 가사도 대충 못 보내겠다ㅋㅋ']],
  }},
  photo:{pattern:/자연스러운|자연스럽|준비|안 찍|안찍/,options:{
    natural:[['cell','자연스러운 쪽이구나. 표정 바뀌는 순간이 좋더라'],['seori','지우라고 하면 지워주는 것도 중요해.']],
    prepared:[['cell','준비하고 찍는 쪽. 본인이 편한 게 제일 중요하지']],
    none:[['seori','나랑 같은 편이네.'],['cell','그럼 그냥 같이 보는 걸로.']],
  }},
  bread:{pattern:/소금빵.*(?:좋아|싫어)|(?:좋아|싫어).*소금빵/,options:{
    yes:[['seori','소금빵 좋아하는구나. 기억해둘게.'],['momo','서아 지금 취향 메모장 폈다ㅋㅋ']],
    no:[['seori','소금빵은 빼둘게.'],['momo','빵 얘기는 서아가 꽤 진심이야ㅋㅋ']],
  }},
};

export function renderStoryText(text, nickname) {
  const last=String(nickname).codePointAt(String(nickname).length-1);
  const final=last>=0xAC00 && last<=0xD7A3 && (last-0xAC00)%28!==0;
  for(const [a,b] of [['은','는'],['이','가'],['을','를'],['과','와']]) {
    text=text.replaceAll(`{nickname}${a}`,`${nickname}${final?a:b}`).replaceAll(`{nickname}${b}`,`${nickname}${final?a:b}`);
  }
  return text.replaceAll('{nickname}',nickname);
}

export function createStory(now) {
  return { version:1, episode:0, beat:0, line:0, nextAt:now+1200, startedAt:now, memories:[], choice:null, choices:{}, greeted:false, finished:false };
}
export function storyView(story, now = Date.now()) {
  const ep=episodes[story?.visibleEpisode ?? story?.episode] || episodes[0];
  return { id:ep.id, title:ep.title, topic:ep.title, cast:ep.cast, day:story ? Math.max(1,Math.floor((now-story.startedAt)/86400000)+1) : 1 };
}
export function storyContext(story, cast, attention = {}) {
  return { situation:storyView(story).topic,
    // Relationships are authored public background, not access to another character's DM.
    relationships:socialLinks.filter(link=>link.members.some(id=>cast.includes(id))),
    witnessed_memories:story?.memories || [], player_choices:story?.choices || {}, attention,
    rule:'관계는 확정 커플이 아니다. 유저의 반응과 취향을 알게 되면 호기심을 보이되 첫 인사부터 전원 호감이나 질투를 만들지 않는다. 다른 인물과의 썸을 유저의 경쟁 과제로 만들지 않는다.' };
}
export function advanceStory(current, now, nickname, { busyUntil = 0, pending = false } = {}) {
  const state=structuredClone(current);
  if(state.finished || pending) return {state,messages:[]};
  if(busyUntil>now) {state.nextAt=Math.max(state.nextAt,busyUntil+18000);return {state,messages:[]};}
  if(state.nextAt>now) return {state,messages:[]};
  const ep=episodes[state.episode], b=ep.beats[state.beat], [sender,text]=b.lines[state.line];
  state.visibleEpisode=state.episode;
  if(state.line===0)state.choice=null;
  const at=now; // Resume at a natural pace even after a long offline period: no backlog dump.
  const messages=[{sender,text:renderStoryText(text,nickname),at}];
  if(state.episode===0 && state.beat===0) state.greeted=true;
  state.line++;
  if(state.line<b.lines.length) {
    const same=b.lines[state.line][0]===sender;
    state.nextAt=now+(same?1000:2800)+(state.line%3)*550;
  } else {
    if(b.memory) state.memories=[...state.memories,b.memory].slice(-12);
    state.choice=b.choice || null;state.line=0;state.beat++;
    state.nextAt=now+b.pause;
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
  const card=choiceCards[state.choice];
  let reply=null, key=null, attentionTarget=null;
  // Only short, unambiguous replies to a choice that has actually been delivered use templates.
  if(card && !/둘\s?다|모르|별로|말고|보단|보다/.test(text) && (state.choice==='bread' || !/싫|아니|아닌|별로|안\s?좋/.test(text)) && text.length<=55 && !/[?？]|왜|뭐|어떻게|근데|하지만/.test(text) && card.pattern.test(text)) {
    if(state.choice==='side') key=text.includes('지민')&&!text.includes('다인')?'joy':text.includes('다인')&&!text.includes('지민')?'dongdong':null;
    if(state.choice==='camera') key=/찍히는/.test(text)?'front':/찍는/.test(text)?'behind':null;
    if(state.choice==='song') key=/목소리/.test(text)&&!/가사/.test(text)?'voice':/가사/.test(text)&&!/목소리/.test(text)?'lyrics':null;
    if(state.choice==='photo') key=/안\s?찍/.test(text)?'none':/자연/.test(text)?'natural':/준비/.test(text)?'prepared':null;
    if(state.choice==='bread') key=/싫어|안 좋아|안좋아|좋아하지\s?않/.test(text)?'no':/좋아/.test(text)?'yes':null;
    if(key && card.options[key]) {
      reply=card.options[key];attentionTarget=reply[0][0];state.choices[state.choice]={option:key,evidence:text};state.choice=null;
    }
  }
  if(!reply && !state.welcomeReply && state.episode===0 && /^(?:(?:다들|모두)\s*)?(?:안녕(?:하세요)?|반가워(?:요)?|하이|잘\s?부탁해(?:요)?)[!~.ㅋㅎ\s]*$/.test(text)) {
    reply=[['joy','{nickname} 안녕ㅋㅋ 기다렸어'],['dan','반가워. 여기서는 편하게 얘기해도 돼']];state.greeted=true;state.welcomeReply=true;
  }
  // Abandon only the rest of the current conversational beat, not the entire episode.
  // A new beat starts with its own subject; a dangling punchline never follows the user's unrelated turn.
  if(state.line>0 || reply && state.episode===0 && state.beat===0) {
    state.line=0;state.beat++;
    if(state.beat>=episodes[state.episode].beats.length){state.beat=0;if(state.episode<episodes.length-1)state.episode++;else state.finished=true;}
  }
  if(!state.finished) state.nextAt=now+45000;
  return {state,reply,attentionTarget};
}
export function attentionLevel(relation) {
  if((relation?.familiarity || 0)>=4 && relation.interest>=7) return '서로 취향을 알아가며 더 말을 걸고 싶은 단계. 실제 공개된 유저 말에서만 세부사항을 기억한다.';
  if((relation?.familiarity || 0)>=2 && relation.interest>=3) return '몇 번 말이 통한 새 친구. 가벼운 호기심과 장난이 늘어날 수 있다.';
  return '아직 알아가는 새 친구. 환영하되 연애 감정이나 친밀한 과거를 만들지 않는다.';
}
