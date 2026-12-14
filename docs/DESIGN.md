# 설계

작성: 2026-12-13 14:40 (KST)

## 접근 제한 방식
강의 8장(RLS)과 7장(서버 코드가 선별)을 함께 쓴다.
- 모든 `qz_` 테이블 RLS 활성. `anon`/`authenticated`의 직접 INSERT/UPDATE/DELETE 권한은 회수하고, 변경은 `security definer` RPC로만 한다
- 민감 열(`correct_choice`, `source_text`, `choice_perms`)은 열 단위 SELECT 권한에서 빼서 `anon`·`authenticated`가 직접 읽을 수 없게 하고, 필요한 경우에만 `security definer` 읽기 RPC가 조건(출제자 본인, 정답 공개 시각 이후)을 검사한 뒤 돌려준다
- 응답 헤더로 클릭재킹을 막는다(`next.config.ts`: `X-Frame-Options`, `Content-Security-Policy: frame-ancestors 'none'` 등)

## ER 다이어그램

```mermaid
erDiagram
  auth_users ||--|| qz_profiles : "user_id"
  qz_profiles ||--o{ qz_contests : "setter_id"
  qz_contests ||--o{ qz_questions : "contest_id"
  qz_contests ||--o{ qz_attempts : "contest_id"
  qz_profiles ||--o{ qz_attempts : "player_id"
  qz_attempts ||--o{ qz_responses : "attempt_id"
  qz_questions ||--o{ qz_responses : "question_id"
```

## 테이블 (필수 열은 공고 2.7.3항 그대로, 추가 열은 README에 명시)
- `qz_profiles(user_id PK, display_name, role, created_at*)`
- `qz_contests(id, setter_id, title, starts_at, ends_at, source_text*, created_at*)`
- `qz_questions(id, contest_id, body, choices, correct_choice, approved, criterion*, evidence*, evidence_source*, created_at*)`
- `qz_attempts(id, contest_id, player_id, started_at, submitted_at, score, leave_count*, question_order*, choice_perms*)`, `unique(contest_id, player_id)`
- `qz_responses(attempt_id, question_id, choice)`, PK `(attempt_id, question_id)`

(*) 추가 열

## 핵심 제약
- `ends_at - starts_at` 6분~24시간, `starts_at`은 생성 시 현재 이후
- `choices` 길이 4, `correct_choice` 1~4, `choice` 1~4
- `role in ('setter','player')`, 한 번만 설정(RPC가 이미 값이 있으면 거절)

## RPC (모두 `security definer`, `set search_path = ''`, 변경·민감 읽기는 `auth.uid()` 검증)
| 함수 | 역할 |
|---|---|
| `qz_set_role(role, display_name)` | 역할 최초 1회 설정 |
| `qz_my_profile()` | 내 프로필(이름, 역할) |
| `qz_create_contest(title, starts, ends, source)` | 출제자만, 길이·시작 검증(트리거가 한 번 더 검사) |
| `qz_update_contest(id, title, starts, ends)` | 자기 대회, 시작 전만(시작 뒤는 트리거가 막음) |
| `qz_save_source(contest_id, text)` | 자기 대회의 자료 저장, 자료에 없는 근거의 승인 문항은 승인 취소 |
| `qz_save_question(...)` | 자기 대회, 시작 전만, 초안으로 저장 |
| `qz_set_approval(question_id, approved)` | 승인·승인 취소. 시작 전만, 승인 규칙은 `qz_questions_guard` 트리거가 검증 |
| `qz_delete_question(question_id)` | 자기 대회의 문항 삭제, 시작 전만 |
| `qz_list_questions(contest_id)` | 해당 출제자만(정답 포함) |
| `qz_list_contests()` / `qz_get_contest(id)` | 대회 목록·대회 화면 정보(외부인 가능, 자료 원문은 출제자만) |
| `qz_start_attempt(contest_id)` | 기간·승인 5~20·출제자 아님 검증, 이미 있으면 기존 응시 반환, 섞기 순서 저장 |
| `qz_get_my_attempt(contest_id)` | 내 응시의 문항·섞인 선택지(정답 제외) |
| `qz_submit_attempt(attempt_id, answers)` | 본인 응시만, 1회, 서버 채점, 5분 초과면 지각·0점 |
| `qz_record_leave(attempt_id)` | 본인 진행 중 응시의 이탈 횟수 +1 |
| `qz_get_leaderboard(contest_id)` | 제한 안 제출만, 순위·이름·점수·초 |
| `qz_get_my_answers(contest_id)` | 공개 시각 전엔 정답·판정 제외 |
| `qz_get_attempts(contest_id)` | 해당 출제자만 |

보조 함수와 트리거 함수(`qz_role`, `qz_norm`, `qz_choices_ok`, `qz_random_perm`, `qz_*_guard`)는 `anon`·`authenticated`가 호출할 수 없다.

## 화면 구성
`/` 대회 목록·개최 · `/login` · `/onboarding` 역할 선택 · `/contests/[id]` 대회 화면(대회 이름·시각 고치기/문항 관리/응시/내 답안/순위표) · `/contests/[id]/attempt` 응시 · 푸터(`build-sha`, `submitter`)

## 서버 동작과 시각 처리
- 서버 동작 `aiDraft`(`src/app/actions.ts`): OpenRouter 호출(서버 환경 변수, 무료 모델만), 저장 전 형식 검사, 실패 시 UI가 `result`에 「실패」 표시. 별도의 `/api` 라우트는 없다
- 시각 입력 KST 변환: 폼 값을 `+09:00`으로 해석해 ISO로 RPC에 전달

## 결정 근거
채점 프로그램이 브라우저를 거치지 않고 REST/RPC를 직접 호출할 수 있으므로, 규칙은 DB 쪽에서 강제한다. UI의 숨김·비활성은 표시용이다.
