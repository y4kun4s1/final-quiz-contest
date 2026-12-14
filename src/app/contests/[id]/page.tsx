// 작성: 2026-12-13 15:02 (KST)
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { fmtKst } from "@/lib/time";
import SetterPanel, { type Q } from "@/components/SetterPanel";
import StartButton from "@/components/StartButton";
import ContestEditForm from "@/components/ContestEditForm";
import Hero from "@/components/Hero";

export const maxDuration = 60; // AI 초안 호출이 길어질 수 있음

type Contest = {
  id: string; title: string; starts_at: string; ends_at: string; reveal_at: string; server_now: string;
  setter_name: string; is_owner: boolean; my_role: "setter" | "player" | null; approved_count: number;
  source_text?: string; my_attempt: { id: string; submitted: boolean; leave_count: number } | null;
};
type Row = { place: number; name: string; score: number; elapsed: number };
type AttemptRow = { attempt_id: string; name: string; submitted_at: string | null; late: boolean; score: number | null; leave_count: number };
type MyAnswers = {
  score: number; revealed: boolean;
  rows: { question_id: string; body: string; choices: string[]; my_choice: number | null; correct_choice?: number }[];
};

export default async function ContestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSession();
  const { data: c0, error } = await supabase.rpc("qz_get_contest", { p_id: id });
  if (error || !c0) notFound();
  const c = c0 as Contest;
  const started = new Date(c.server_now) >= new Date(c.starts_at);

  const { data: lb } = await supabase.rpc("qz_get_leaderboard", { p_contest_id: id });
  const board = (lb as Row[] | null) ?? [];

  let questions: Q[] = [];
  let attempts: AttemptRow[] = [];
  if (c.is_owner) {
    questions = ((await supabase.rpc("qz_list_questions", { p_contest_id: id })).data as Q[] | null) ?? [];
    attempts = ((await supabase.rpc("qz_get_attempts", { p_contest_id: id })).data as AttemptRow[] | null) ?? [];
  }

  let mine: MyAnswers | null = null;
  if (c.my_attempt?.submitted) {
    mine = ((await supabase.rpc("qz_get_my_answers", { p_contest_id: id })).data as MyAnswers | null) ?? null;
  }

  return (
    <section>
      <Hero kicker="CONTEST" title={c.title}>
        <p>출제자 {c.setter_name}</p>
        <p>시작 {fmtKst(c.starts_at)} · 종료 {fmtKst(c.ends_at)} (한국 시각)</p>
        <p>정답 공개 {fmtKst(c.reveal_at)} (종료 시각 + 제한 시간 5분) · 응시 제한 시간 5분</p>
      </Hero>

      {/* 출제자 */}
      {c.is_owner && (
        <>
          {!started && (
            <ContestEditForm
              id={id}
              title={c.title}
              starts={fmtKst(c.starts_at).replace(" ", "T")}
              ends={fmtKst(c.ends_at).replace(" ", "T")}
            />
          )}
          <h2>문항 관리</h2>
          <SetterPanel contestId={id} started={started} sourceText={c.source_text ?? ""} questions={questions} />
          <h2>응시 목록</h2>
          {attempts.length === 0 ? (
            <p>아직 응시한 사람이 없습니다. 출제자는 응시 화면을 벗어난 횟수를 보고 필요하면 앱 밖에서 따로 확인할 수 있습니다.</p>
          ) : (
            <table>
              <thead><tr><th>이름</th><th>상태</th><th>점수</th><th>화면을 벗어난 횟수</th></tr></thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.attempt_id}>
                    <td>{a.name}</td>
                    <td>{a.submitted_at ? (a.late ? "지각 제출" : "제출") : "미제출"}</td>
                    <td>{a.score ?? "-"}</td>
                    <td data-testid="leave-count">{a.leave_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {/* 응시자 / 외부인 */}
      {!c.is_owner && (
        <div className="card">
          {!user && <p>응시하려면 <Link href="/login">로그인</Link>하세요. 순위표는 로그인 없이 볼 수 있습니다.</p>}
          {user && c.my_role === "setter" && <p>출제자는 응시할 수 없습니다.</p>}
          {user && c.my_role === "player" && !c.my_attempt && (
            <>
              <p>응시 제한 시간은 시작한 때부터 5분입니다. 한 대회에 한 번만 응시할 수 있고, 시작한 뒤에는 다시 시작할 수 없습니다.</p>
              <StartButton contestId={id} />
            </>
          )}
          {user && c.my_role === "player" && c.my_attempt && !c.my_attempt.submitted && (
            <p>응시 중인 대회입니다. <Link href={`/contests/${id}/attempt`}>이어 풀기</Link></p>
          )}
          {user && c.my_role === "player" && c.my_attempt?.submitted && <p>답안을 이미 제출했습니다.</p>}
        </div>
      )}
      {c.is_owner && <p>출제자는 자기가 만든 대회에 응시할 수 없습니다.</p>}

      {mine && (
        <div data-testid="my-answers" className="card">
          <h2>내 답안</h2>
          <p>내 점수: <span data-testid="my-score">{mine.score}</span></p>
          {!mine.revealed && <p>문항별 결과와 정해진 답은 {fmtKst(c.reveal_at)} 이후에 공개됩니다.</p>}
          {mine.rows.map((r, i) => (
            <div key={r.question_id} data-testid="my-answer-row" className="card">
              <p>{i + 1}. {r.body}</p>
              <p>내가 고른 선택지: <span data-testid="my-choice">{r.my_choice ? r.choices[r.my_choice - 1] : "고르지 않음"}</span></p>
              {mine.revealed && r.correct_choice && (
                <p>정답 선택지: <span data-testid="correct-choice">{r.choices[r.correct_choice - 1]}</span></p>
              )}
            </div>
          ))}
        </div>
      )}

      <h2>순위표</h2>
      <p>제한 시간 안에 답안을 낸 응시만 보입니다. 점수가 같으면 문제 풀이에 걸린 시간(초)이 짧은 사람이 앞섭니다.</p>
      {board.length === 0 ? (
        <p>아직 순위가 없습니다.</p>
      ) : (
        <table>
          <thead><tr><th>순위</th><th>이름</th><th>점수</th><th>걸린 시간(초)</th></tr></thead>
          <tbody>
            {board.map((r, i) => (
              <tr key={i} data-testid="leaderboard-row">
                <td data-testid="rank">{r.place}</td>
                <td data-testid="name">{r.name}</td>
                <td data-testid="score">{r.score}</td>
                <td data-testid="elapsed">{r.elapsed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
