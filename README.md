# 공정한 온라인 퀴즈 대회

출제자가 대회를 열고, 응시자가 제한 시간(5분) 안에 4지선다를 푸는 웹 앱입니다. 시간 판정, 정답 공개, 승인 규칙은 모두 서버(DB)에서 강제합니다. 기말 과제(제출자: 1977 정지수).

- 앱: https://final-quiz-contest-skur.vercel.app
- 스택: Next.js(App Router, TypeScript) · Supabase(Auth, Postgres, RLS) · Vercel · OpenRouter(무료 모델, AI 초안)
- 푸터에 빌드 번호(`build-sha`)와 제출자(`submitter`)가 보입니다.

## 사용법 (역할별)

- **출제자**: 로그인 → 역할을 「출제자」로 선택 → 대회 개최(시각은 한국 시각) → 자료를 붙여 넣고 「AI로 문항 초안 만들기」 또는 직접 입력 → 근거와 판단 기준을 확인하고 「승인」(승인 5~20개여야 시작 가능). 대회 이름과 시작·종료 시각은 대회 화면의 「대회 이름·시각 고치기」에서 **시작 시각 전에만** 고칠 수 있고, 시작한 뒤에는 대회를 바꿀 수 없습니다. 응시 목록에서 점수와 화면을 벗어난 횟수를 봅니다.
- **응시자**: 로그인 → 역할을 「응시자」로 선택 → 대회를 열어 「응시 시작」(한 대회에 한 번, 새로 고치면 이어서 풂) → 5분 안에 「답안 제출」 → 대회 화면에서 내 점수와 순위표. 정답과 정오는 종료 시각 + 5분 뒤에 보입니다.
- **외부인**: 로그인 없이 대회 목록, 대회 화면, 순위표만 볼 수 있습니다.

로그인은 깃허브 또는 이메일·비밀번호(채점용 계정)입니다. 역할은 한 번 정하면 바꿀 수 없고, 출제자는 자기 대회에 응시할 수 없습니다.

**주의(여러 계정으로 시험할 때)**: 로그인 정보(쿠키)는 같은 브라우저의 모든 탭이 함께 씁니다. 한 탭에서 다른 계정으로 로그인하면 다른 탭도 그 계정이 됩니다. 이 앱은 탭으로 돌아올 때 화면을 현재 계정에 맞춰 다시 받지만(응시 화면 제외), 출제자와 응시자를 번갈아 시험할 때는 시크릿 창이나 다른 브라우저 프로필로 나누는 것이 확실합니다. 어느 경우든 규칙은 DB가 실제 세션의 역할로 강제하므로, 잘못된 계정으로 누른 요청은 「막힘」으로 거절됩니다.

## 접근 제한 방식

강의 8장(RLS)과 7장(서버 코드가 선별)을 함께 씁니다. 채점 프로그램이 브라우저를 거치지 않고 REST/RPC를 직접 부를 수 있으므로, 단추 숨김이 아니라 DB에서 막습니다.

- 모든 `qz_` 테이블에 RLS를 켭니다.
- `anon`·`authenticated`의 테이블 직접 쓰기 권한을 회수합니다. 읽기는 열 단위로만 허용합니다(대회 공개 열, 내 프로필, 내 응시의 일부 열). 정답(`correct_choice`)과 자료 원문(`source_text`)은 직접 읽을 수 없습니다.
- 쓰기와 민감한 읽기는 모두 `security definer` RPC(`search_path = ''`, `auth.uid()` 검증)로만 합니다. 오류는 `BLOCKED:코드`로 나가고 화면에서 「막힘: …」으로 보입니다.
- 트리거가 한 겹 더 막습니다(시작 뒤 수정 금지, 승인 규칙 4가지 검증, 응시·답안 변경 방지).
- 시간은 모두 DB의 `now()` 기준입니다. 클라이언트가 보낸 시각·점수·역할·정답 여부는 믿지 않습니다.
- 응답 헤더에 `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`를 붙여 다른 사이트가 앱을 프레임에 넣는 것(클릭재킹)을 막습니다(`next.config.ts`).

## DB 구조와 바꾼 점

테이블 5개(모두 `qz_` 접두사): `qz_profiles`, `qz_contests`, `qz_questions`, `qz_attempts`, `qz_responses`. 전체 정의는 [db/schema.sql](db/schema.sql), ER 다이어그램은 [docs/DESIGN.md](docs/DESIGN.md)에 있습니다.

공고 2.7.3항의 필수 열 외에 **추가한 열**:

| 테이블 | 추가한 열 | 용도 |
|---|---|---|
| `qz_profiles` | `created_at` | 생성 시각 |
| `qz_contests` | `source_text`, `created_at` | 출제자가 붙여 넣은 자료(근거 문장 검증용), 생성 시각 |
| `qz_questions` | `criterion`, `evidence`, `evidence_source`, `created_at` | 판단 기준, 근거 문장, 근거의 출처(승인 규칙 4가지용) |
| `qz_attempts` | `leave_count`, `question_order`, `choice_perms` | 화면 이탈 횟수, 응시자별 문항 순서, 응시자별 선택지 순서 |

`qz_responses.choice`는 섞기 전 원래 선택지 번호입니다.

## 문서 경로 (단계별, 모두 기본 경로)

| 문서 | 경로 |
|---|---|
| 공고 원문 | `docs/기말 과제 공고 261126.md` |
| PRD | `docs/PRD.md` |
| 설계 | `docs/DESIGN.md` |
| 구현 계획 | `docs/PLAN.md` |
| 시험 계획 | `docs/TEST-PLAN.md` |
| 시험 결과 | `docs/test-results/` |
| 보고서 초안·메모 | `docs/report/`, `docs/REPORT-TODO.md` |
| 작업 규칙 | `CLAUDE.md` |
| 커스텀 명령어 | `.claude/commands/` (`check-testids`, `rules-audit`) |
| 서브에이전트 | `.claude/agents/` (`reviewer-security`, `reviewer-rules`) |
| 스킬 | `.claude/skills/rls-attack-check/` |

## 환경 변수

`.env.example`을 `.env.local`로 복사해 채웁니다. 값은 저장소에 넣지 않습니다.

| 이름 | 위치 | 설명 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 브라우저·서버 | Supabase 프로젝트 주소 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 브라우저·서버 | publishable 키(공개용) |
| `OPENROUTER_API_KEY` | **서버 전용** | AI 초안용. 없으면 AI 초안은 「실패」로 안내하고 직접 입력으로 대체 |
| `OPENROUTER_MODEL` | 서버 전용(선택) | 쉼표로 여러 개. **무료 모델(`:free`, `openrouter/free`)만 받아들임** |

## 개발

```bash
npm install
npm run dev -- -p 3200   # http://localhost:3200
npm run lint && npx tsc --noEmit && npm run build
```

## 채점용 표지

화면의 `data-testid`는 공고 2.6절 이름 그대로입니다. 바꾸지 않았습니다. 공고에 없는 표지는 공고 2.6.5항이 허용한 범위에서 두 가지를 더 썼습니다: 승인된 문항의 승인 취소 단추 `question-unapprove`, 시작 전 대회 수정 칸 `contest-edit-title`·`contest-edit-starts`·`contest-edit-ends`·`contest-edit-save`(공고의 `contest-*`와 겹치지 않게 이름을 달리함). 결과 메시지(`result`)는 화면마다 하나이며 말머리는 「제출」, 「지각」, 「막힘」, 「실패」를 씁니다.
