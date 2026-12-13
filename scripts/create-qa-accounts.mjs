// 작성: 2026-12-13 15:20 (KST)
// 로컬 화면 시험용 계정 3개(출제자 1, 응시자 2)를 만든다. 채점용 계정과 무관한 임시 계정이다.
// 비밀번호는 무작위로 만들어 .env.test.local(커밋 금지, .gitignore의 .env* 에 포함)에 저장한다.
// 사용법: SUPABASE_URL, SUPABASE_SECRET_KEY 환경 변수를 입력한 PowerShell에서
//   node scripts/create-qa-accounts.mjs
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) { console.error("SUPABASE_URL, SUPABASE_SECRET_KEY 가 필요합니다."); process.exit(1); }

const pw = "Qa-" + randomBytes(9).toString("base64url");
const ACCOUNTS = [
  { email: "qa-setter@t.test", name: "QA출제자", role: "setter", env: "QA_SETTER_EMAIL" },
  { email: "qa-player1@t.test", name: "QA응시자1", role: "player", env: "QA_PLAYER1_EMAIL" },
  { email: "qa-player2@t.test", name: "QA응시자2", role: "player", env: "QA_PLAYER2_EMAIL" },
];
const H = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

async function findUserId(email) {
  const r = await fetch(`${url}/auth/v1/admin/users?page=1&per_page=200`, { headers: H });
  const j = await r.json();
  return (j.users ?? []).find((u) => u.email === email)?.id ?? null;
}

let out = `QA_PASSWORD=${pw}\n`;
for (const a of ACCOUNTS) {
  const r = await fetch(`${url}/auth/v1/admin/users`, {
    method: "POST", headers: H, body: JSON.stringify({ email: a.email, password: pw, email_confirm: true }),
  });
  const j = await r.json();
  let id = r.ok ? j.id : await findUserId(a.email);
  if (!id) { console.error(`${a.email}: 만들지 못함`); continue; }
  if (!r.ok) await fetch(`${url}/auth/v1/admin/users/${id}`, { method: "PUT", headers: H, body: JSON.stringify({ password: pw }) });
  const p = await fetch(`${url}/rest/v1/qz_profiles?on_conflict=user_id`, {
    method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ user_id: id, display_name: a.name, role: a.role }),
  });
  out += `${a.env}=${a.email}\n`;
  console.log(`${a.email}: ${p.ok ? "준비됨" : "프로필 저장 실패 " + p.status}`);
}
writeFileSync(".env.test.local", out);
console.log(".env.test.local 에 시험용 비밀번호를 저장했습니다(커밋되지 않음).");
