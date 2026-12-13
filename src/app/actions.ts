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
    `다음 자료만 근거로 4지선다 문항 3개를 만들어라. JSON 객체 하나만 출력한다. 형식:\n` +
    `{"questions":[{"body":"문항","choices":["1","2","3","4"],"correct_choice":1,` +
    `"criterion":"","evidence":"자료에서 그대로 복사한 문장","evidence_source":"출제자 제공 자료"}]}\n` +
    `규칙: evidence는 자료에 있는 문장을 한 글자도 바꾸지 말고 그대로 복사한다. 선택지 4개는 서로 달라야 한다. ` +
    `가능하면 '가장, 최초, 최고, 제일, 최대, 최소' 표현을 쓰지 않는다(쓰면 criterion에 무엇으로 언제 기준인지 적는다).\n\n자료:\n${sourceText}`;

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
      body: JSON.stringify({ models, messages: [{ role: "user", content: prompt }] }),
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

  let made = 0;
  for (const d of drafts.slice(0, 5)) {
    const choices = Array.isArray(d.choices) ? d.choices.map(String) : [];
    const correct = Number(d.correct_choice);
    if (typeof d.body !== "string" || choices.length !== 4 || !(correct >= 1 && correct <= 4)) continue;
    const { error } = await supabase.rpc("qz_save_question", {
      p_contest_id: contestId, p_id: null, p_body: d.body, p_choices: choices, p_correct: correct,
      p_criterion: String(d.criterion ?? ""), p_evidence: String(d.evidence ?? ""),
      p_evidence_source: String(d.evidence_source ?? ""),
    });
    if (!error) made++;
  }
  if (made === 0) return fail("쓸 수 있는 초안이 없음");
  return { ok: true, result: `초안: ${made}개를 만들었습니다. 근거와 판단 기준을 확인한 뒤 승인하세요` };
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
