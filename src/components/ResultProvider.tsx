// 작성: 2026-12-13 15:02 (KST)
"use client";

import { createContext, useContext, useState } from "react";
import { usePathname } from "next/navigation";

type Ctx = { setResult: (text: string) => void; text: string };
const ResultCtx = createContext<Ctx>({ setResult: () => {}, text: "" });

export function ResultProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState({ text: "", path: "" });
  const value: Ctx = {
    setResult: (text) => setState({ text, path: pathname }),
    text: state.path === pathname ? state.text : "",
  };
  return <ResultCtx.Provider value={value}>{children}</ResultCtx.Provider>;
}

export const useResult = () => useContext(ResultCtx);

// 화면마다 result 는 1개만 둔다(공고 2.6.6항)
export function ResultBox() {
  const { text } = useResult();
  if (!text) return null;
  return <p data-testid="result" role="status" className="result">{text}</p>;
}
