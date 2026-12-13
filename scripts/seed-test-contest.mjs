// 작성: 2026-12-13 15:50 (KST)
// 로컬·배포 시험용: 시험용 출제자(QA) 계정으로 로그인해 대회 1개와 승인된 문항을 만든다.
// tests/fixtures/solar-system.json 의 자료와 문항을 쓴다. 비밀번호는 .env.test.local 에서 읽는다(출력하지 않음).
// 사용법: node scripts/seed-test-contest.mjs [--start-min=3] [--len-min=20] [--no-approve-last]
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = {};
for (const f of [".env.local", ".env.test.local"]) {
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2];
  }
}
const arg = (k, d) => Number((process.argv.find((a) => a.startsWith("--" + k + "=")) ?? "").split("=")[1] ?? d);
const startMin = arg("start-min", 3);
const lenMin = arg("len-min", 20);

const fx = JSON.parse(readFileSync("tests/fixtures/solar-system.json", "utf8"));
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const { error: le } = await supabase.auth.signInWithPassword({ email: env.QA_SETTER_EMAIL, password: env.QA_PASSWORD });
if (le) { console.error("로그인 실패:", le.message); process.exit(1); }

const now = Date.now();
const starts = new Date(now + startMin * 60000).toISOString();
const ends = new Date(now + (startMin + lenMin) * 60000).toISOString();
const rpc = async (name, args) => {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(name + ": " + error.message);
  return data;
};

const id = await rpc("qz_create_contest", { p_title: fx.title, p_starts: starts, p_ends: ends, p_source: fx.source });
console.log("대회 id:", id, "시작:", starts);
for (const q of fx.questions) {
  const qid = await rpc("qz_save_question", {
    p_contest_id: id, p_id: null, p_body: q.body, p_choices: q.choices, p_correct: q.correct,
    p_criterion: q.criterion, p_evidence: q.evidence, p_evidence_source: fx.evidenceSource,
  });
  await rpc("qz_set_approval", { p_question_id: qid, p_approved: true });
}
console.log("승인한 문항:", fx.questions.length, "개");
