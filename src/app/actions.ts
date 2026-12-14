// 작성: 2026-12-13 15:02 (KST)
"use server";

import { createClient } from "@/lib/supabase/server";
import { blocked } from "@/lib/errors";
import { toIsoKst } from "@/lib/time";

export type R = { ok: boolean; result: string; id?: string };

export async function createContest(title: string, starts: string, ends: string): Promise<R> {
  const s = toIsoKst(starts);
  const e = toIsoKst(ends);
  if (!title.trim() || !s || !e) return { ok: false, result: "막힘: 이름과 시작·종료 시각을 모두 올바르게 적어야 합니다" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qz_create_contest", {
    p_title: title, p_starts: s, p_ends: e, p_source: "",
  });
  if (error) return { ok: false, result: blocked(error.message) };
  return { ok: true, result: "저장: 대회를 만들었습니다", id: data as string };
}

// 시작 전 대회의 이름·시작·종료 시각을 고친다. 시작 뒤·남의 대회·길이 위반은 DB(트리거와 RPC)가 막는다.
export async function updateContest(id: string, title: string, starts: string, ends: string): Promise<R> {
  const s = toIsoKst(starts);
  const e = toIsoKst(ends);
  if (!title.trim() || !s || !e) return { ok: false, result: "막힘: 이름과 시작·종료 시각을 모두 올바르게 적어야 합니다" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("qz_update_contest", { p_id: id, p_title: title, p_starts: s, p_ends: e });
  if (error) return { ok: false, result: blocked(error.message) };
  return { ok: true, result: "저장: 대회의 이름과 시각을 고쳤습니다" };
}

export async function saveSource(contestId: string, text: string): Promise<R> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qz_save_source", { p_contest_id: contestId, p_text: text });
  if (error) return { ok: false, result: blocked(error.message) };
  return { ok: true, result: "저장: 대회의 자료를 저장했습니다" };
}

export type QuestionInput = {
  id: string | null;
  body: string;
  choices: string[];
  correct: number;
  criterion: string;
  evidence: string;
  evidenceSource: string;
};

export async function saveQuestion(contestId: string, q: QuestionInput): Promise<R> {
  if (!Number.isInteger(q.correct) || q.correct < 1 || q.correct > 4 || q.choices.length !== 4) {
    return { ok: false, result: "막힘: 정답은 1~4번이고 선택지는 4개여야 합니다" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("qz_save_question", {
    p_contest_id: contestId, p_id: q.id, p_body: q.body, p_choices: q.choices, p_correct: q.correct,
    p_criterion: q.criterion, p_evidence: q.evidence, p_evidence_source: q.evidenceSource,
  });
  if (error) return { ok: false, result: blocked(error.message) };
  return { ok: true, result: "저장: 초안으로 저장했습니다. 승인해야 대회에 쓰입니다" };
}

export async function setApproval(questionId: string, approved: boolean): Promise<R> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qz_set_approval", { p_question_id: questionId, p_approved: approved });
  if (error) return { ok: false, result: blocked(error.message) };
  return { ok: true, result: approved ? "승인함: 이 문항을 대회에 씁니다" : "승인 취소함: 초안으로 돌렸습니다" };
}

export async function deleteQuestion(questionId: string): Promise<R> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qz_delete_question", { p_question_id: questionId });
  if (error) return { ok: false, result: blocked(error.message) };
  return { ok: true, result: "삭제함" };
}

// 무료 모델 목록(OpenRouter 모델 목록에서 가격이 0인 것, 2026-12-13 확인). 앞의 것이 실패하면 다음 것을 쓴다.
const FREE_MODELS = ["google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free", "openrouter/free"];
const isFreeModel = (m: string) => m.endsWith(":free") || m === "openrouter/free";

type Draft = {
  body?: unknown; choices?: unknown; correct_choice?: unknown;
  criterion?: unknown; evidence?: unknown; evidence_source?: unknown;
};

export async function aiDraft(contestId: string, sourceText: string): Promise<R> {
  const fail = (why: string): R => ({
    ok: false,
    result: `실패: AI 초안을 만들지 못했습니다(${why}). 아래 손으로 넣는 칸에 문항을 직접 등록하세요.`,
  });
  const supabase = await createClient();
  const saved = await supabase.rpc("qz_save_source", { p_contest_id: contestId, p_text: sourceText });
  if (saved.error) return { ok: false, result: blocked(saved.error.message) };

  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return fail("AI 키가 설정되지 않음");
  if (sourceText.trim().length < 20) return fail("자료가 너무 짧음");

  const prompt =
    `너는 시험 문제 출제자다. 아래 [자료]만 근거로 4지선다 문항 5개를 만들어라. JSON 객체 하나만 출력하고 설명은 쓰지 않는다.\n\n` +
    `출력 형식:\n` +
    `{"questions":[{"body":"질문","choices":["선택지1","선택지2","선택지3","선택지4"],"correct_choice":3,` +
    `"criterion":"","evidence":"자료에서 그대로 복사한 문장 하나","evidence_source":"출제자 제공 자료"}]}\n\n` +
    `좋은 문항의 조건(모두 지켜라):\n` +
    `1. body는 반드시 의문문이다. "~는 무엇인가?", "~는 몇 개인가?", "~에 해당하는 것은?"처럼 무엇을 묻는지 분명해야 한다. 자료의 문장을 그대로 body로 쓰면 안 된다.\n` +
    `2. body에 정답이 들어 있으면 안 된다. 정답은 선택지에서만 드러나야 한다.\n` +
    `3. 선택지 4개는 같은 종류의 짧은 답(이름, 숫자, 용어 등)이다. 문장 전체나 같은 말을 되풀이한 것을 쓰지 않는다. 번호(1., ①)를 붙이지 않는다.\n` +
    `4. 정답은 자료로 하나만 가려져야 한다. 나머지 3개는 그럴듯하지만 자료에 비추어 분명히 틀린 보기여야 한다.\n` +
    `5. 정답 위치(correct_choice, 1~4)는 문항마다 다르게 둔다.\n` +
    `6. evidence는 자료에 있는 문장 하나를 한 글자도 바꾸지 말고 그대로 복사한다. 그 문장만 읽고도 정답이 확인되어야 한다.\n` +
    `7. '가장, 최초, 최고, 제일, 최대, 최소'가 body나 선택지에 들어가면 criterion에 무엇으로 재는지 적는다(예: "면적 기준"). 들어가지 않으면 criterion은 빈 문자열이다.\n` +
    `8. 서로 다른 문장에서 문항을 만들어 같은 내용을 반복하지 않는다. 자료에 없는 사실을 쓰지 않는다.\n\n` +
    `예시(자료가 "태양계에는 여덟 개의 행성이 있다."일 때):\n` +
    `{"body":"태양계에 있는 행성은 모두 몇 개인가?","choices":["여섯 개","일곱 개","여덟 개","아홉 개"],"correct_choice":3,` +
    `"criterion":"","evidence":"태양계에는 여덟 개의 행성이 있다.","evidence_source":"출제자 제공 자료"}\n\n` +
    `[자료]\n${sourceText}`;

  // 무료 모델만 쓴다. OPENROUTER_MODEL(쉼표로 여러 개)로 바꿔도 ":free" 모델이나 openrouter/free 만 허용한다.
  const models = (process.env.OPENROUTER_MODEL ? process.env.OPENROUTER_MODEL.split(",") : FREE_MODELS)
    .map((m) => m.trim())
    .filter(isFreeModel)
    .slice(0, 3);
  if (models.length === 0) return fail("무료 모델이 설정되지 않음");

  let content = "";
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ models, temperature: 0.3, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) return fail(`AI 서비스 응답 ${res.status}`);
    const json = await res.json();
    content = String(json?.choices?.[0]?.message?.content ?? "");
  } catch {
    return fail("AI 서비스에 연결하지 못함");
  }

  let drafts: Draft[] = [];
  try {
    const m = content.match(/\{[\s\S]*\}/);
    drafts = JSON.parse(m ? m[0] : content).questions ?? [];
  } catch {
    return fail("AI 응답을 읽지 못함");
  }

  // 모델이 만든 것을 그대로 저장하지 않고 쓸 만한지 걸러 낸다(걸러진 개수는 알려 준다).
  const norm = (t: string) => t.replace(/\s+/g, " ").trim();
  const src = norm(sourceText);
  const questionLike = /[?？]\s*$|(가|까|나|니|냐)\s*$|무엇|어느|몇|누구|어디|언제|어떤|해당하는/;
  let made = 0;
  let skipped = 0;
  for (const d of drafts.slice(0, 8)) {
    if (made >= 5) break;
    const choices = Array.isArray(d.choices) ? d.choices.map((c) => norm(String(c))) : [];
    const correct = Number(d.correct_choice);
    const body = typeof d.body === "string" ? norm(d.body) : "";
    const evidence = norm(String(d.evidence ?? ""));
    const answer = choices[correct - 1] ?? "";
    const ok =
      body.length > 0 &&
      choices.length === 4 &&
      choices.every((c) => c.length > 0) &&
      new Set(choices).size === 4 &&
      correct >= 1 && correct <= 4 &&
      questionLike.test(body) &&            // 무엇을 묻는 질문 형태여야 함
      body !== evidence && !src.split(/(?<=[.?!])\s+/).includes(body) && // 자료 문장을 그대로 본문으로 쓴 것 제외
      !(answer.length >= 2 && body.includes(answer)) && // 본문에 정답이 들어 있으면 제외
      evidence.length > 0 && src.includes(evidence);    // 근거 문장이 자료에 그대로 있어야 함
    if (!ok) { skipped++; continue; }
    const { error } = await supabase.rpc("qz_save_question", {
      p_contest_id: contestId, p_id: null, p_body: body, p_choices: choices, p_correct: correct,
      p_criterion: String(d.criterion ?? ""), p_evidence: evidence,
      p_evidence_source: String(d.evidence_source ?? "") || "출제자 제공 자료",
    });
    if (error) skipped++; else made++;
  }
  if (made === 0) return fail("쓸 수 있는 초안이 없음. 다시 눌러 보거나 직접 넣으세요");
  return { ok: true, result: `초안: ${made}개를 만들었습니다${skipped ? `(형식이 맞지 않는 ${skipped}개는 걸렀습니다)` : ""}. 질문·보기·근거를 직접 읽고 확인한 뒤 승인하세요` };
}

export async function startAttempt(contestId: string): Promise<R> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qz_start_attempt", { p_contest_id: contestId });
  if (error) return { ok: false, result: blocked(error.message) };
  return { ok: true, result: "시작: 응시를 시작했습니다", id: data as string };
}

export async function recordLeave(attemptId: string): Promise<{ ok: boolean; count: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qz_record_leave", { p_attempt_id: attemptId });
  if (error) return { ok: false, count: 0 };
  return { ok: true, count: Number(data) };
}

export async function submitAttempt(
  attemptId: string,
  answers: { question_id: string; choice: number }[],
): Promise<R> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qz_submit_attempt", { p_attempt_id: attemptId, p_answers: answers });
  if (error) return { ok: false, result: blocked(error.message) };
  const r = data as { status: string; score: number };
  if (r.status === "late") return { ok: true, result: "지각: 제한 시간(5분)이 지난 뒤 낸 답안이라 0점으로 기록했습니다" };
  return { ok: true, result: `제출: 답안을 접수했습니다. 내 점수는 ${r.score}점입니다` };
}
