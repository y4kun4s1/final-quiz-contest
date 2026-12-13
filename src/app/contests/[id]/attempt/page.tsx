// 작성: 2026-12-13 15:02 (KST)
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import AttemptRunner, { type AQ } from "@/components/AttemptRunner";

type MyAttempt = {
  attempt_id: string; deadline: string; server_now: string; submitted: boolean;
  leave_count: number; questions: AQ[] | null;
};

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSession();
  if (!user) redirect("/login");
  const { data } = await supabase.rpc("qz_get_my_attempt", { p_contest_id: id });
  const a = data as MyAttempt | null;
  if (!a) redirect(`/contests/${id}`);
  if (a.submitted || !a.questions) redirect(`/contests/${id}`);
  if (!a) notFound();
  return (
    <AttemptRunner
      attemptId={a.attempt_id}
      contestId={id}
      questions={a.questions}
      deadlineMs={new Date(a.deadline).getTime()}
      serverNowMs={new Date(a.server_now).getTime()}
      initialLeave={a.leave_count}
    />
  );
}
