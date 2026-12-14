// 작성: 2026-12-14 19:10 (KST)
"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

// 로그인 쿠키는 같은 브라우저의 모든 탭이 함께 쓴다. 다른 탭에서 계정을 바꾸면 이 탭의 머리글(이름·역할)이
// 이전 계정으로 남아 있어, 누른 단추가 다른 계정의 요청으로 처리된다(DB는 실제 세션 기준으로 막는다).
// 탭으로 돌아올 때 서버 화면을 다시 받아 와서 현재 세션과 맞춘다.
// 응시 화면에서는 하지 않는다(응시 중 화면 이탈 기록·답안 선택에 영향을 주지 않기 위해).
export default function SessionSync() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (pathname.endsWith("/attempt")) return;
    let last = 0;
    const sync = () => {
      if (document.hidden) return;
      const now = Date.now();
      if (now - last < 3000) return;
      last = now;
      router.refresh();
    };
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, [pathname, router]);

  return null;
}
