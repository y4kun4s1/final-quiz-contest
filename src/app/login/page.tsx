// 작성: 2026-12-13 14:45 (KST)
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");

  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setMsg("");
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setMsg("로그인하지 못했습니다. 이메일과 비밀번호를 확인하세요.");
      setBusy(false);
      return;
    }
    // 성공하면 화면이 넘어갈 때까지 단추를 잠가 둔다(느린 서버에서 두 번 누르는 것을 막음).
    router.push("/");
    router.refresh();
  }

  async function onGithub() {
    if (busy) return;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "github",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setMsg("깃허브 로그인을 시작하지 못했습니다. 잠시 뒤 다시 시도하세요.");
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>로그인</h1>
      <button type="button" data-testid="login-github" onClick={onGithub} disabled={busy}>
        {busy ? "처리 중…" : "깃허브로 로그인"}
      </button>
      <h2>이메일로 로그인</h2>
      <form onSubmit={onSubmit}>
        <label>
          이메일
          <input data-testid="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          비밀번호
          <input data-testid="login-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <button type="submit" data-testid="login-submit" disabled={busy}>{busy ? "로그인 중…" : "로그인"}</button>
      </form>
      {msg && <p role="alert">{msg}</p>}
    </section>
  );
}
