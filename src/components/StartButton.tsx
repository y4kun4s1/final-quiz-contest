// 작성: 2026-12-13 15:02 (KST)
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { startAttempt } from "@/app/actions";
import { useResult } from "@/components/ResultProvider";

export default function StartButton({ contestId }: { contestId: string }) {
  const router = useRouter();
  const { setResult } = useResult();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    setBusy(true);
    const r = await startAttempt(contestId);
    setBusy(false);
    if (r.ok) {
      router.push(`/contests/${contestId}/attempt`);
    } else {
      setResult(r.result);
    }
  }

  return (
    <button type="button" data-testid="start-attempt" onClick={onClick} disabled={busy}>
      응시 시작
    </button>
  );
}
