// 作業②（掘削重機の手元：床付けの掘削）の決まり。画面は持たない。
// 一般的なやり方：重機は床付けの高さの少し上で止める（機械では、ちょうどには仕上げられない）→ 残りは人力ですき取る →
//                掘りすぎた所は、土を戻さない（地盤が乱れる）。そのままにして報告する。
// 流れ：回転レーザーを据える → 水平になるのを待つ → 基準の杭で受光器を合わせて固定 →
//       区画ごとに［重機が掘る →「止まれ」→ 了解 → 標尺で測る → 判断 →（まだ高い：外へ出て、もう一度下げてもらう）→
//       人力ですき取る → 外へ出て「掘ってよし」→ 重機が1区画ぶん後退して、次を掘る］→ 報告
// 高さは mm。high：その区画の地面が、床付けの高さよりどれだけ高いか（＋＝まだ高い、－＝掘りすぎ）

import { HOE } from './world.js';

export const TOL = 20;              // ±2cmまでは「ちょうど」
export const HAND_MAX = 50;         // これより高い所は、重機でもう一度下げてもらう。これ以下は、人力ですき取る
export const SHAVE = 10;            // 人力1回ですき取れる高さ
export const BENCH = 300;           // 掘る前の高さ（床付けまで30cm残してある）
export const LEVEL_SECONDS = 3;     // 据えてから、自動で水平になるまで
export const ACK_SECONDS = 2.4;     // 「止まれ」から、オペレーターの了解まで（アームをたたんで、バケットを地面に下ろす時間）
export const DIG_SECONDS = 6;       // 「掘ってよし」から、ひと区切り掘り終わるまで
export const MOVE_SECONDS = 3;      // 重機が、1区画ぶん後退する時間
export const LOCK_TOL = 2;          // 受光器を固定してよいずれ
export const ZONE_LENGTH = 2.4;     // 1区画の長さ（重機が1回に後退する長さ）
export const HOE_REACH = 2.6;       // 重機の中心から、掘っている区画の真ん中まで
// 掘る帯：重機の通る列。west：掘る前の土が残っている、西の端
export const LANE = { z0: HOE.z - 1.8, z1: HOE.z + 1.8, west: 8.0 };
export const CHOICES = ['dig', 'hand', 'ok', 'over'];
export const LEVEL_MISTAKES = ['noCalib', 'misread', 'goInside', 'backfill'];
// 区画（東の端から西へ）。x・z：標尺を立てて測る所
export const POINTS = [
  { id: 1, x: 16.8, z: HOE.z + 0.9 },
  { id: 2, x: 16.8 - ZONE_LENGTH, z: HOE.z + 0.9 },
  { id: 3, x: 16.8 - ZONE_LENGTH * 2, z: HOE.z + 0.9 },
];
// その区画を掘るときに、重機が立つ所
export const hoeStand = (zone) => ({ x: POINTS[zone].x - HOE_REACH, z: HOE.z });
// 重機が1回掘ったあとの高さ（区画ごと）：まだ高い → もう一度で人力の高さ／はじめから人力の高さ／掘りすぎ
const PLAN = [[80, 40], [40], [-35]];
const AFTER_PLAN = 35;              // 予定より多く掘ってもらったときの高さ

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
  const turn = (((seed + 2) % 3) + 3) % 3;
  const plans = POINTS.map((_, i) => [...PLAN[(i + turn) % 3]]);
  let digTimer = 0; let ackTimer = 0; let from = 0; let to = 0;
  const settled = (p) => p.judged === 'ok' || (p.judged === 'over' && p.left);
  const L = {
    laser: null,                                   // { x, z, t：水平になるまでの進み }
    slide: (seed % 2 ? 1 : -1) * (70 + (seed * 37) % 60),   // 受光器の、光からのずれ（＋＝光より上）
    calibrated: false,
    hoe: 'dig',                                    // 'dig'（動いている）｜'stopping'（合図を出した。了解を待っている）｜'stopped'
    zone: 0,                                       // 今、重機が掘っている区画
    // left：掘りすぎを、そのままにして報告すると決めた
    points: POINTS.map((p, i) => ({ ...p, high: i === 0 ? plans[0].shift() : BENCH, judged: null, read: false, left: false })),
    get leveled() { return !!L.laser && L.laser.t >= LEVEL_SECONDS; },
    get working() { return L.hoe !== 'stopped'; },
    get parking() { return L.hoe !== 'dig'; },                 // アームをたたんで、バケットを地面に下ろしている（下ろしている途中も）
    get digging() { return digTimer > 0; },
    get moving() { return digTimer > DIG_SECONDS; },           // 後退している間
    get hoeX() { return hoeStand(L.zone).x; },
    get done() { return L.points.every(settled); },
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
      const p = L.points[L.zone];
      if (p.judged === null) return 'measure';
      if (p.judged === 'hand') return 'hand';
      if (p.judged === 'over' && !p.left) return 'over';
      return 'go';
    },

    // 回転レーザーを据える。nearHoe：旋回範囲の近く、soft：ぬかるみ（釜場・排水溝のそば）や、掘る前の土の上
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
    // 「止まれ」の合図。掘っている途中（ひと区切りの前）は、出さない
    signalStop() { if (L.hoe !== 'dig' || digTimer > 0 || L.done) return { ok: false }; L.hoe = 'stopping'; ackTimer = ACK_SECONDS; return ok; },
    // 区画 i に標尺を立てて、受光器の表示を読む
    read(i) {
      const p = L.points[i];
      if (!p) return { ok: false };
      if (i > L.zone) return note('notDugYet');
      if (L.working) return { ok: false, swing: true };
      if (!L.leveled) return note('leveling');
      if (!L.calibrated) return mistake('noCalib');
      p.read = true;
      return { ok: true, high: p.high, ...readout(p.high) };
    },
    judge(i, choice) {
      const p = L.points[i];
      if (!p || !CHOICES.includes(choice) || settled(p)) return { ok: false };
      if (!p.read) return note('readFirst');
      if (choice !== answerFor(p.high)) return mistake('misread');
      p.judged = choice;
      return ok;
    },
    // 重機に「あと何センチ」と伝える数字
    moreCm(i) { return Math.max(1, Math.round((L.points[i].high - AFTER_PLAN) / 10)); },
    // 人力ですき取る（1回）
    shave(i) {
      const p = L.points[i];
      if (!p || p.judged === 'ok' || p.judged === 'over') return { ok: false };
      if (p.judged !== 'hand') return note('judgeFirst');
      p.high -= SHAVE;
      if (Math.abs(p.high) <= TOL) p.judged = 'ok';
      return { ok: true, high: p.high };
    },
    // 掘りすぎた所の扱い。how：'backfill'（土を戻してならす）｜'leave'（そのままにして報告する）
    treat(i, how) {
      const p = L.points[i];
      if (!p || p.judged !== 'over' || p.left) return { ok: false };
      if (how === 'backfill') return mistake('backfill');
      if (how !== 'leave') return { ok: false };
      p.left = true;
      return ok;
    },
    // 「掘ってよし」の合図。inside：自分が旋回範囲の中にいるか。
    // まだ高い区画は、同じ所をもう一度。片づいた区画は、重機が1区画ぶん後退して次を掘る
    go({ inside }) {
      if (L.working) return { ok: false };
      const p = L.points[L.zone];
      if (p.judged === null) return note('gradeFirst');
      if (p.judged === 'hand') return note('finishFirst');
      if (p.judged === 'over' && !p.left) return note('overFirst');
      const again = p.judged === 'dig';
      if (!again && L.zone >= L.points.length - 1) return note('nothingToDig');
      if (inside) return mistake('goInside');
      if (!again) L.zone += 1;
      const q = L.points[L.zone];
      from = q.high; to = plans[L.zone].length ? plans[L.zone].shift() : AFTER_PLAN;
      q.judged = null; q.read = false;
      L.hoe = 'dig'; digTimer = DIG_SECONDS + (again ? 0 : MOVE_SECONDS);
      return again ? { ok: true, again: true } : { ok: true, next: true };
    },
    tick(dt) {
      if (L.laser && L.laser.t < LEVEL_SECONDS) L.laser.t += dt;
      if (L.hoe === 'stopping') { ackTimer -= dt; if (ackTimer <= 0) L.hoe = 'stopped'; }
      if (digTimer > 0) {
        digTimer = Math.max(0, digTimer - dt);
        const q = L.points[L.zone];
        if (digTimer <= DIG_SECONDS) q.high = to + (from - to) * (digTimer / DIG_SECONDS);     // 掘っている間に、だんだん下がる
      }
    },
    // 仕上がりの残り（0＝全部の区画が合っている）。掘りすぎは、見つけて報告すれば残りに数えない
    leftover() {
      const list = L.points.filter((p) => p.judged !== 'over');
      if (!list.length) return 0;
      return list.reduce((s, p) => s + Math.min(1, Math.max(0, Math.abs(p.high) - TOL) / 60), 0) / list.length;
    },
  };
  return L;
}
