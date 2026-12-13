// 작성: 2026-12-13 19:21 (KST)
import { ResultBox } from "@/components/ResultProvider";

// 화면 맨 위의 검은 제목 띠. 제목(h1)과 짧은 안내를 담고, 바로 아래에 결과 메시지(result)를 둔다.
// 화면마다 결과 메시지는 1개만 있어야 하므로(공고 2.6.6항) ResultBox는 여기에서만 그린다.
export default function Hero({
  kicker, title, children,
}: { kicker?: string; title: string; children?: React.ReactNode }) {
  return (
    <>
      <div className="hero">
        <div className="hero-in">
          {kicker && <div className="kicker">{kicker}</div>}
          <h1>{title}</h1>
          {children && <div className="hero-sub">{children}</div>}
        </div>
      </div>
      <ResultBox />
    </>
  );
}
