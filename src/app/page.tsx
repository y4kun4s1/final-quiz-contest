// 작성: 2026-12-13 15:02 (KST)
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { fmtKst } from "@/lib/time";
import ContestForm from "@/components/ContestForm";
import Hero from "@/components/Hero";

type Contest = { id: string; title: string; starts_at: string; ends_at: string; setter_name: string };

export default async function Home() {
  const { supabase, user, profile } = await getSession();
  if (user && !profile) redirect("/onboarding");
  const { data } = await supabase.rpc("qz_list_contests");
  const contests = (data as Contest[] | null) ?? [];

  return (
    <section>
      <Hero kicker="CONTESTS" title="대회 목록">
        <p>{user ? "열려 있는 대회를 골라 들어가세요." : <>대회 화면과 순위표는 로그인 없이 볼 수 있습니다. 응시하거나 대회를 열려면 <Link href="/login">로그인</Link>하세요.</>}</p>
      </Hero>
      {profile?.role === "setter" && <ContestForm />}
      {contests.length === 0 && <p>아직 대회가 없습니다.</p>}
      {contests.map((c) => (
        <div className="card" key={c.id}>
          <Link data-testid="contest-link" href={`/contests/${c.id}`}>{c.title}</Link>
          <div>출제자 {c.setter_name} · {fmtKst(c.starts_at)} ~ {fmtKst(c.ends_at)} (한국 시각)</div>
        </div>
      ))}
    </section>
  );
}
