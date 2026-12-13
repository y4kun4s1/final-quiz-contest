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

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setMsg("로그인하지 못했습니다. 이메일과 비밀번호를 확인하세요.");
      return;
    }
    router.push("/");
    router.refresh();
  }

  async function onGithub() {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: "github",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }

  return (
    <section>
      <h1>로그인</h1>
      <button type="button" data-testid="login-github" onClick={onGithub}>
        깃허브로 로그인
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
        <button type="submit" data-testid="login-submit">로그인</button>
      </form>
      {msg && <p role="alert">{msg}</p>}
    </section>
  );
}
