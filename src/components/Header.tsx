// 작성: 2026-12-13 14:45 (KST)
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import SubmitButton from "./SubmitButton";

async function logout() {
  "use server";
  const { supabase } = await getSession();
  await supabase.auth.signOut();
  redirect("/");
}

export default async function Header() {
  const { user, profile } = await getSession();
  return (
    <header>
      <Link href="/">퀴즈 대회</Link>
      <nav>
        {user ? (
          <>
            <span>{profile ? `${profile.display_name} (${profile.role === "setter" ? "출제자" : "응시자"})` : "역할 미정"}</span>
            <form action={logout}>
              <SubmitButton data-testid="logout" pendingText="로그아웃 중…">로그아웃</SubmitButton>
            </form>
          </>
        ) : (
          <Link href="/login">로그인</Link>
        )}
      </nav>
    </header>
  );
}
