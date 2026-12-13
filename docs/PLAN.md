# 기말 과제 구현 계획: 공정한 온라인 퀴즈 대회 웹 앱

작성: 2026-12-13 14:20 (KST)

> 실행: superpowers:executing-plans 로 단계별 진행. 체크박스로 추적함.

**목표:** 출제자가 대회를 열고, 응시자가 5분 제한으로 풀고, 순위표가 나오는 Next.js + Supabase 앱을 Vercel에 배포한다.
**구조:** Next.js(App Router) + Supabase(깃허브/이메일 로그인, RLS). 시간·점수·정답 공개 같은 규칙은 DB의 `security definer` 함수(RPC)에서 서버 시각으로 강제한다. 브라우저는 테이블을 직접 쓰지 않고 RPC만 부른다.
**스택:** Next.js, TypeScript, `@supabase/ssr`, OpenRouter(AI 초안), Playwright(시험), Vercel.
**명세:** `docs/기말 과제 공고 261126.md` (공고)

## 시간표 (마감 12/14 월 23:59, 지금 12/13 14:20 → 약 33시간)

| 시각 | 할 일 |
|---|---|
| 12/13 오후 | Phase 0~2: 저장소, 문서(PRD/DESIGN/TEST-PLAN), DB 스키마·RLS |
| 12/13 밤 | Phase 3~4: 앱 기능, 표지, 배포 |
| 12/14 오전 | Phase 5: 규칙·허점 시험, 클로드 오류 찾기·증거 |
| 12/14 오후 | Phase 6: 보고서, README, 제출물 |
| 12/14 21:00 | 태그 `final`, zip, 제출. 23:59 전에 끝낼 것 |

## 사용자 본인만 할 수 있는 일 (클로드가 대신하면 안 됨)

- [ ] 깃허브 저장소 새로 만들기(비공개), GitHub OAuth App 만들기
- [ ] Supabase 프로젝트 준비, Vercel 연결, 환경 변수 입력(키는 서버 변수에만)
- [ ] 11/27 e-class 쪽지의 채점용 비밀번호 5개 확인 (이 값을 대화에 붙이지 말고 계정 생성 스크립트의 환경 변수로만 사용)
- [ ] 학번·이름(`submitter`, 보고서 표지)
- [ ] 클로드가 실제로 틀린 순간의 대화 화면 캡처, 세션 내보내기 zip
- [ ] 12/15 08:00 전 저장소 공개 전환, 채점 기간 DB 일시정지 방지

## 전역 제약 (공고에서 그대로)

- 테이블 이름은 `qz_` 접두사. 필수 열: `qz_profiles(user_id, display_name, role)`, `qz_contests(id, setter_id, title, starts_at, ends_at)`, `qz_questions(id, contest_id, body, choices, correct_choice, approved)`, `qz_attempts(id, contest_id, player_id, started_at, submitted_at, score)`, `qz_responses(attempt_id, question_id, choice)`
- 대회 길이 6분~24시간, 시작은 지금 이후. 승인 문항 5~20개일 때만 응시 시작. 시작 시각 이후 대회·문항 변경 전면 금지
- 제한 시간 5분(서버 시각). 지각 제출은 0점이며 `result`에 「지각」. 순위표엔 제한 안 제출만
- 정답 공개 시각 = `ends_at` + 5분. 그 전엔 출제자 외 정답·맞고 틀림 노출 금지
- 동점: 점수 내림차순, `elapsed`(초, 소수 버림) 오름차순, 완전 동점은 같은 순위(1,1,3)
- 순위표에 이메일 금지. `rank/score/elapsed`는 숫자만
- 역할은 한 번 정하면 변경 불가. 출제자는 자기 대회 응시 불가
- 시각 입력은 한국 시각(+09:00)으로 해석 (Vercel 서버 시간대는 UTC이므로 명시 변환)
- 푸터에 `build-sha`(`NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 앞 7자리)와 `submitter` (로그인 전 첫 화면 포함)
- 비밀 키(OpenRouter, secret, DB 비밀번호)는 커밋·브라우저 노출 금지 (위반 시 -5점)
- 실제 사람의 이름·학번을 문항·계정·캡처에 쓰지 말 것 (제출자 본인 제외)
- 마감 후에는 main 커밋, DB 정책 변경, Vercel 설정 변경 금지

## 검토 초점 (공고가 말하지 않지만 깨지기 쉬운 곳)

- 응시 중 새로고침·재진입이 새 응시를 만들지 않는가 (`unique(contest_id, player_id)`)
- 클라이언트가 보낸 시각·점수·역할을 믿지 않는가 (점수는 서버가 채점)
- `qz_questions.correct_choice`를 응시자·외부인이 직접 SELECT 못 하는가 (컬럼 권한 또는 별도 뷰/RPC)
- 선택지 섞기를 해도 `choice`는 섞기 전 번호로 저장하는가
- 중복 제출, 제출 후 수정, 남의 `attempt_id`로 제출이 막히는가
- 가입 시 `role` 선택 후 `update`로 바꾸기, 자기 `score` 고치기가 막히는가
- 선택지 4개 중복, 최상급 표현+기준 누락, 근거 문장이 자료에 없는 경우 승인이 서버에서 막히는가 (단추 숨김만으로는 부족)

---

## Phase 0: 저장소와 공고 문서 (코드 전에!)

- [ ] 0.1 `git init`, `.gitignore`(`.env*`, `node_modules`, `.next`) 작성. 새 저장소여야 하며 다른 저장소 이력 복제 금지
- [ ] 0.2 `docs/`에 공고 파일 복사 → 커밋 (공고 2.1~2.7 근거 커밋이 됨). 클로드에게 읽힌 세션 이름·시각 기록
- [ ] 0.3 `CLAUDE.md` 작성(규칙 요약, 비밀 키 금지, 서버 시각 원칙, 한국 시각 주석)
- [ ] 0.4 커스텀 명령어 1개 이상 `.claude/commands/` (예: `check-testids.md`, `run-rules-tests.md`)
- [ ] 0.5 서브에이전트 `.claude/agents/` (reviewer-security, reviewer-rules), 스킬 `.claude/skills/` 1개 이상
- [ ] 0.6 `docs/PRD.md`, `docs/DESIGN.md`, `docs/TEST-PLAN.md` 작성, 각각 완료 시 커밋

## Phase 1: DB 스키마와 접근 제한 (`db/schema.sql`)

- [ ] 1.1 5개 테이블 + 제약: 시간 범위(6분~24시간), `unique(contest_id, player_id)`, `choices` 길이 4, `correct_choice` 1~4, `role in ('setter','player')`
- [ ] 1.2 추가 열: `qz_contests.source_text`, `qz_questions.criterion/evidence/evidence_source`, `qz_attempts.leave_count`, `qz_attempts.question_order`(섞기 순서 저장, 재진입 시 같은 순서)
- [ ] 1.3 RLS 켜기 + 최소 권한. 직접 쓰기는 거의 막고 RPC로만 변경
- [ ] 1.4 RPC(`security definer`, `search_path` 고정): `set_role`(1회), `create_contest`, `save_question`, `approve_question`(규칙 검증), `unapprove`, `start_attempt`(멱등), `submit_attempt`(서버 채점·지각), `record_leave`, `get_leaderboard`, `get_my_answers`, `get_attempts_for_setter`
- [ ] 1.5 가입 트리거로 `qz_profiles` 생성(역할은 한 번만 설정)
- [ ] 1.6 채점용 계정 5개 생성 스크립트(비밀번호는 환경 변수에서 읽음, 이메일 확인 없이), 역할 `setter`×2/`player`×3
- [ ] 1.7 SQL로 직접 시험(다른 사용자 JWT로 SELECT/UPDATE 시도) → 결과 저장

## Phase 2: 앱 뼈대와 로그인

- [ ] 2.1 Next.js 생성, `@supabase/ssr` 서버/클라이언트 분리, 환경 변수(`.env.example`만 커밋)
- [ ] 2.2 로그인 화면: `login-email/password/submit/github`, `logout`. 깃허브 OAuth 콜백이 배포 주소로 복귀
- [ ] 2.3 첫 로그인 뒤 역할 선택 화면
- [ ] 2.4 푸터: `build-sha`, `submitter`

## Phase 3: 핵심 기능

- [ ] 3.1 첫 화면 대회 목록(`contest-link`), 외부인 열람, 대회 개최 폼(`contest-*`, KST 변환)
- [ ] 3.2 문항 손 입력(`question-*`), 자료 칸(`source-text/save`), 승인(`question-approve`), 승인 규칙(공고 2.5절 3번) 검증
- [ ] 3.3 AI 초안(`ai-draft`): OpenRouter를 서버 라우트에서 호출, 실패 시 `result`「실패」+손 입력 안내
- [ ] 3.4 응시: `start-attempt`, 문항·선택지 섞기, `attempt-question`, `answer-choice`, `submit-answers`, `result`(제출/지각/막힘)
- [ ] 3.5 화면 이탈 기록(`visibilitychange` → `record_leave`), 응시 화면 안내문, 출제자 응시 목록(`leave-count`, 링크명 「응시 목록」)
- [ ] 3.6 내 답안(`my-answers`, `my-score`, `my-answer-row`, `my-choice`, `correct-choice`), 공개 시각 전 판정 글 금지
- [ ] 3.7 순위표(`leaderboard-row`, `rank/name/score/elapsed`), 동점 순위 1,1,3
- [ ] 3.8 금지 동작 표시: 숨김/비활성/`result`「막힘」

## Phase 4: 배포

- [ ] 4.1 Vercel 연결(main → Production), 환경 변수 설정, 깃허브 OAuth 콜백 URL 갱신
- [ ] 4.2 배포 앱에서 2.6.11 표지 점검 코드 실행, 화면별 표지 확인
- [ ] 4.3 `README.md`(주소, 역할별 사용법 3줄, 접근 제한 방식, 스키마 변경점)

## Phase 5: 시험과 클로드 결과 검증 (보고서의 핵심)

- [ ] 5.1 Playwright MCP로 배포 앱 시험(캡처 보관), Supabase MCP로 테이블·RLS 확인, MCP로 정책 한 번 변경(캡처)
- [ ] 5.2 규칙 20건 시험: 지각 제출 제외, 재응시 불가, 시작 후 수정 불가, 정답 공개 전 노출 등
- [ ] 5.3 허점 시험: 앞 검토 초점 목록 전부를 직접 요청으로 시도
- [ ] 5.4 리뷰어 에이전트 실행(지적은 직접 실행 결과와 함께 기록)
- [ ] 5.5 **클로드가 실제로 틀린 곳만** 기록: 고치기 전 커밋 → 증거(명령 출력·캡처, `build-sha` 또는 `git log -1`) → 고친 커밋. 틀린 것을 일부러 만들게 하는 것은 조작이며 건당 -10점
- [ ] 5.6 `db/schema.sql`을 Supabase MCP로 내보내 커밋

## Phase 6: 보고서와 제출

- [ ] 6.1 보고서 PDF(`report/`): 서론·본문(화면 구성, 미해결 문제와 원인)·결론, ER 다이어그램, 깃허브 로그인 설정 과정·화면, 서브에이전트/스킬 활용 원칙, 3.3절 4번 대화 화면 3종
- [ ] 6.2 학번 끝 4자리·이름은 본인 것만. 실제 타인 이름 금지
- [ ] 6.3 세션 내보내기 zip(작업 모두 끝낸 뒤), 묶어서 `학번_대화기록.zip`
- [ ] 6.4 `git status` 깨끗 → `git tag final` → `git push origin main --tags` → `git clone . ../제출용` → zip → `.git/HEAD` 확인
- [ ] 6.5 e-class 제출 순서: 저장소 주소 / 배포 주소 / Supabase 주소+publishable 키 / zip / 보고서 / 대화기록
- [ ] 6.6 마감 후: 아무것도 바꾸지 않기, 12/15 08:00 전 저장소 공개, DB 깨어 있는지 확인

## 접근 제한 방식 결정 (제안)

강의 8장(RLS)과 7장(서버 선별)을 함께 쓴다. 테이블은 RLS로 잠그고, 정답·점수·시간 같은 규칙은 RPC가 서버 시각으로 처리한다. 이유: 채점 프로그램이 브라우저 우회 요청을 직접 보내므로 DB 쪽 차단이 가장 확실하다.
