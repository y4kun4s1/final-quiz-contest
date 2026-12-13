// 작성: 2026-12-13 15:02 (KST)
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { recordLeave, submitAttempt } from "@/app/actions";
import { useResult } from "@/components/ResultProvider";

export type AQ = { id: string; body: string; choices: { n: number; text: string }[] };

export default function AttemptRunner(props: {
  attemptId: string; contestId: string; questions: AQ[];
  deadlineMs: number; serverNowMs: number; initialLeave: number;
}) {
  const { attemptId, contestId, questions, deadlineMs, serverNowMs, initialLeave } = props;
  const { setResult } = useResult();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [leave, setLeave] = useState(initialLeave);
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const away = useRef(false);
  const doneRef = useRef(false);

  // 남은 시간: 서버 시각과 브라우저 시각의 차이를 보정한다(표시용일 뿐, 판정은 서버가 함)
  useEffect(() => {
    const offset = serverNowMs - Date.now();
    const tick = () => setLeft(Math.floor((deadlineMs - (Date.now() + offset)) / 1000));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [deadlineMs, serverNowMs]);

  // 응시 화면 이탈 기록: 막지 않고 횟수만 센다. 탭 전환과 창 전환이 한 번에 두 번 세어지지 않게 한다.
  useEffect(() => {
    // 새로 고침이나 화면 이동은 이탈이 아니다(공고 2.2절 4번). 떠나는 중이면 세지 않는다.
    let unloading = false;
    const onUnload = () => { unloading = true; };
    const leaveOnce = () => {
      if (away.current || doneRef.current || unloading) return;
      away.current = true;
      recordLeave(attemptId).then((r) => { if (r.ok) setLeave(r.count); });
    };
    const back = () => { away.current = false; };
    const onVis = () => (document.hidden ? leaveOnce() : back());
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", leaveOnce);
    window.addEventListener("focus", back);
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("pagehide", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", leaveOnce);
      window.removeEventListener("focus", back);
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("pagehide", onUnload);
    };
  }, [attemptId]);

  async function onSubmit() {
    setBusy(true);
    const list = Object.entries(answers).map(([question_id, choice]) => ({ question_id, choice }));
    const r = await submitAttempt(attemptId, list);
    setResult(r.result);
    setBusy(false);
    if (r.ok) { setDone(true); doneRef.current = true; }
  }

  const over = left !== null && left < 0;
  return (
    <section>
      <h1>응시</h1>
      <p>
        {left === null ? "" : over
          ? "제한 시간이 지났습니다. 지금 제출하면 지각으로 기록되어 0점이고 순위표에 오르지 않습니다."
          : `남은 시간 ${Math.floor(left / 60)}분 ${left % 60}초 (제한 시간 5분)`}
      </p>
      <p>응시 화면을 {leave}번 벗어났습니다. 이 횟수는 출제자에게 보입니다.</p>

      {questions.map((q, i) => (
        <div className="card" key={q.id} data-testid="attempt-question">
          <p><strong>{i + 1}. {q.body}</strong></p>
          {q.choices.map((c) => (
            <label key={c.n} data-testid="answer-choice">
              <input
                type="radio" name={`q-${q.id}`} checked={answers[q.id] === c.n} disabled={done}
                onChange={() => setAnswers((a) => ({ ...a, [q.id]: c.n }))}
              />{" "}{c.text}
            </label>
          ))}
        </div>
      ))}

      <button type="button" data-testid="submit-answers" onClick={onSubmit} disabled={busy || done}>답안 제출</button>
      {done && <p><Link href={`/contests/${contestId}`}>대회 화면으로 돌아가 내 답안과 순위표 보기</Link></p>}
    </section>
  );
}
