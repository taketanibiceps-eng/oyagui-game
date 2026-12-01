// 採点。かかった時間と仕上がりから、S〜E のランクを付ける。画面は持たない。

export const RANKS = ['S', 'A', 'B', 'C', 'D', 'E'];

export const MISTAKE_SECONDS = 10;  // 間違い1回につき足す秒数
export const EXTRA_SECONDS = 5;     // 要らない道具1つにつき足す秒数
export const TIME_FULL = 600;       // この秒数までなら、時間の点は満点（仮。切る作業と階段が入ったので延ばした。実際の時間を聞いてから直す）
export const TIME_ZERO = 1200;      // この秒数を超えると、時間の点は0
// 作業ごとの時間の基準 [満点までの秒数, 0点になる秒数]（作業②・③も仮。実際の時間を聞いてから直す）
export const TIME_BY_JOB = { job1: [TIME_FULL, TIME_ZERO], job2: [360, 840], job3: [360, 840] };
const FINISH_MAX = 60;              // 仕上がりの点（満点）
const TIME_MAX = 40;                // 時間の点（満点）
const BOARDS = 3;

// 作業①の仕上がりの残り（0＝全部できた、1＝何もできていない）
// soil：{pile, base, face}（どれも0〜1）、boards：入れた矢板それぞれの出来（0＝よい）
export function finish1({ soil, boards }) {
  const steel = 0.7 * soil.pile + 0.3 * soil.base;
  const done = boards.reduce((s, q) => s + q, 0) + (BOARDS - boards.length);
  return 0.3 * steel + 0.15 * soil.face + 0.55 * done / BOARDS;
}

export function score({ leftover, seconds, mistakes, extraTools, job = 'job1' }) {
  const [full, zero] = TIME_BY_JOB[job];
  const penaltySeconds = mistakes * MISTAKE_SECONDS + extraTools * EXTRA_SECONDS;
  const totalSeconds = seconds + penaltySeconds;
  const finishPoints = FINISH_MAX * (1 - leftover) * (1 - leftover);
  const timePoints = TIME_MAX * Math.min(1, Math.max(0, (zero - totalSeconds) / (zero - full)));
  const points = Math.round(finishPoints + timePoints);
  let rank = 'E';
  if (points >= 92 && leftover <= 0.02) rank = 'S';        // S は、ほぼ残りなしが条件
  else if (points >= 82 && leftover <= 0.08) rank = 'A';
  else if (points >= 70) rank = 'B';
  else if (points >= 58) rank = 'C';
  else if (points >= 45) rank = 'D';
  return { rank, points, finishPoints, timePoints, penaltySeconds, totalSeconds, leftover };
}

// 秒 → 「分:秒.1桁」
export function formatTime(seconds) {
  const tenths = Math.floor(seconds * 10);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return m + ':' + String(s).padStart(2, '0') + '.' + (tenths % 10);
}
