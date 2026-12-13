// 작성: 2026-12-13 15:02 (KST)
// 시각 칸의 값은 한국 시각으로 읽는다(공고 2.6.10항). Vercel 서버는 UTC이므로 직접 변환한다.
export function toIsoKst(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(s) && s.includes("T");
  const text = hasZone ? s : `${s.length === 16 ? `${s}:00` : s}+09:00`;
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// 예: 2026-12-15 09:00 (한국 시각)
export function fmtKst(iso: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}
