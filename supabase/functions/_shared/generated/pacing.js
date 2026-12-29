// 자동 생성 파일 — scripts/sync-functions.mjs 가 만든다. 직접 고치지 말 것.
// 말풍선이 언제 도착하고 언제부터 "입력 중"으로 보이는지 정하는 유일한 곳.
// 자동 대화(story.js)와 생성 답장(planReplies)이 같은 계산을 쓴다. 대사와 성격은 건드리지 않는다.
//
// 한 말풍선의 도착까지를 네 구간으로 나눈다.
//   read   앞 사람의 말을 읽는 시간 (앞말 길이에 비례, 읽는 사람 속도)
//   think  답을 고르거나 머뭇거리는 시간 (맞장구 < 보통 < 긴 의견·연애 이야기)
//   type   실제로 입력하는 시간 (한글 자모 타수, 문장 사이 쉼, 인물별 타자 속도)
//   burst  같은 사람이 다음 말풍선을 이어 보낼 때의 짧은 틈 (read·think 대신)
// 입력 중 표시는 type 구간에만 켠다. 이 값은 실제 키 입력이 아니라 도착 일정에서 추정한 연출이다.

// 체험용으로 압축한 시간. first/busy는 알림 확인까지의 생활 리듬이다.
// 인물별 차이는 유지하며 단톡·개인톡 모두 빠르게 답한다. AI 문맥에도 같은 값을 전달한다.
export const replyRhythms = {
  momo: { style: 'mixed', first: [1000, 2800], busy: [4500, 9000], gap: [800, 1900], maxBubbles: 3 },
  joy: { style: 'burst', first: [400, 1000], busy: [1200, 2800], gap: [350, 1100], maxBubbles: 4 },
  dongdong: { style: 'burst', first: [1200, 3000], busy: [5000, 10000], gap: [400, 1300], maxBubbles: 4 },
  musique: { style: 'compact', first: [1800, 3600], busy: [6000, 11000], gap: [1400, 2800], maxBubbles: 2 },
  cell: { style: 'collected', first: [2000, 4200], busy: [6000, 12000], gap: [1800, 3500], maxBubbles: 1 },
  jadu: { style: 'collected', first: [1800, 4000], busy: [6000, 11000], gap: [1600, 3200], maxBubbles: 1 },
  dan: { style: 'compact', first: [700, 2000], busy: [3500, 7000], gap: [900, 2000], maxBubbles: 2 },
  hoi: { style: 'collected', first: [2400, 4500], busy: [7000, 14000], gap: [1800, 3000], maxBubbles: 1 },
  loop: { style: 'burst', first: [500, 1400], busy: [3500, 8000], gap: [300, 1000], maxBubbles: 4 },
  seori: { style: 'collected', first: [1600, 3500], busy: [5000, 10000], gap: [1200, 2400], maxBubbles: 1 },
};

// 인물별 말하는 속도. 기존 답장 리듬(style)에서 이어지는 값이다.
//   keys   초당 타수(자모 기준). 연달아 보내는 사람은 빠르고, 한 번에 정리해 보내는 사람은 느리다.
//   think  머뭇거림 배수(클수록 오래 고른다)   read  읽는 시간 배수
export const paceProfiles = {
  joy: { keys: 11, think: 0.7, read: 0.85 },
  loop: { keys: 10.5, think: 0.75, read: 0.9 },
  dongdong: { keys: 10, think: 0.85, read: 0.95 },
  momo: { keys: 9.5, think: 1, read: 1 },
  dan: { keys: 9, think: 0.95, read: 1 },
  jadu: { keys: 9, think: 1.25, read: 1.05 },
  musique: { keys: 8.5, think: 1.1, read: 1.05 },
  cell: { keys: 8, think: 1.3, read: 1.1 },
  hoi: { keys: 8, think: 1.2, read: 1.1 },
  seori: { keys: 7.5, think: 1.15, read: 1.1 },
};
const DEFAULT_PACE = { keys: 9, think: 1, read: 1 };

export const LIMITS = {
  type: [700, 6500],          // 한 말풍선 입력 시간(표시가 깜빡임으로 보이지 않을 최소 길이)
  reply: [1200, 10000],        // 다른 사람의 말 뒤: 읽기+머뭇거림+입력
  burst: [1200, 5000],         // 같은 사람의 다음 말풍선
  firstLead: 15000,            // 첫 답장까지의 전체 대기 상한
};
export const QUIET = {
  afterReply: 6000,           // 생성 답장이 도착한 뒤 준비된 대화가 다시 시작하기까지
  afterQuestion: 15000,        // 답장이 사용자에게 되물었을 때
  afterUser: 18000,            // 사용자가 말한 뒤
  beatQuestion: 18000,         // 사용자에게 묻고 끝난 대화 묶음 뒤의 최소 여백
  askedUser: [5000, 8000],   // 사용자에게 물은 직후, 다른 사람이 말을 잇기 전
  breather: [800, 1400],      // 짧은 핑퐁이 세 번 이어진 뒤 숨 고르기
  resumeGrace: 20000,          // 이보다 오래 밀린 자동 대사는 "방금 돌아온 것"으로 본다
};

// 자동 단톡(준비된 대화)은 사용자가 단톡 화면을 실제로 보고 있는 동안에만 진행한다(story.js의 touchWatch).
// 생성 답장과 개인톡 선톡의 도착(outbox)에는 적용하지 않는다.
export const WATCH = {
  ttl: 12000,          // 이 시간 안에 '보는 중' 신호가 다시 오지 않으면 떠난 것으로 본다(새로고침·종료·연결 끊김)
  enter: [300, 600],   // 방에 들어오면 바로 인사를 준비한다
  lead: [1000, 2500],  // 입장 뒤 첫 말풍선까지의 연출 대기(통신 시간은 별도)
  resumeMax: 10000,    // 재입장 때 이전의 긴 휴식까지 그대로 기다리지 않는다
  keep: 60000,         // 떠난 탭의 기록을 남겨 늦게 도착한 신호를 걸러내는 시간
  viewers: 8,          // 한 세션에서 기억하는 탭 수
};

// 입장 인사는 평소 수다보다 빠르게 이어간다. 대사는 한 줄씩, 입력 중 표시는 최소 길이를 유지한다.
export const WELCOME = { speed: 0.5, gap: [1300, 2800], questionPause: 12000 };

const clamp = (n, [min, max]) => Math.max(min, Math.min(max, n));
const unit = rand => Math.max(0, Math.min(1, Number(rand()) || 0));
const between = ([min, max], rand) => min + unit(rand) * (max - min);
const jitter = (spread, rand) => 1 + (unit(rand) * 2 - 1) * spread;

// 같은 입력이면 같은 결과를 내는 난수. 자동 대화의 소폭 변동을 재조회해도 흔들리지 않게 한다.
export function seeded(key) {
  let h = 2166136261;
  for (const ch of String(key)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const COMPOUND_VOWEL = new Set([9, 10, 11, 14, 15, 16, 19]);          // ㅘㅙㅚㅝㅞㅟㅢ
const HEAVY_FINAL = new Set([2, 3, 5, 6, 9, 10, 11, 12, 13, 14, 15, 18, 20]); // 겹받침·쌍받침
// 한국어 입력 타수. 글자 수가 아니라 자모 수를 세고, ㅋㅋㅋ·!!! 같은 반복은 거의 시간이 들지 않게 한다.
export function keystrokes(text) {
  let n = 0, prev = '';
  for (const ch of String(text ?? '')) {
    const c = ch.codePointAt(0);
    if (c >= 0xAC00 && c <= 0xD7A3) {
      const s = c - 0xAC00, final = s % 28, vowel = Math.floor(s / 28) % 21;
      n += 2 + (final ? 1 : 0) + (COMPOUND_VOWEL.has(vowel) ? 0.5 : 0) + (HEAVY_FINAL.has(final) ? 0.5 : 0);
    } else if (c >= 0x3131 && c <= 0x3163) n += ch === prev ? 0.3 : 1;
    else if (/\s/.test(ch)) n += 0.5;
    else if (c > 0xFFFF) n += 2;
    else n += ch === prev ? 0.4 : 1;
    prev = ch;
  }
  return n;
}
const visible = text => String(text ?? '').replace(/\s+/g, '');
export const sentenceCount = text => String(text ?? '').split(/[.!?？…~]+(?:\s+|$)|\n+/).filter(s => s.trim()).length || 1;

const REACTION = /^(?:[ㅋㅎㅠㅜ]+|ㅇㅇ|ㅇㅋ|ㄹㅇ|ㅇㅈ|응+|웅+|어+|아+|오+|와+|헐+|엥+|음+|넹|네+|맞아|맞네|그치|그니까|그러게|인정|진짜|대박|아하|오케이|좋아|굿)[\s!?.~…ㅋㅎㅠㅜ]*$/;
const HEART = /사랑|좋아하|좋아했|연애|사귀|마음|썸|고백|헤어|이별|관계|설레|서운|결혼|보고\s?싶|연락/;
// reaction: ㅋㅋ·짧은 동의와 맞장구 / serious: 긴 의견이나 진지한 사랑·연애 이야기 / normal: 그 사이
export function messageKind(text) {
  const t = String(text ?? '').trim(), length = visible(t).length;
  if (REACTION.test(t) || visible(t.replace(/[ㅋㅎㅠㅜ!?.~…]/g, '')).length <= 3) return 'reaction';
  if (length >= 30 || HEART.test(t) && length >= 16 || sentenceCount(t) >= 2 && length >= 22) return 'serious';
  return 'normal';
}
// 핑퐁으로 볼 만큼 짧은 말.
export const isShort = text => messageKind(text) === 'reaction' || visible(text).length <= 12;
// 사용자에게 건넨 질문인지. direct는 개인톡이나 사용자 발언에 대한 답장처럼 상대가 사용자뿐일 때.
export function asksUser(text, { nickname = '', direct = false } = {}) {
  const t = String(text ?? '');
  if (!/[?？]/.test(t)) return false;
  return direct || t.includes('{nickname}') || Boolean(nickname) && t.includes(nickname);
}

const profile = id => paceProfiles[id] || DEFAULT_PACE;
export function typeMs(text, speaker, rand = Math.random) {
  const strokes = keystrokes(text), commas = (String(text ?? '').match(/[,，]/g) || []).length;
  // 길게 쓸수록 손이 풀려 글자당 시간이 조금 줄고, 문장을 넘어갈 때마다 잠깐 멈춘다.
  const ms = 1000 / profile(speaker).keys * strokes ** 0.92 + (sentenceCount(text) - 1) * 350 + commas * 150;
  return Math.round(clamp(ms * 0.6 * jitter(0.12, rand), LIMITS.type));
}
export function readMs(text, reader, rand = Math.random) {
  if (!String(text ?? '').trim()) return 0;
  return Math.round(clamp(180 + visible(text).length * 27, [300, 2000]) * profile(reader).read * jitter(0.15, rand));
}
export function thinkMs(text, speaker, rand = Math.random) {
  const kind = messageKind(text), length = visible(text).length;
  const base = kind === 'reaction' ? 250 : kind === 'normal' ? Math.min(1300, 500 + length * 12) : Math.min(3600, 1500 + length * 22);
  return Math.round(base * 0.55 * profile(speaker).think * jitter(0.22, rand));
}

// 앞 말풍선 뒤 이 말풍선이 도착하기까지. total = wait + (read + think + type).
// 입력 중 표시는 도착 직전 type 밀리초 동안만 켠다.
export function pace({ text, speaker, prevText = '', prevSpeaker = null, shortRun = 0, askedUser = false, rand = Math.random }) {
  const type = typeMs(text, speaker, rand);
  if (prevSpeaker === speaker) {
    // 이어 보내는 말풍선: 읽거나 고민하지 않고 짧게 쉰 뒤 바로 입력한다. 한꺼번에 도착하지는 않는다.
    const flow = Math.round(Math.max(LIMITS.type[0], type * 0.9));
    const pause = Math.round(between(replyRhythms[speaker]?.gap || [600, 1500], rand) * 0.6);
    const total = clamp(pause + flow, LIMITS.burst);
    const shown = Math.min(flow, total - 500); // 앞 말풍선이 도착하고 0.5초는 쉬었다가 다시 입력한다(표시가 깜빡이지 않게).
    return { read: 0, think: total - shown, type: shown, wait: 0, total };
  }
  const read = readMs(prevText, speaker, rand);
  let think = thinkMs(text, speaker, rand);
  const wait = Math.round(askedUser ? between(QUIET.askedUser, rand) : shortRun >= 3 && shortRun % 3 === 0 ? between(QUIET.breather, rand) : 0);
  const body = clamp(read + think + type, LIMITS.reply);
  think = Math.max(0, body - read - type);
  return { read, think, type: Math.min(type, body), wait, total: wait + body };
}

// 생성 답장(및 준비된 인사 답장)의 도착 계획. 내용은 서버에만 두고 도착 시각에만 공개한다.
//   cast     지금 대화 중인 인물. 그 밖의 인물은 자리를 비운 리듬(busy)으로 답한다.
//   prior    답장이 읽어야 하는 사용자 발언
//   elapsed  서버가 이미 생성에 쓴 시간. 그만큼은 기다린 것으로 쳐 대기를 두 번 더하지 않는다.
//   direct   사용자에게 직접 하는 답장(끝이 질문이면 답할 여백을 더 둔다)
export function planReplies(messages, { cast = [], now = Date.now(), random = Math.random, prior = '', elapsed = 0, direct = true, nickname = '' } = {}) {
  const seen = new Set();
  let prevAt = now, prevText = prior, prevSpeaker = 'user', run = 0;
  return messages.map((m, index) => {
    const id = m.speaker || m.sender, rhythm = replyRhythms[id] || replyRhythms.momo;
    // 접속 중이어도 가끔 작업에 집중하느라 늦게 답한다.
    const busy = !cast.includes(id) || random() < 0.12;
    const first = !seen.has(id); seen.add(id);
    const p = pace({ text: m.text, speaker: id, prevText, prevSpeaker, shortRun: run, rand: random });
    let typing_at, deliver_at;
    if (prevSpeaker === id) { deliver_at = prevAt + p.total; typing_at = deliver_at - p.type; }
    else {
      // 처음 말하는 사람은 알림을 확인하기까지의 생활 리듬이 먼저 든다.
      const notice = first ? between(busy ? rhythm.busy : rhythm.first, random) : 0;
      let lead = p.wait + p.read + p.think, type = p.type;
      if (index === 0) {
        lead = Math.min(notice + lead, LIMITS.firstLead);
        const spent = Math.max(0, Number(elapsed) || 0), over = Math.max(0, spent - lead);
        lead = Math.max(0, lead - spent);
        type = Math.max(Math.min(type, 900), type - over); // 생성이 아주 오래 걸렸어도 입력 중은 잠깐 보인다.
        typing_at = now + lead;
      } else typing_at = Math.max(now + notice, prevAt + lead); // 앞사람 말이 도착하고, 읽은 뒤에 입력을 시작한다.
      deliver_at = typing_at + type;
    }
    run = isShort(m.text) ? run + 1 : 0;
    prevAt = deliver_at; prevText = m.text; prevSpeaker = id;
    const last = index === messages.length - 1;
    return { ...m, deliver_at: Math.round(deliver_at), typing_at: Math.round(typing_at),
      quiet_ms: last && asksUser(m.text, { nickname, direct }) ? QUIET.afterQuestion : QUIET.afterReply };
  });
}

// 브라우저에 내려보내는 입력 중 구간: 방마다 가장 먼저 도착할 한 건의 인물과 시각만 남긴다.
// 대사 내용은 받지도 돌려주지도 않는다. 너무 짧아 깜빡임으로 보일 구간은 버린다.
export function scheduledTyping(rows) {
  const byThread = new Map();
  for (const row of rows) {
    // 입력 시작 시각이 없는 예약(이전 버전에서 만든 것)은 표시 없이 도착만 한다.
    if (!row || !row.sender || !row.threadId || row.from == null || row.until == null) continue;
    const until = Number(row.until), from = Math.max(Number(row.from), until - LIMITS.type[1]);
    if (!Number.isFinite(from) || !Number.isFinite(until) || until - from < 300) continue;
    const current = byThread.get(row.threadId);
    // auto: 준비된 대화의 입력 중. 화면은 단톡을 보고 있을 때만 이 표시를 쓴다.
    if (!current || until < current.until) byThread.set(row.threadId, { threadId: row.threadId, sender: row.sender, from, until, ...(row.auto ? { auto: true } : {}) });
  }
  return [...byThread.values()];
}
