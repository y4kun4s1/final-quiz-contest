---
name: rls-attack-check
description: 배포 앱·Supabase에 다른 사용자 권한으로 공격 요청을 보내 접근 제한을 실제로 시험할 때 사용. "막았다"를 주장하기 전에 쓴다.
---

작성: 2026-12-13 14:35 (KST)

# RLS 공격 시험 절차

규칙: "막았다"는 보고는 아래 요청을 실제로 보내 거절 응답을 본 뒤에만 한다.

1. 사용자 3종(비로그인, 응시자, 다른 출제자)의 JWT를 준비한다 (키는 환경 변수, 출력에 노출 금지).
2. 시도할 요청:
   - `qz_questions`에서 `correct_choice` 읽기 (공개 시각 전)
   - 남의 `qz_responses`/`qz_attempts` 읽기·수정
   - 자기 `qz_attempts.score`, `qz_profiles.role` UPDATE
   - 제출 뒤 `qz_responses` 수정, 시작 뒤 `qz_questions` 수정/삭제/승인
   - 남의 대회에 문항 추가, 출제자가 자기 대회에 응시
3. 각 요청의 HTTP 상태와 응답 본문 원문을 기록한다.
4. 하나라도 성공하면 고치기 전에 현재 `git log -1 --oneline`과 함께 보고하고, 고친 뒤 같은 요청을 다시 보내 비교한다.
