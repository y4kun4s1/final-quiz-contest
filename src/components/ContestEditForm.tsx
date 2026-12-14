// 작성: 2026-12-14 18:50 (KST)
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateContest } from "@/app/actions";
import { useResult } from "@/components/ResultProvider";
import { startLoading } from "@/components/LoadingPopup";

// 시작 전의 대회에서만 보인다. 시작 뒤에는 DB가 막으므로 화면에서도 보이지 않게 한다(보조).
export default function ContestEditForm(props: { id: string; title: string; starts: string; ends: string }) {
  const router = useRouter();
  const { setResult } = useResult();
  const [title, setTitle] = useState(props.title);
  const [starts, setStarts] = useState(props.starts);
  const [ends, setEnds] = useState(props.ends);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const stop = startLoading("대회를 고치는 중…");
    try {
      const r = await updateContest(props.id, title, starts, ends);
      setResult(r.result);
      if (r.ok) router.refresh();
    } finally {
      stop();
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card">
      <h2>대회 이름·시각 고치기</h2>
      <p>시작 시각 전에만 고칠 수 있습니다. 시각은 한국 시각이고, 대회 길이는 6분 이상 24시간 이하, 시작은 지금 이후여야 합니다.</p>
      <label>대회 이름
        <input data-testid="contest-edit-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required />
      </label>
      <label>시작 시각
        <input data-testid="contest-edit-starts" type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} required />
      </label>
      <label>종료 시각
        <input data-testid="contest-edit-ends" type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} required />
      </label>
      <button type="submit" data-testid="contest-edit-save" disabled={busy}>고쳐 저장</button>
    </form>
  );
}
