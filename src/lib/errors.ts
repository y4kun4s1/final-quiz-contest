// 작성: 2026-12-13 15:02 (KST)
// DB가 던지는 'BLOCKED:사유'를 화면용 「막힘: ...」 문구로 바꾼다.
const MAP: Record<string, string> = {
  login_required: "로그인이 필요합니다",
  not_setter: "출제자만 할 수 있습니다",
  not_player: "응시자만 할 수 있습니다",
  not_owner: "이 대회의 출제자만 할 수 있습니다",
  contest_started: "대회가 시작되어 바꿀 수 없습니다",
  start_in_past: "시작 시각은 지금 이후여야 합니다",
  bad_duration: "대회 길이는 6분 이상 24시간 이하여야 합니다",
  criterion_required: "최상급 표현이 있어 판단 기준을 적어야 합니다",
  evidence_required: "근거 문장을 적어야 합니다",
  evidence_not_in_source: "근거 문장이 대회 자료에 없습니다",
  evidence_source_required: "근거의 출처를 적어야 합니다",
  choices_not_distinct: "선택지 4개는 비어 있지 않고 서로 달라야 합니다",
  body_required: "본문을 적어야 합니다",
  outside_window: "지금은 응시를 시작할 수 있는 시간이 아닙니다",
  question_count: "승인한 문항이 5개 이상 20개 이하일 때만 응시할 수 있습니다",
  own_contest: "자기가 만든 대회에는 응시할 수 없습니다",
  already_submitted: "이미 냈음",
  role_already_set: "역할은 바꿀 수 없습니다",
  not_found: "대상을 찾을 수 없습니다",
  bad_answers: "답안 형식이 올바르지 않습니다",
  duplicate_answer: "같은 문항에 답이 두 번 들어 있습니다",
  bad_question: "이 응시에 없는 문항입니다",
  immutable: "바꿀 수 없습니다",
  no_contest: "대회를 찾을 수 없습니다",
};

export function blocked(message?: string): string {
  const code = message?.match(/BLOCKED:([a-z_]+)/)?.[1];
  return `막힘: ${code ? (MAP[code] ?? code) : "요청을 처리하지 못했습니다"}`;
}
