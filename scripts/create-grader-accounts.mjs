// 작성: 2026-12-13 15:02 (KST)
// 채점용 계정 5개(출제자 2, 응시자 3)를 만든다(공고 4.2절 1번).
// 사용법(PowerShell, 저장소 맨 위 폴더에서). 값은 본인 터미널에서만 입력하고 대화나 커밋에 붙이지 않는다.
//   $env:SUPABASE_URL = "https://프로젝트ID.supabase.co"
//   $env:SUPABASE_SECRET_KEY = "sb_secret_..."        # Supabase 대시보드의 secret 키. 서버 전용
//   $env:PW_SETTER1 = "..."; $env:PW_SETTER2 = "..."
//   $env:PW_PLAYER1 = "..."; $env:PW_PLAYER2 = "..."; $env:PW_PLAYER3 = "..."   # e-class 쪽지의 비밀번호
//   node scripts/create-grader-accounts.mjs
// 여러 번 실행해도 안전하다(이미 있으면 비밀번호와 프로필만 맞춘다). 비밀번호는 출력하지 않는다.

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) { console.error("SUPABASE_URL, SUPABASE_SECRET_KEY 가 필요합니다."); process.exit(1); }

const ACCOUNTS = [
  { email: "haewoong150+setter1@gmail.com", name: "출제자1", role: "setter", pw: process.env.PW_SETTER1 },
  { email: "haewoong150+setter2@gmail.com", name: "출제자2", role: "setter", pw: process.env.PW_SETTER2 },
  { email: "haewoong150+player1@gmail.com", name: "응시자1", role: "player", pw: process.env.PW_PLAYER1 },
  { email: "haewoong150+player2@gmail.com", name: "응시자2", role: "player", pw: process.env.PW_PLAYER2 },
  { email: "haewoong150+player3@gmail.com", name: "응시자3", role: "player", pw: process.env.PW_PLAYER3 },
];

const H = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

async function findUserId(email) {
  for (let page = 1; page < 20; page++) {
    const r = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=200`, { headers: H });
    const j = await r.json();
    const hit = (j.users ?? []).find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit.id;
    if (!j.users || j.users.length < 200) return null;
  }
  return null;
}

for (const a of ACCOUNTS) {
  if (!a.pw) { console.error(`${a.email}: 비밀번호 환경 변수가 없어 건너뜀`); continue; }
  let id;
  const r = await fetch(`${url}/auth/v1/admin/users`, {
    method: "POST", headers: H,
    body: JSON.stringify({ email: a.email, password: a.pw, email_confirm: true }),
  });
  const j = await r.json();
  if (r.ok) {
    id = j.id;
  } else {
    id = await findUserId(a.email);
    if (!id) { console.error(`${a.email}: 만들지 못함 (${j.msg ?? j.error_code ?? r.status})`); continue; }
    await fetch(`${url}/auth/v1/admin/users/${id}`, {
      method: "PUT", headers: H, body: JSON.stringify({ password: a.pw, email_confirm: true }),
    });
  }
  const p = await fetch(`${url}/rest/v1/qz_profiles?on_conflict=user_id`, {
    method: "POST",
    headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ user_id: id, display_name: a.name, role: a.role }),
  });
  console.log(`${a.email}: ${p.ok ? "준비됨" : "프로필 저장 실패 " + p.status + " " + (await p.text())}`);
}
