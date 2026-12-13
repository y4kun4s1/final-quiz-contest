# 프로젝트 규칙 (CLAUDE.md)

작성: 2026-12-13 14:35 (KST)

공정한 온라인 퀴즈 대회 웹 앱(기말 과제). 원문 요구사항은 `docs/기말 과제 공고 261126.md`이며, 이 파일과 충돌하면 공고가 우선이다.

## 스택
- Next.js(App Router, TypeScript), Supabase(Auth, Postgres, RLS), Vercel 배포, OpenRouter(AI 초안)
- 모든 테이블 이름은 `qz_` 접두사. 필수 열 이름은 공고 2.7.3항 그대로

## 절대 규칙
1. 시간은 모두 서버(DB `now()`) 기준. 클라이언트가 보낸 시각, 점수, 역할, 정답 여부는 믿지 않는다
2. 정답(`correct_choice`)은 정답 공개 시각(`ends_at` + 5분) 전에 출제자 외 누구에게도 내려보내지 않는다
3. 규칙 검증은 단추 숨김이 아니라 DB(RPC·RLS)에서 강제한다. UI는 보조
4. secret 키, OpenRouter 키, DB 비밀번호는 코드·커밋·브라우저에 두지 않는다. `.env*`는 커밋 금지(`.env.example`만 허용)
5. 실제 사람의 이름·학번을 문항, 계정, 캡처에 쓰지 않는다
6. 시각 입력은 한국 시각(KST, +09:00)으로 해석한다. Vercel 서버는 UTC이므로 명시적으로 변환
7. 채점용 `data-testid`는 공고 2.6절 이름 그대로 쓴다. 임의로 바꾸지 않는다
8. 확인하지 않은 것을 "확인했다/막았다"고 보고하지 않는다. 실행한 명령과 출력 원문을 근거로 보고한다

## 작업 방식
- 단계 문서(`docs/PRD.md`, `DESIGN.md`, `PLAN.md`, `TEST-PLAN.md`)는 단계를 마칠 때마다 커밋
- 틀린 곳을 발견하면 고치기 전에 먼저 커밋하고, 그 뒤 고친 커밋을 따로 만든다
- 새 파일 맨 위에 작성 시각 주석(KST)을 둔다
- 기본 브랜치는 `main`(Vercel Production). 마감 판에는 태그 `final`
- 마감(12/14 23:59) 뒤에는 main, Supabase 정책, Vercel 설정을 바꾸지 않는다

## 커스텀 명령어·에이전트
- `/check-testids`: 2.6절 표지 누락·오타 점검
- `/rules-audit`: 공고 2장 규칙을 실제 요청으로 시험
- 에이전트: `.claude/agents/reviewer-security.md`, `reviewer-rules.md`
- 스킬: `.claude/skills/rls-attack-check/SKILL.md`
