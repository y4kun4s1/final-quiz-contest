// 작성: 2026-12-13 14:45 (KST)
import type { NextConfig } from "next";

// 보안 헤더: 다른 사이트가 이 앱을 프레임에 넣어 단추를 가로채는 것(클릭재킹)과 형식 추측을 막는다.
// CSP는 frame-ancestors만 둔다(전체 CSP는 Next의 인라인 스크립트를 깨뜨릴 수 있어 두지 않음).
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
