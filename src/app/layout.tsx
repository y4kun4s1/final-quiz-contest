// 작성: 2026-12-13 14:45 (KST)
import type { Metadata } from "next";
import { Noto_Sans_KR, Do_Hyeon, Oswald } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { ResultProvider } from "@/components/ResultProvider";
import LoadingPopup from "@/components/LoadingPopup";
import SessionSync from "@/components/SessionSync";

const sans = Noto_Sans_KR({ weight: ["400", "500", "600", "700", "800"], display: "swap", preload: false, variable: "--font-sans" });
// 제목용 굵고 좁은 글꼴, 영문 작은 라벨용 글꼴
const display = Do_Hyeon({ weight: "400", display: "swap", preload: false, variable: "--font-display" });
const label = Oswald({ subsets: ["latin"], weight: ["500", "600"], display: "swap", variable: "--font-label" });

export const metadata: Metadata = {
  title: "공정한 온라인 퀴즈 대회",
  description: "출제자가 대회를 열고 응시자가 제한 시간 안에 푸는 퀴즈 대회",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${sans.variable} ${display.variable} ${label.variable}`}>
      <body>
        <ResultProvider>
          <Header />
          <main>{children}</main>
        </ResultProvider>
        <LoadingPopup />
        <SessionSync />
        <Footer />
      </body>
    </html>
  );
}
