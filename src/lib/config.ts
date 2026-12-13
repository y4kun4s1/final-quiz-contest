// 작성: 2026-12-13 14:45 (KST)
// 제출자 표시(공고 2.6.9항 submitter). 학번 끝 4자리와 이름. 제출자 본인 정보만 쓴다.
export const SUBMITTER = "1977 정지수";

export const BUILD_SHA = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7);

export const TIME_LIMIT_MINUTES = 5;
