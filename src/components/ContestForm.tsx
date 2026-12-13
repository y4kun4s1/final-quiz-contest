// 작성: 2026-12-13 15:02 (KST)
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createContest } from "@/app/actions";
import { useResult } from "@/components/ResultProvider";
import { startLoading } from "@/components/LoadingPopup";

export default function ContestForm() {
  const router = useRouter();
  const { setResult } = useResult();
  const [title, setTitle] = useState("");
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const stop = startLoading("대회를 만드는 중…");
    const r = await createContest(title, starts, ends);
    setResult(r.result);
    if (r.ok && r.id) {
      router.push(`/contests/${r.id}`);
    } else {
      stop();
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card">
      <h2>대회 개최</h2>
      <p>시각은 한국 시각입니다. 대회 길이는 6분 이상 24시간 이하이고, 시작은 지금 이후여야 합니다.</p>
      <label>대회 이름
        <input data-testid="contest-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required />
      </label>
      <label>시작 시각
        <input data-testid="contest-starts" type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} required />
      </label>
      <label>종료 시각
        <input data-testid="contest-ends" type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} required />
      </label>
      <button type="submit" data-testid="contest-save" disabled={busy}>저장</button>
    </form>
  );
}
