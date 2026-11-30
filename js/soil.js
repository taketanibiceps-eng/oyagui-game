// 杭まわりの土。H鋼に張り付いた土（どべらで落とす）、杭ぎわの土（スコップで掘る）、
// 掘削面の出っ張り（スコップで削る）。画面は持たない。
// 場所は土留め壁を正面から見た (x, y) で表す。段は上が0。

export const BAY = {
  pileA: 9.0, pileB: 10.5,       // 杭の中心（x）
  flange: 0.3,                   // フランジの幅
  top: -1.65, bottom: -2.4,      // 掘った分の上端と下端（y）
  rows: 6, cols: 6,              // 段の数、掘削面の列の数
  baseWidth: 0.3,                // 杭ぎわの手掘りの幅
  grooveWidth: 0.12,
  wallZ: -6.85,                  // フランジの表面の位置（z）
  boardRows: 3,                  // 入れる矢板の枚数（1枚＝2段）
};

const ROW_H = (BAY.top - BAY.bottom) / BAY.rows;
const SPAN_X0 = BAY.pileA + BAY.flange / 2 + BAY.baseWidth;
const SPAN_X1 = BAY.pileB - BAY.flange / 2 - BAY.baseWidth;
const COL_W = (SPAN_X1 - SPAN_X0) / BAY.cols;

export const pileId = (pile, kind, row) => 'p:' + pile + ':' + kind + ':' + row;
export const baseId = (pile, row) => 'b:' + pile + ':' + row;
export const faceId = (col, row) => 'f:' + col + ':' + row;

export function rectOf(id) {
  const [type, a, b, c] = id.split(':');
  const row = Number(type === 'p' ? c : b);
  const y1 = BAY.top - row * ROW_H; const y0 = y1 - ROW_H;
  if (type === 'f') { const x0 = SPAN_X0 + Number(a) * COL_W; return { x0, x1: x0 + COL_W, y0, y1 }; }
  const cx = a === 'A' ? BAY.pileA : BAY.pileB;
  const dir = a === 'A' ? 1 : -1;              // 杭の間（スパン）の側
  const tip = cx + dir * BAY.flange / 2;       // フランジの端
  const span = (w) => (dir > 0 ? { x0: tip, x1: tip + w, y0, y1 } : { x0: tip - w, x1: tip, y0, y1 });
  if (type === 'b') return span(BAY.baseWidth);
  if (b === 'face') return { x0: cx - BAY.flange / 2, x1: cx + BAY.flange / 2, y0, y1 };
  return span(BAY.grooveWidth);
}

const RATE = { pile: 2.0, base: 1.2, face: 1.6 };       // 1秒に落とせる量
const POWER = {                                         // 道具ごとの効き目
  dobera: { pile: 1, base: 0.1, face: 0.3 },
  kensaki: { pile: 0.25, base: 1, face: 1 },
  kaku: { pile: 0.25, base: 0.6, face: 0.8 },
  tsuruhashi: { pile: 0.1, base: 0.9, face: 0.9 },
};
const BRUSH = { dobera: 0.05, kensaki: 0.07, kaku: 0.08, tsuruhashi: 0.06 };  // 道具の当たる広さ（半径）
const PILE_FALL = 0.35;     // そぎ落とした土のうち、真下の段に付く割合
const BASE_FALL = 0.2;
const COVERED = 0.15;       // 杭ぎわの土に隠れた溝は、この割合しか落とせない
const COVER_LIMIT = 0.3;
const MAX_AMOUNT = 1.6;
export const GROOVE_LIMIT = 0.3;   // 溝の土がこれより多い段には、矢板が入らない
export const STROKE = 0.3;         // スコップ・つるはしの1回ぶん（当て続けた何秒ぶんに当たるか）

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

export function createSoil(seed = 1) {
  const rand = rng(seed);
  const amounts = new Map();
  const changed = new Set();
  let limited = false;       // setLimit を一度でも呼んだか
  let locked = 0;            // 上からこの段数までは、矢板を入れ終わっていて、もう削れない
  let limit = BAY.rows;      // 上からこの段数までは掘ってよい（一気に深く掘らない）
  for (const p of ['A', 'B']) for (const k of ['face', 'groove']) for (let r = 0; r < BAY.rows; r++) amounts.set(pileId(p, k, r), 0.8 + 0.2 * rand());
  for (const p of ['A', 'B']) for (let r = 0; r < BAY.rows; r++) amounts.set(baseId(p, r), 1);
  // 掘削面は、まだ掘っていない地山（どのマスにも土がある）
  for (let c = 0; c < BAY.cols; c++) for (let r = 0; r < BAY.rows; r++) amounts.set(faceId(c, r), 0.75 + 0.25 * rand());
  const ids = [...amounts.keys()];
  const rects = new Map(ids.map((id) => [id, rectOf(id)]));
  const faceIds = ids.filter((id) => id[0] === 'f');
  const faceStart = faceIds.reduce((s, id) => s + amounts.get(id), 0);
  const set = (id, v) => { amounts.set(id, Math.min(MAX_AMOUNT, Math.max(0, v))); changed.add(id); };
  const kindOf = (id) => (id[0] === 'p' ? 'pile' : id[0] === 'b' ? 'base' : 'face');
  const below = (id) => {
    const parts = id.split(':'); const i = parts.length - 1;
    const row = Number(parts[i]) + 1;
    if (row >= BAY.rows) return null;
    parts[i] = String(row); return parts.join(':');
  };

  return {
    ids: () => ids,
    amount: (id) => amounts.get(id),
    // 壁の (x, y) に道具を dt 秒当てる
    use(tool, x, y, dt) {
      const power = POWER[tool];
      if (!power) return { moved: 0 };
      const radius = BRUSH[tool];
      let moved = 0; let deep = false;
      for (const id of ids) {
        const r = rects.get(id);
        const dx = Math.max(r.x0 - x, 0, x - r.x1); const dy = Math.max(r.y0 - y, 0, y - r.y1);
        if (Math.hypot(dx, dy) > radius) continue;
        const kind = kindOf(id);
        const zoneRow = Number(id.slice(id.lastIndexOf(':') + 1));
        if (zoneRow < locked) continue;
        if (zoneRow >= limit) { deep = true; continue; }       // まだ掘ってはいけない段
        if (kind === 'pile' && tool !== 'dobera' && id.includes(':groove:')) continue;   // 溝の土は、どべらでないと落ちない
        let rate = RATE[kind] * power[kind];
        if (kind === 'pile' && id.includes(':groove:')) {
          const [, pile, , row] = id.split(':');
          if (amounts.get(baseId(pile, row)) > COVER_LIMIT) rate *= COVERED;
        }
        const have = amounts.get(id);
        const take = Math.min(have, rate * dt);
        if (take <= 0) continue;
        set(id, have - take);
        moved += take;
        const fall = kind === 'pile' ? PILE_FALL : kind === 'base' ? BASE_FALL : 0;
        const next = fall ? below(id) : null;
        if (next) set(next, amounts.get(next) + take * fall);
      }
      const pointRow = Math.floor((BAY.top - y) / ROW_H);
      return { moved, over: moved === 0 && deep && pointRow >= limit && pointRow < BAY.rows };
    },
    // スコップやつるはしを1回入れる（画面を1回押すごとに1回）
    stroke(tool, x, y) { return this.use(tool, x, y, STROKE); },
    // 矢板の段（0〜2）の溝に土が残っていて、矢板が入らないか
    grooveBlocked(boardRow) {
      for (const p of ['A', 'B']) for (const r of [boardRow * 2, boardRow * 2 + 1]) if (amounts.get(pileId(p, 'groove', r)) > GROOVE_LIMIT) return true;
      return false;
    },
    // 矢板の段の、掘削面の出っ張りの平均（0〜1）
    rowBump(boardRow) {
      let sum = 0; let n = 0;
      for (let c = 0; c < BAY.cols; c++) for (const r of [boardRow * 2, boardRow * 2 + 1]) { sum += Math.min(1, amounts.get(faceId(c, r))); n++; }
      return sum / n;
    },
    leftover() {
      const mean = (prefix) => { const list = ids.filter((id) => id.startsWith(prefix)); return list.reduce((s, id) => s + Math.min(1, amounts.get(id)), 0) / list.length; };
      const faceNow = faceIds.reduce((s, id) => s + amounts.get(id), 0);
      return { pile: mean('p:'), base: mean('b:'), face: faceStart > 0 ? Math.min(1, faceNow / faceStart) : 0 };
    },
    get locked() { return locked; },
    get limit() { return limit; },
    // 掘ってよい段を広げる（狭めることはできない）
    setLimit(n) { limit = Math.max(limit === BAY.rows && n < BAY.rows && !limited ? 0 : limit, n); limited = true; },
    // その矢板の段（0〜2）に、掘っていない土が残っていて矢板が入らないか
    faceBlocked(boardRow) {
      let sum = 0; let n = 0;
      for (const r of [boardRow * 2, boardRow * 2 + 1]) {
        for (let c = 0; c < BAY.cols; c++) { sum += Math.min(1, amounts.get(faceId(c, r))); n++; }
        for (const p of ['A', 'B']) { sum += Math.min(1, amounts.get(baseId(p, r))); n++; }
      }
      return sum / n > 0.25;
    },
    lockRows(n) { locked = Math.max(locked, n); },
    consumeChanged() { const list = [...changed]; changed.clear(); return list; },
  };
}
