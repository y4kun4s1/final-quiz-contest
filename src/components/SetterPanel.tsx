// 작성: 2026-12-13 15:02 (KST)
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { aiDraft, deleteQuestion, saveQuestion, saveSource, setApproval, type R } from "@/app/actions";
import { useResult } from "@/components/ResultProvider";

export type Q = {
  id: string; body: string; choices: string[]; correct_choice: number; approved: boolean;
  criterion: string; evidence: string; evidence_source: string;
};

const EMPTY = { id: null as string | null, body: "", c1: "", c2: "", c3: "", c4: "", correct: "", criterion: "", evidence: "", evidenceSource: "" };

export default function SetterPanel(props: { contestId: string; started: boolean; sourceText: string; questions: Q[] }) {
  const { contestId, started, questions } = props;
  const router = useRouter();
  const { setResult } = useResult();
  const [source, setSource] = useState(props.sourceText);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState(""); // 지금 하고 있는 일(화면에 보여 줄 문구)
  const formRef = useRef<HTMLFormElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  // 서버 동작을 실행하는 동안 단추를 잠그고 무엇을 하는 중인지 보여 준다. 오류가 나도 반드시 풀린다.
  async function run(p: Promise<R>, what: string, after?: (r: R) => void) {
    setBusy(true);
    setWorking(what);
    try {
      const r = await p;
      setResult(r.result);
      after?.(r);
      router.refresh();
    } catch {
      setResult("실패: 서버와 통신하지 못했습니다. 잠시 뒤 다시 시도하세요.");
    } finally {
      setBusy(false);
      setWorking("");
    }
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }));

  function edit(q: Q) {
    setF({
      id: q.id, body: q.body, c1: q.choices[0], c2: q.choices[1], c3: q.choices[2], c4: q.choices[3],
      correct: String(q.correct_choice), criterion: q.criterion, evidence: q.evidence, evidenceSource: q.evidence_source,
    });
    // 수정 양식은 화면 위쪽에 있으므로 그곳으로 이동해 눈에 보이게 한다.
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      bodyRef.current?.focus({ preventScroll: true });
    });
  }

  function onSave(e: React.FormEvent) {
    e.preventDefault();
    run(
      saveQuestion(contestId, {
        id: f.id, body: f.body, choices: [f.c1, f.c2, f.c3, f.c4], correct: Number(f.correct),
        criterion: f.criterion, evidence: f.evidence, evidenceSource: f.evidenceSource,
      }),
      "문항을 저장하는 중…",
      (r) => { if (r.ok) setF(EMPTY); },
    );
  }

  const drafts = questions.filter((q) => !q.approved);
  const approved = questions.filter((q) => q.approved);

  return (
    <div>
      {busy && working && (
        <p className="working" role="status" aria-live="polite">⏳ {working}</p>
      )}
      {started ? (
        <p>대회가 시작되어 자료, 문항, 승인을 더는 바꿀 수 없습니다.</p>
      ) : (
        <>
          <div className="card">
            <h2>대회 자료</h2>
            <p>문항의 근거 문장은 이 자료에 그대로 들어 있어야 승인할 수 있습니다.</p>
            <label>자료(붙여 넣은 글)
              <textarea data-testid="source-text" rows={6} value={source} onChange={(e) => setSource(e.target.value)} maxLength={20000} />
            </label>
            <button type="button" data-testid="source-save" disabled={busy} onClick={() => run(saveSource(contestId, source), "자료를 저장하는 중…")}>자료 저장</button>{" "}
            <button type="button" data-testid="ai-draft" disabled={busy} onClick={() => run(aiDraft(contestId, source), "AI가 문항 초안을 만드는 중… 최대 45초 걸릴 수 있습니다.")}>AI로 문항 초안 만들기</button>
          </div>

          <form ref={formRef} onSubmit={onSave} className={f.id ? "card editing" : "card"}>
            <h2>{f.id ? "문항 수정 (아래 초안의 내용을 불러왔습니다)" : "문항 직접 넣기"}</h2>
            <p>저장하면 초안이 됩니다. 승인한 문항만 대회에 쓰입니다.</p>
            <label>본문
              <textarea ref={bodyRef} data-testid="question-body" rows={2} value={f.body} onChange={set("body")} required />
            </label>
            <label>선택지 1<input data-testid="question-choice-1" value={f.c1} onChange={set("c1")} required /></label>
            <label>선택지 2<input data-testid="question-choice-2" value={f.c2} onChange={set("c2")} required /></label>
            <label>선택지 3<input data-testid="question-choice-3" value={f.c3} onChange={set("c3")} required /></label>
            <label>선택지 4<input data-testid="question-choice-4" value={f.c4} onChange={set("c4")} required /></label>
            <label>정답 번호(1~4)
              <input data-testid="question-correct" type="number" min={1} max={4} value={f.correct} onChange={set("correct")} required />
            </label>
            <label>판단 기준(가장, 최초 같은 최상급 표현이 있으면 무엇으로 잰 것인지, 언제 기준인지)
              <input data-testid="question-criterion" value={f.criterion} onChange={set("criterion")} />
            </label>
            <label>근거 문장(자료에서 그대로 따온 문장)
              <textarea data-testid="question-evidence" rows={2} value={f.evidence} onChange={set("evidence")} />
            </label>
            <label>근거의 출처(자료를 어디서 가져왔는지)
              <input data-testid="question-evidence-source" value={f.evidenceSource} onChange={set("evidenceSource")} />
            </label>
            <button type="submit" data-testid="question-save" disabled={busy}>{busy && working.startsWith("문항을 저장") ? "저장 중…" : "저장"}</button>{" "}
            {f.id && <button type="button" onClick={() => setF(EMPTY)}>수정 취소</button>}
          </form>
        </>
      )}

      <h2>초안 ({drafts.length})</h2>
      {drafts.length === 0 && <p>초안이 없습니다.</p>}
      {drafts.map((q) => (
        <div className="card" key={q.id}>
          <QuestionView q={q} />
          {!started && (
            <p>
              <button type="button" data-testid="question-approve" disabled={busy} onClick={() => run(setApproval(q.id, true), "승인하는 중…")}>승인</button>{" "}
              <button type="button" disabled={busy} onClick={() => edit(q)}>수정</button>{" "}
              <button type="button" disabled={busy} onClick={() => run(deleteQuestion(q.id), "삭제하는 중…")}>삭제</button>
            </p>
          )}
        </div>
      ))}

      <h2>승인한 문항 ({approved.length})</h2>
      <p>응시를 시작하려면 승인한 문항이 5개 이상 20개 이하여야 합니다.</p>
      {approved.map((q) => (
        <div className="card" key={q.id}>
          <QuestionView q={q} />
          {!started && (
            <p>
              <button type="button" data-testid="question-unapprove" disabled={busy} onClick={() => run(setApproval(q.id, false), "승인을 취소하는 중…")}>승인 취소</button>{" "}
              <button type="button" disabled={busy} onClick={() => run(deleteQuestion(q.id), "삭제하는 중…")}>삭제</button>
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

function QuestionView({ q }: { q: Q }) {
  return (
    <div>
      <strong>{q.body}</strong>
      <ol>
        {q.choices.map((c, i) => (
          <li key={i}>{c}{i + 1 === q.correct_choice ? " (출제자가 정한 정답)" : ""}</li>
        ))}
      </ol>
      {q.criterion && <div>판단 기준: {q.criterion}</div>}
      {q.evidence && <div>근거 문장: {q.evidence}</div>}
      {q.evidence_source && <div>근거의 출처: {q.evidence_source}</div>}
    </div>
  );
}
