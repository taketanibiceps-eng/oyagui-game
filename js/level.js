// 作業②（掘削重機の手元：床付けのレベル確認）の決まり。画面は持たない。
// 流れ：回転レーザーを据える → 自動で水平になるのを待つ → 基準の杭で受光器を合わせて固定 →「止まれ」→ 了解 →
//       測る地点に標尺を立てて、受光器の表示を読む → 判断（重機で掘る／スコップで削る／ちょうど／掘りすぎ）→
//       旋回範囲の外へ出て「掘ってよし」→ くり返す
// 高さは mm。high：その地点の地面が、床付けの高さよりどれだけ高いか（＋＝まだ高い、－＝掘りすぎ）

export const TOL = 20;              // ±2cmまでは「ちょうど」
export const HAND_MAX = 50;         // これより高い所は、重機で掘ってもらう。これ以下は、スコップで削る
export const SHAVE = 10;            // スコップ1回で削れる高さ
export const LEVEL_SECONDS = 3;     // 据えてから、自動で水平になるまで
export const ACK_SECONDS = 1.2;     // 「止まれ」から、オペレーターの了解まで
export const DIG_SECONDS = 6;       // 「掘ってよし」から、掘り終わるまで
export const LOCK_TOL = 2;          // 受光器を固定してよいずれ
export const CHOICES = ['dig', 'hand', 'ok', 'over'];
export const LEVEL_MISTAKES = ['noCalib', 'misread', 'goInside'];
// 測る地点（重機の前。どれも旋回範囲の中）
export const POINTS = [
  { id: 1, x: 12.6, z: -2.6 },
  { id: 2, x: 12.4, z: -0.6 },
  { id: 3, x: 13.0, z: 0.9 },
  { id: 4, x: 14.2, z: -4.2 },
];

// その高さのときの、正しい判断
export function answerFor(high) {
  if (high > HAND_MAX) return 'dig';
  if (high > TOL) return 'hand';
  if (high >= -TOL) return 'ok';
  return 'over';
}
// 受光器の表示。矢印は「受光器を動かす向き」：▼（down）＝受光器が光より上にある＝地面が高い、▲（up）＝地面が低い
export function readout(high) {
  const mm = Math.round(Math.abs(high));
  return { arrow: Math.abs(high) < LOCK_TOL ? 'level' : high > 0 ? 'down' : 'up', mm };
}

export function createLevel(seed = 1) {
  const ok = { ok: true };
  const note = (name) => ({ ok: false, note: name });
  const mistake = (name) => ({ ok: false, mistake: name });
  const START = [82, 64, 38, 12];                 // はじめの高さ：重機で掘る所が2つ、スコップで削る所が1つ、ちょうどが1つ
  const turn = ((seed % 4) + 4) % 4;
  const residual = [31, -34];                     // 掘ってもらったあとの高さ：1つ目は削る高さ、2つ目は掘りすぎ
  let digTimer = 0; let ackTimer = 0;
  const L = {
    laser: null,                                   // { x, z, t：水平になるまでの進み }
    slide: (seed % 2 ? 1 : -1) * (70 + (seed * 37) % 60),   // 受光器の、光からのずれ（＋＝光より上）
    calibrated: false,
    hoe: 'dig',                                    // 'dig'（動いている）｜'stopping'（合図を出した。了解を待っている）｜'stopped'
    points: POINTS.map((p, i) => ({ ...p, high: START[(i + turn) % 4], judged: null, read: false })),
    get leveled() { return !!L.laser && L.laser.t >= LEVEL_SECONDS; },
    get working() { return L.hoe !== 'stopped'; },
    get digging() { return digTimer > 0; },
    get done() { return L.points.every((p) => p.judged === 'ok' || p.judged === 'over'); },
    get overs() { return L.points.filter((p) => p.judged === 'over').length; },
    // 今やること
    get step() {
      if (!L.laser) return 'laser';
      if (!L.leveled) return 'leveling';
      if (!L.calibrated) return 'calib';
      if (L.done) return 'report';
      if (digTimer > 0) return 'digging';
      if (L.hoe === 'stopping') return 'ack';
      if (L.working) return 'stop';
      if (L.points.every((p) => p.judged !== null) && L.points.some((p) => p.judged === 'dig')) return 'go';
      return 'measure';
    },

    // 回転レーザーを据える。nearHoe：旋回範囲の近く、soft：ぬかるみ（釜場・排水溝のそば）
    placeLaser(x, z, { nearHoe = false, soft = false } = {}) {
      if (L.laser) return { ok: false };
      if (nearHoe) return note('laserNear');
      if (soft) return note('laserSoft');
      L.laser = { x, z, t: 0 };
      return ok;
    },
    // 受光器を、標尺の上で上下にずらす（mm。＋＝上へ）
    slideBy(mm) { if (!L.calibrated) L.slide = Math.max(-300, Math.min(300, L.slide + mm)); },
    lock() {
      if (L.calibrated) return { ok: false };
      if (!L.leveled) return note('leveling');
      if (Math.abs(L.slide) > LOCK_TOL) return note('notOnGrade');
      L.calibrated = true;
      return ok;
    },
    // 「止まれ」の合図
    signalStop() { if (L.hoe !== 'dig' || digTimer > 0) return { ok: false }; L.hoe = 'stopping'; ackTimer = ACK_SECONDS; return ok; },
    // 地点 i に標尺を立てて、受光器の表示を読む
    read(i) {
      const p = L.points[i];
      if (!p) return { ok: false };
      if (L.working) return { ok: false, swing: true };
      if (!L.leveled) return note('leveling');
      if (!L.calibrated) return mistake('noCalib');
      p.read = true;
      return { ok: true, high: p.high, ...readout(p.high) };
    },
    judge(i, choice) {
      const p = L.points[i];
      if (!p || !CHOICES.includes(choice)) return { ok: false };
      if (!p.read) return note('readFirst');
      if (choice !== answerFor(p.high)) return mistake('misread');
      p.judged = choice;
      return ok;
    },
    // スコップで削る（1回）
    shave(i) {
      const p = L.points[i];
      if (!p || p.judged === 'ok' || p.judged === 'over') return { ok: false };
      if (p.judged !== 'hand') return note('judgeFirst');
      p.high -= SHAVE;
      if (Math.abs(p.high) <= TOL) p.judged = 'ok';
      return { ok: true, high: p.high };
    },
    // 「掘ってよし」の合図。inside：自分が旋回範囲の中にいるか
    go({ inside }) {
      if (L.working) return { ok: false };
      if (!L.points.some((p) => p.judged === 'dig')) return note('nothingToDig');
      if (inside) return mistake('goInside');
      L.hoe = 'dig'; digTimer = DIG_SECONDS;
      return ok;
    },
    tick(dt) {
      if (L.laser && L.laser.t < LEVEL_SECONDS) L.laser.t += dt;
      if (L.hoe === 'stopping') { ackTimer -= dt; if (ackTimer <= 0) L.hoe = 'stopped'; }
      if (digTimer > 0) {
        digTimer -= dt;
        if (digTimer <= 0) {
          digTimer = 0;
          for (const p of L.points) if (p.judged === 'dig') { p.high = residual.length ? residual.shift() : 0; p.judged = null; p.read = false; }
        }
      }
    },
    // 仕上がりの残り（0＝全部の地点が合っている）。掘りすぎは、見つけて報告すれば残りに数えない
    leftover() {
      const list = L.points.filter((p) => p.judged !== 'over');
      if (!list.length) return 0;
      return list.reduce((s, p) => s + Math.min(1, Math.max(0, Math.abs(p.high) - TOL) / 60), 0) / list.length;
    },
  };
  return L;
}
