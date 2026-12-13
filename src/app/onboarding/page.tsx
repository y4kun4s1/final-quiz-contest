// 작성: 2026-12-13 14:45 (KST)
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import SubmitButton from "@/components/SubmitButton";
import Hero from "@/components/Hero";

async function setRole(formData: FormData) {
  "use server";
  const { supabase, user, profile } = await getSession();
  if (!user) redirect("/login");
  if (profile) redirect("/");
  const role = String(formData.get("role") ?? "");
  const name = String(formData.get("display_name") ?? "").trim();
  const { error } = await supabase.rpc("qz_set_role", { p_role: role, p_display_name: name });
  if (error) redirect("/onboarding?error=1");
  redirect("/");
}

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { user, profile } = await getSession();
  if (!user) redirect("/login");
  if (profile) redirect("/");
  const sp = await searchParams;
  const meta = (user.user_metadata ?? {}) as Record<string, string>;
  const defaultName = meta.user_name ?? meta.name ?? "";

  return (
    <section>
      <Hero kicker="WELCOME" title="역할 선택"><p>역할은 한 번 정하면 바꿀 수 없습니다.</p></Hero>
      <form action={setRole} className="card auth">
        <label>
          표시 이름
          <input name="display_name" defaultValue={defaultName} maxLength={40} required />
        </label>
        <fieldset>
          <legend>역할</legend>
          <label><input type="radio" name="role" value="player" defaultChecked /> 응시자</label>
          <label><input type="radio" name="role" value="setter" /> 출제자</label>
        </fieldset>
        <SubmitButton pendingText="저장 중… 잠시만 기다려 주세요">정하기</SubmitButton>
      </form>
      {/* 주소의 문구를 그대로 보여 주지 않고, 정해 둔 문구만 보여 준다(문구 위조 방지) */}
      {sp.error && <p role="alert">역할을 정하지 못했습니다. 이름과 역할을 확인하세요.</p>}
    </section>
  );
}
