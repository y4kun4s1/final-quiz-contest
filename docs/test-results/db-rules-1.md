# DB 규칙 시험 1차 결과 (Supabase MCP, 롤백 트랜잭션)

작성: 2026-12-13 14:36 (KST)

방법: Supabase MCP `execute_sql`로 DO 블록 1개 실행. 임시 사용자 6명(출제자 2, 응시자 4)을 만들고 `set local role authenticated/anon`과 JWT claim으로 사용자를 바꿔 요청함. 시작 시각 이후·지각 상황은 시험용으로 트리거를 잠시 끄고 시각을 옮겨 만들었으며, 마지막에 일부러 예외를 발생시켜 전체를 롤백함(롤백 뒤 qz_ 테이블 0행, 임시 함수 0개, 꺼진 트리거 0개 확인).
대상: 마이그레이션 `qz_schema_v1` (db/schema.sql 커밋 19c3715와 같은 내용). 앱 코드는 아직 없음.

## 결과 (기대와 다르면 표시)

| 시험 | 결과 |
|---|---|
| 응시자가 역할 재설정 / role 직접 UPDATE / 프로필 직접 INSERT | BLOCKED:role_already_set / permission denied / permission denied |
| 응시자가 대회 개최 | BLOCKED:not_setter |
| 대회 길이 5분, 25시간, 과거 시작 | BLOCKED:bad_duration, bad_duration, start_in_past |
| 대회 길이 정확히 6분, 24시간 | 허용 |
| 승인 막기: 최상급+기준 없음, 근거가 자료에 없음, 출처 없음, 선택지 중복 | criterion_required, evidence_not_in_source, evidence_source_required, choices_not_distinct |
| 기준을 채운 뒤 승인 | 허용 |
| 타 출제자의 승인·문항 추가·문항 목록, 응시자의 문항 목록 | 모두 BLOCKED:not_owner |
| 응시자 correct_choice·source_text 직접 SELECT, 외부인 qz_questions·qz_attempts SELECT | 모두 permission denied |
| 외부인 qz_contests 공개 열 SELECT | 허용 |
| 시작 뒤 문항 수정·승인 취소·삭제·추가, 대회·자료 수정, 초안 승인 | 모두 BLOCKED:contest_started |
| 승인 4개 대회 응시 | BLOCKED:question_count |
| 출제자·타 출제자의 응시 | BLOCKED:not_player |
| 재시작 시 같은 응시를 이어받음 | 같은 id (true) |
| 응시 화면 데이터에 'correct' 글자 | 없음 |
| 응시자2의 qz_attempts 조회 | 자기 1행만. 남의 응시 id 조회 0행. qz_responses 직접 SELECT는 거부 |
| 남의 점수·내 점수 직접 UPDATE | permission denied |
| 이탈 기록 | 1, 2로 증가. 남의 응시는 BLOCKED:not_found |
| 제출: choice=5, 응시에 없는 문항, 중복 답, 남의 응시 | bad_answers, bad_question, duplicate_answer, not_found |
| 정상 제출 / 재제출 | score 4 submitted / BLOCKED:already_submitted |
| 제출 뒤 qz_responses 직접 INSERT | permission denied |
| 공개 전 내 답안 | correct_choice 없음, revealed=false |
| 6분 전에 시작한 응시의 제출 | status=late, score=0 |
| 순위표(외부인) | P 1위(4점), P3 1위(4점), P4 3위(2점). 지각 응시자 제외. 열은 place·name·score·elapsed뿐 |
| 출제자 응시 목록 | leave_count 포함. 응시자가 호출하면 BLOCKED:not_owner |
| 공개 시각 이후 내 답안 | revealed=true, correct_choice 포함 |

## 아직 시험하지 못한 것
- 시작 시각 전·종료 시각 뒤의 응시 시작 거절 (코드상 outside_window)
- 제한 시간이 정확히 5분일 때의 경계
- 동시 요청 경쟁(같은 응시 두 번 시작)
- 실제 HTTP(PostgREST)와 JWT를 거친 호출 (이 시험은 SQL에서 역할만 바꿈)
- elapsed가 0이 아닌 값의 정렬 (같은 트랜잭션이라 모두 0초)
