// 작성: 2026-12-13 19:14 (KST)
"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

// 화면 위쪽에 작게 뜨는 "처리 중" 팝업. 어느 컴포넌트에서든 startLoading()으로 켜고 반환된 함수로 끈다.
// 여러 작업이 겹치면 가장 최근 문구를 보여 주고 모두 끝나야 사라진다.
type Item = { id: number; text: string };
let items: Item[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
let snapshot = "";
const getSnapshot = () => snapshot;
const update = () => { snapshot = items.length ? items[items.length - 1].text : ""; emit(); };

export function startLoading(text: string, maxMs = 60000): () => void {
  const id = nextId++;
  items = [...items, { id, text }];
  update();
  const timer = setTimeout(() => stop(), maxMs); // 혹시 끄는 것을 놓쳐도 영원히 남지 않게 한다
  function stop() {
    clearTimeout(timer);
    if (!items.some((i) => i.id === id)) return;
    items = items.filter((i) => i.id !== id);
    update();
  }
  return stop;
}

function clearAll() {
  if (items.length === 0) return;
  items = [];
  update();
}

export default function LoadingPopup() {
  const text = useSyncExternalStore(subscribe, getSnapshot, () => "");
  const pathname = usePathname();

  // 다른 화면으로 넘어가면 남은 팝업을 지운다(로그인 성공 뒤 이동 같은 경우)
  useEffect(() => { clearAll(); }, [pathname]);

  // 같은 사이트 안의 링크를 누르면 화면이 바뀔 때까지 팝업을 보여 준다
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      startLoading("불러오는 중…", 15000);
    };
    // 캡처 단계에서 받는다: Next의 링크가 클릭을 처리하며 preventDefault를 부르기 전에 확인해야 한다
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (!text) return null;
  return (
    <div className="loading-popup" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
