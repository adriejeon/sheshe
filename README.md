# sheshe.

**우리끼리 쉬쉬하는 사이** — 성인 GL AI 단톡 모바일 웹 프로토타입.

## 실행

Node.js 24 이상에서 별도 패키지 설치 없이 실행합니다. Mac에서는 폴더 안의 **쉬쉬 실행.command**를 더블클릭하면 됩니다. 열린 실행 창에서 Control + C를 누르면 종료됩니다.

```sh
npm run dev
```

컴퓨터: http://localhost:3000

같은 와이파이의 휴대폰: 실행 시 표시되는 `Network` 주소를 열면 됩니다. 외부의 친구들에게 공유할 인터넷 주소는 아직 배포하지 않았습니다.

## 실행 모드

| 모드 | 실행 | 저장 | AI |
| --- | --- | --- | --- |
| 로컬 서버 | `npm run dev` | `data/sheshe.sqlite` | `.env.local`의 키(없으면 데모) |
| Pages 데모 | `npm run build:pages` | 방문자 브라우저(localStorage) | 항상 데모 |
| Pages + Supabase | `npm run build:pages:supabase` | Supabase Postgres | Edge Function의 Secrets(없으면 데모) |

화면의 ‘데모’ 표시는 세 모드 모두 서버가 알려 주는 값(`mode`)을 따릅니다. 로컬 SQLite 데이터는 Supabase로 올라가지 않습니다.

## GitHub Pages + Supabase

구조: 브라우저(GitHub Pages) → Supabase Auth 익명 로그인 → Edge Function `api` → Postgres(`sheshe_*` 테이블·함수) / OpenAI.

- `supabase/migrations/` — 테이블, RLS, 한도·중복 요청을 원자적으로 처리하는 함수. 새 객체만 만들고 기존 것은 건드리지 않습니다.
- `supabase/functions/api/` — 기존 `/api/*`와 같은 응답. 사용자 토큰을 검증하고, 사용자 ID는 토큰에서만 얻습니다.
- `supabase/functions/_shared/generated/` — `public/core.js`와 캐릭터 카드의 복사본. `npm run sync:functions`로 갱신합니다.
- 브라우저에는 프로젝트 URL과 publishable 키만 들어갑니다. 비공개 캐릭터 카드와 OpenAI 키는 함수 안에만 있습니다.

### 처음 한 번

1. Supabase 대시보드 → Authentication → Sign In / Providers에서 **익명 로그인 허용**을 켭니다. 꺼져 있으면 앱이 "연결을 확인해줘."에서 멈춥니다.
2. 프로젝트 연결과 DB 반영:
   ```sh
   supabase login
   supabase link --project-ref <project-ref>
   supabase db push --dry-run   # 적용될 마이그레이션 확인
   supabase db push
   ```
3. Secrets 등록(값은 터미널에서 직접 입력, 파일·채팅에 남기지 않기):
   ```sh
   supabase secrets set OPENAI_API_KEY=<새 키> OPENAI_MODEL=gpt-6-luna MAX_SESSION_CALLS=100 MAX_DAILY_CALLS=6000
   ```
   `OPENAI_API_KEY`를 등록하지 않으면 데모 답장으로 동작합니다. 설정 이름은 `.env.example`에 있습니다.
4. 함수 배포:
   ```sh
   npm run sync:functions
   supabase functions deploy api
   ```
5. 프런트엔드 빌드와 배포: `.env.pages`에 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`를 넣고
   ```sh
   npm run build:pages:supabase
   git add docs && git commit -m "Supabase 연결 빌드" && git push
   ```

이후 `public/`을 고치면 5번, `public/core.js`·캐릭터 카드·`supabase/functions`를 고치면 4번을 다시 합니다.

### 알아 둘 점

- 익명 사용자는 브라우저에 저장된 토큰으로 이어집니다. 브라우저 데이터를 지우면 새 사용자로 시작합니다.
- 익명 계정을 새로 만들면 사용자별 한도는 새로 시작하므로, 비용 상한은 전체 한도(`MAX_DAILY_CALLS`)가 지킵니다. 익명 로그인은 기본적으로 IP당 시간당 30회로 제한됩니다(Authentication → Rate Limits).
- CAPTCHA를 켜려면 클라이언트가 토큰을 보내도록 코드를 먼저 바꿔야 합니다. 지금 켜면 로그인이 막힙니다.
- 허용 출처를 바꾸려면 `ALLOWED_ORIGINS` Secret을 등록합니다(쉼표로 구분).
- 후기는 `sheshe_feedback` 테이블에서 볼 수 있습니다.

### 테스트

```sh
npm test            # 기존 로컬 서버(Node)
npm run test:supabase   # 마이그레이션·RLS·한도·중복 요청·인증·CORS (Deno + PGlite, 원격·유료 호출 없음)
```

## Pages 데모 (서버 없음)

`npm run build:pages`는 서버 없이 브라우저 안에서 같은 로직을 돌리는 데모를 `docs/`에 만듭니다. 대화·프로필·후기는 방문자 브라우저에만 남고 수집되지 않으며, 항상 데모 답장으로 동작합니다.

## 실제 AI 연결

키가 없으면 **데모 모드**로 실행됩니다. 준비된 대사로 단톡, 선톡, 개인톡, 프로필 기능을 먼저 볼 수 있습니다. 데모는 실제 자유 대화의 품질을 평가하는 용도가 아닙니다.

대화에 붙여 넣었던 키는 폐기하고 새 키를 사용하세요. 새 키를 채팅에 보내지 말고, 아래처럼 컴퓨터의 환경 파일에 직접 넣습니다.

1. 폴더 안에 준비한 `.env.local`을 엽니다. 이 파일이 없으면 `.env.example`을 `.env.local`이라는 이름으로 복사합니다.
2. `.env.local`의 `OPENAI_API_KEY=` 뒤에 새 키를 입력합니다.
3. 서버를 다시 실행합니다.

모델 기본값은 `gpt-6-luna`입니다. `OPENAI_MODEL`로 변경할 수 있습니다. Responses API와 JSON 형식 응답을 사용하며 `store:false`를 전달합니다. 연결 오류 시 다른 유료 모델로 자동 변경하지 않습니다. 키는 서버에서만 사용하고 브라우저에 전달하지 않습니다.

## 체험 흐름

- 대화명을 정하고 단톡에 입장합니다. 프로필 사진·대화명·상태 메시지는 내 프로필에서 수정할 수 있습니다.
- 새로 입장하면 이름을 부르는 환영 인사와 캐릭터끼리 이어가는 에피소드가 시간 간격을 두고 도착합니다. 시간대를 넘기는 버튼은 없습니다. 유저가 말을 걸면 그 말을 먼저 받습니다.
- 단톡에서 나타난 대화 방식과 각자의 선호가 맞으면 먼저 개인톡이 옵니다. 선톡은 체험 중 최대 두 명, 최소 세 턴 간격으로 제한했습니다. 채은은 먼저 연락하지 않습니다.
- 친구의 사진을 누르면 프로필, 다시 누르면 큰 사진이 열립니다. 친구 이름을 나에게 보이는 별명으로 저장할 수 있습니다.
- 개인톡은 먼저 열 수도 있습니다. 길게 누르거나 우클릭하면 답장·복사가 나옵니다.
- 내 프로필의 ‘써보니 어땠어?’에서 캐릭터 선호와 후기를 남길 수 있습니다.

## 단톡 시나리오와 말투

입장·시간 이동 때 AI 없이 추가되는 고정 대화는 4개 장면, 68개 메시지입니다. 자세한 대사와 참여 지점은 `design/group_scenarios.v1.md`에 있습니다. 사용자의 자유 메시지는 기존처럼 AI가 답하고, 실제 교류에 따른 관심이 쌓이면 개인톡 후보가 됩니다. 고정 대화를 읽는 것만으로 호감은 오르지 않습니다.

말투 규칙은 `supabase/functions/_shared/ai.js`, 인물별 말투는 `design/runtime_character_cards.v1.json`에 있습니다. 원본 대화는 모델 입력이나 정적 배포에 포함하지 않습니다. 저장된 과거 메시지는 그대로 두며 새 사용자·다음 장면부터 새 고정 대화가 적용됩니다. Supabase에서 새 대사와 말투를 쓰려면 `npm run sync:functions` 후 `supabase functions deploy api`가 필요합니다.

## 저장과 비용 제어

SQLite 데이터는 `data/sheshe.sqlite`에 저장됩니다. 브라우저별 쿠키로 대화가 분리되고 새로고침 후에도 이어집니다. 로그인이나 여러 기기 간 동기화는 없는 초기 체험판입니다. 피드백도 이 데이터베이스에 저장됩니다. 삭제 전 백업하려면 서버를 멈춘 뒤 `data` 폴더 전체를 복사하세요.

기본 한도는 브라우저당 하루 AI 호출 100회, 전체 하루 6,000회입니다. 한 번의 단톡 전송은 보통 1회, 선톡 발생 시 1회가 더 쓰입니다. 실패한 호출도 한도에 포함합니다. `MAX_SESSION_CALLS`와 `MAX_DAILY_CALLS`로 조절할 수 있습니다. 브라우저 쿠키는 계정 인증이 아니므로 공개 서비스 전에는 로그인·서버 전체 예산 제한을 추가해야 합니다. 공급자 측 프로젝트 지출 제한도 별도로 설정하세요.

단톡 생성에는 공개 카드와 최근 단톡만, 개인톡에는 해당 캐릭터의 비공개 카드·최근 개인톡·공개 단톡만 전달합니다. 다른 캐릭터의 개인톡은 전달하지 않습니다. 원본 카카오톡 기록은 제공 페이지나 AI 요청에 포함하지 않습니다. `public` 폴더만 웹에 노출합니다.

현재 일정은 4개 시간대의 체험용 장면입니다. 앱을 닫은 동안의 자동 대화나 휴대폰 푸시 알림은 구현하지 않았습니다. 사용자가 대화를 나누거나 시간대를 넘길 때 이야기가 진행됩니다. 로맨스 선호는 대화 신호에 따른 초기 규칙이며 실제 연애 감정이나 교제를 자동 확정하지 않습니다.

## 확인

```sh
npm test
```

테스트는 실제 API 키를 쓰지 않습니다.

캐릭터 설정: `design/runtime_character_cards.v1.json`와 `design/characters.v1.json`.
얼굴 이미지는 실제 지인의 사진이 아닌 생성한 가상 인물입니다. 생성 프롬프트: `public/avatars/prompts.md` (built-in image generation).

## 2026-12-21 체험 개선

- 기존 이름을 유지하고 전원 21~25세로 개편. 프로듀서, 크리에이터, 댄서, 밴드 기타리스트, 모델, 웹툰 작가, 뮤지컬 배우, 승무원, DJ, 연습생으로 설정·사진을 갱신했다. 전체 설정은 `design/cast_overview.md`, 이미지 생성 프롬프트는 `public/avatars/prompts.md`에 있다.
- `public/core.js`의 `replyRhythms`가 캐릭터별 속도와 말풍선 습관을 정한다. 체험용으로 시간을 압축해 첫 답장은 대체로 1~28초, 작업·부재 때는 5~75초이며 AI 생성 시간은 별도다. 연속 말풍선은 대체로 0.3~3.5초 간격이다.
- 로컬 SQLite, 브라우저 저장 데모, Supabase 모두 미도착 답장을 저장한다. 새 메시지는 해당 방의 남은 답장을 취소하고 실제로 도착한 대화부터 다시 생성한다. 장면 이동은 단톡의 미도착 답장을 취소한다. 재접속 시 도착 시간이 지난 답장을 순서대로 공개한다. 앱을 닫아 둔 동안 푸시 알림을 보내는 기능은 포함하지 않는다.
- 대화방 입장 시 첫 미확인 메시지 위에 ‘여기까지 읽은 메시지’를 표시한다. 보이는 범위까지만 읽음을 확인하고 이전 대화를 읽는 동안 새 메시지가 와도 화면 위치를 유지한다.
- AI 입력은 현재 개인톡·단톡과 직접 인용한 메시지를 구분한다. 이름을 부른 인물은 현재 장면 밖이어도 답할 수 있다. 데모 답장은 정해진 표현이므로 자유 대화 품질은 실제 AI 모드에서 별도 확인해야 한다.

기존 Supabase 배포에 적용할 때는 **먼저** `supabase db push`로 `20261221000000_reply_outbox.sql`을 반영하고 `npm run sync:functions` → `supabase functions deploy api` → `npm run build:pages:supabase` 순서로 갱신한다. 이전 대화는 지우지 않으며 새 설정은 다음 생성부터 적용된다. 로컬 SQLite와 브라우저 저장 데모는 별도 데이터 초기화 없이 동작한다.

## 2026-12-22 자동 대화 · 시즌 1

수동 장면 전환은 실사용에서 제거했습니다. `public/story.js`가 환영부터 이어지는 9개 에피소드, 공개 관계망, 도착 간격과 중간 개입을 관리합니다. 전체 대사·비용·진행 방식은 `design/story-season-01.md`에 있습니다. `public/core.js`의 과거 4개 장면은 호환 테스트에서만 사용합니다. 자동 대사에는 AI 호출이 없으며 자유 대화와 선택적 선톡에는 기존 호출 한도가 적용됩니다.

진행 위치는 SQLite의 sessions.story, 브라우저 저장의 story, Supabase의 sheshe_sessions.story에 저장합니다. Supabase는 상태 비교와 메시지 삽입을 한 트랜잭션으로 처리해 동시 조회에서도 중복 전송하지 않습니다. 앱이 닫혀 있는 동안 푸시하는 기능은 추가하지 않았으며, 재접속 시 한 줄씩 이어갑니다. 이전 대화는 지우지 않고 새 버전 첫 접속에서 환영 에피소드를 시작합니다.

배포 순서: `supabase db push`로 `20261222000000_autonomous_story.sql` 적용 → `npm run sync:functions` → `supabase functions deploy api` → `npm run build:pages:supabase` → 정적 사이트 배포. 새 서버·함수는 마이그레이션 이후 배포해야 합니다. Supabase 정적 번들에는 미공개 에피소드 모듈을 넣지 않습니다.

## 프로필 표현 · v0.6

사용자가 설정하기 전의 프로필은 대화명·상태 메시지·사진이 비어 있다. 이전 버전의 미설정 기본값도 읽을 때 비워서 보여주고, 사용자가 저장한 프로필은 유지한다. 기본 아이콘은 대화명의 최대 두 글자를 표시하며, 이모지나 결합 문자를 중간에서 자르지 않는다. 캐릭터 이름과 상태 문구는 일상적으로 정리했고 여성스러운 단발·중단발·긴머리를 섞은 프로필 사진으로 교체했다. 얼굴별 프롬프트와 파일 경로는 public/avatars/prompts.md에 기록한다.

### 사진 재제작 · v0.8

최신 여자 아이돌의 공개 뷰티 사진을 먼저 확인하고, 얼굴을 복제하지 않은 새로운 가상 인물 10명을 제작했다. 조화로운 이목구비와 아름다운 인상을 우선하고 눈매·얼굴 길이·입술·표정·헤어스타일로 차이를 준다. 단발 3명·중단발 3명·긴머리 4명이며 동물상은 인간 얼굴의 인상으로 표현한다. 참고 자료와 해석은 design/portrait-references.v0.8.md, 비교 이미지는 design/assets/portraits/cast-v0.8.jpg, 정확한 생성 프롬프트는 public/avatars/prompts.md에 있다.

### 얼굴 구분 보완 · v0.9

지민·다인·다은·서아·지우를 새로 제작했다. 얼굴 길이와 볼·턱 비율, 눈꺼풀 선과 눈매, 눈썹, 코, 입매를 인물별로 구분한다. 나머지 5명의 사진과 모든 캐릭터의 이름·나이·성격·관계 설정은 유지한다. 전체 비교는 design/assets/portraits/cast-v0.9.jpg, 주요 3명 비교는 design/assets/portraits/trio-v0.9.jpg, 설계 기준은 design/portrait-distinction.v0.9.md에 있다.

### 얼굴 비율 보완 · v0.10

지민의 볼·턱 아래 볼륨을 줄이고 다은의 중안부·아래 얼굴을 짧고 균형 있게 편집했다. 다른 8명의 사진은 유지한다. 전체 비교: design/assets/portraits/cast-v0.10.jpg. 정확한 편집 프롬프트: public/avatars/prompts.md.

### 판타지 AI 인플루언서 프로필 · v0.11

사용자 요청에 따라 전원 사진을 초현실적으로 화려한 럭셔리 AI 인플루언서 미감으로 새로 제작했다. 인물별 얼굴 구조·눈매·입매·헤어·색감을 구분한다. 전체 비교는 design/assets/portraits/cast-v0.11.jpg, 제작 기준은 design/portrait-direction.v0.11.md, 정확한 프롬프트는 public/avatars/prompts.md에 있다.

### 얼굴과 일상 스타일 · v0.12

v0.11의 판타지 수준 얼굴을 보존하는 이미지 편집으로 옷·헤어·액세서리·배경을 평범한 일상 스타일로 변경했다. 전체 비교: design/assets/portraits/cast-v0.12.jpg. 편집 입력 원본: design/assets/portraits/archive-v0.11/. 정확한 프롬프트: public/avatars/prompts.md.

### 자연스러운 실사 프로필 · v0.13

인물별 인상과 일상복을 유지하면서 눈·홍채 크기, 턱 비율, 피부 질감과 광택을 실제 사람의 사진처럼 조정했다. 전체 비교: design/assets/portraits/cast-v0.13.jpg. 정확한 편집 프롬프트: public/avatars/prompts.md.

### 얼굴·각도·구도 구분 · v0.14

10명을 각각 새로운 얼굴 구조와 촬영 구성으로 재제작했다. 셀카·전신·상반신·측면·앉은 자세·어깨 너머 사진을 섞고, 카메라 높이·시선·화면 배치도 구분한다. 전체 비교는 design/assets/portraits/cast-v0.14.jpg, 계획은 design/portrait-plan.v0.14.md, 최종 프롬프트는 public/avatars/prompts.md에 있다.
