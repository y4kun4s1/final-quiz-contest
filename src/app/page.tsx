// 작성: 2026-12-13 14:45 (KST)
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

type Contest = { id: string; title: string; starts_at: string; ends_at: string; setter_name: string };

function fmt(s: string) {
  return new Date(s).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", hour12: false });
}

export default async function Home() {
  const { supabase, user, profile } = await getSession();
  if (user && !profile) redirect("/onboarding");
  const { data } = await supabase.rpc("qz_list_contests");
  const contests = (data as Contest[] | null) ?? [];

  return (
    <section>
      <h1>대회 목록</h1>
      {contests.length === 0 && <p>아직 대회가 없습니다.</p>}
      {contests.map((c) => (
        <div className="card" key={c.id}>
          <Link data-testid="contest-link" href={`/contests/${c.id}`}>{c.title}</Link>
          <div>출제자 {c.setter_name} · {fmt(c.starts_at)} ~ {fmt(c.ends_at)} (한국 시각)</div>
        </div>
      ))}
    </section>
  );
}
