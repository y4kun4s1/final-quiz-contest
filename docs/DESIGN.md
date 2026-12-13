# 설계

작성: 2026-12-13 14:40 (KST)

## 접근 제한 방식
강의 8장(RLS)과 7장(서버 코드가 선별)을 함께 쓴다.
- 모든 `qz_` 테이블 RLS 활성. `anon`/`authenticated`의 직접 INSERT/UPDATE/DELETE 권한은 회수하고, 변경은 `security definer` RPC로만 한다
- 민감 열(`correct_choice`)은 응시자·외부인이 읽을 수 없게 컬럼 권한을 분리하거나 읽기 전용 RPC로만 노출한다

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
- `qz_profiles(user_id PK, display_name, role)`
- `qz_contests(id, setter_id, title, starts_at, ends_at, source_text*)`
- `qz_questions(id, contest_id, body, choices, correct_choice, approved, criterion*, evidence*, evidence_source*)`
- `qz_attempts(id, contest_id, player_id, started_at, submitted_at, score, leave_count*, question_order*)`, `unique(contest_id, player_id)`
- `qz_responses(attempt_id, question_id, choice)`, PK `(attempt_id, question_id)`

(*) 추가 열

## 핵심 제약
- `ends_at - starts_at` 6분~24시간, `starts_at`은 생성 시 현재 이후
- `choices` 길이 4, `correct_choice` 1~4, `choice` 1~4
- `role in ('setter','player')`, 한 번만 설정(RPC가 이미 값이 있으면 거절)

## RPC (모두 `auth.uid()` 검증, `set search_path = ''`)
| 함수 | 역할 |
|---|---|
| `qz_set_role(role)` | 역할 최초 1회 설정 |
| `qz_create_contest(title, starts, ends, source)` | 출제자만, 길이·시작 검증 |
| `qz_save_question(...)` | 자기 대회, 시작 전만, 초안으로 저장 |
| `qz_approve_question(id)` / `qz_unapprove_question(id)` | 시작 전만, 승인 규칙 검증 |
| `qz_start_attempt(contest_id)` | 기간·승인 5~20·출제자 아님 검증, 이미 있으면 기존 응시 반환, 섞기 순서 저장 |
| `qz_submit_attempt(attempt_id, answers)` | 본인 응시만, 1회, 서버 채점, 5분 초과면 지각·0점 |
| `qz_record_leave(attempt_id)` | 본인 진행 중 응시의 이탈 횟수 +1 |
| `qz_get_leaderboard(contest_id)` | 제한 안 제출만, 순위·이름·점수·초 |
| `qz_get_my_answers(contest_id)` | 공개 시각 전엔 정답·판정 제외 |
| `qz_get_attempts(contest_id)` | 해당 출제자만 |

## 화면 구성
`/` 대회 목록·개최 · `/login` · `/contests/[id]` 대회 화면(문항 관리/응시/내 답안/순위표) · `/contests/[id]/attempt` 응시 · 푸터(`build-sha`, `submitter`)

## 서버 라우트
- `POST /api/ai-draft`: OpenRouter 호출(서버 환경 변수), 실패 시 오류 응답 → UI가 `result`에 「실패」 표시
- 시각 입력 KST 변환: 폼 값을 `+09:00`으로 해석해 ISO로 RPC에 전달

## 결정 근거
채점 프로그램이 브라우저를 거치지 않고 REST/RPC를 직접 호출할 수 있으므로, 규칙은 DB 쪽에서 강제한다. UI의 숨김·비활성은 표시용이다.
