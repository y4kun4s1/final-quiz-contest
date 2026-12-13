// 작성: 2026-12-13 18:49 (KST)
"use client";

import { useEffect } from "react";
import { useFormStatus } from "react-dom";
import { startLoading } from "@/components/LoadingPopup";

// 서버 동작(form action)이 끝날 때까지 누를 수 없게 하고 "처리 중…"을 보여 주는 제출 단추.
// 서버가 느려도 사용자가 눌렸는지 알 수 있고, 같은 요청이 두 번 가지 않게 한다.
export default function SubmitButton({
  children,
  pendingText = "처리 중…",
  ...rest
}: { pendingText?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!pending) return;
    return startLoading(pendingText);
  }, [pending, pendingText]);
  return (
    <button {...rest} type="submit" disabled={pending || rest.disabled} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
