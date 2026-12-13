// 작성: 2026-12-13 14:45 (KST)
import { BUILD_SHA, SUBMITTER } from "@/lib/config";

export default function Footer() {
  return (
    <footer>
      <span data-testid="build-sha">{BUILD_SHA}</span>
      {" · "}
      <span data-testid="submitter">{SUBMITTER}</span>
    </footer>
  );
}
