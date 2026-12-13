// 작성: 2026-12-13 14:45 (KST)
import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { ResultProvider, ResultBox } from "@/components/ResultProvider";

export const metadata: Metadata = {
  title: "공정한 온라인 퀴즈 대회",
  description: "출제자가 대회를 열고 응시자가 제한 시간 안에 푸는 퀴즈 대회",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <ResultProvider>
          <Header />
          <main>
            <ResultBox />
            {children}
          </main>
        </ResultProvider>
        <Footer />
      </body>
    </html>
  );
}
