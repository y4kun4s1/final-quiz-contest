// 작성: 2026-12-13 15:02 (KST)
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { startAttempt } from "@/app/actions";
import { useResult } from "@/components/ResultProvider";
import { startLoading } from "@/components/LoadingPopup";

export default function StartButton({ contestId }: { contestId: string }) {
  const router = useRouter();
  const { setResult } = useResult();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    setBusy(true);
    const stop = startLoading("응시를 시작하는 중…");
    const r = await startAttempt(contestId);
    if (r.ok) {
      // 응시 화면으로 넘어갈 때까지 팝업을 둔다(화면이 바뀌면 자동으로 지워짐)
      router.push(`/contests/${contestId}/attempt`);
    } else {
      stop();
      setBusy(false);
      setResult(r.result);
    }
  }

  return (
    <button type="button" data-testid="start-attempt" onClick={onClick} disabled={busy}>
      응시 시작
    </button>
  );
}
