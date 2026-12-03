// ガイドの道順。今いる所から行き先まで、決まりを守って歩ける道を出す。画面は持たない。
// 決まり：安全通路のバーをまたがない／車両通路は、安全通路の所で渡る／のり面は歩かない／掘削へは昇降階段で下りる／
//         動いている重機の旋回範囲に入らない。
// 作り：曲がり角になる点（NODES）を決めておき、「まっすぐ歩いてよい」点どうしをつないで、いちばん短い道を選ぶ。

import { PLACES, BLOCKS, SAFE_PATH, CAR_ROUTE, STOP_MARKS, NOTCH_GATE, PIT, RAMP, STAIR, LANDING, BODY, crossesBar, zoneOf } from './world.js';

const LANE = { x0: SAFE_PATH[0][0], x1: SAFE_PATH[0][1] };                 // 南北の安全通路（車両通路を渡る所）
const MID_X = (LANE.x0 + LANE.x1) / 2;
const MID_Z = (SAFE_PATH[2][2] + SAFE_PATH[2][3]) / 2;                      // 東西の安全通路の真ん中
const STAIR_Z = (STAIR.z0 + STAIR.z1) / 2;
const g = (x, z) => ({ x, z, level: 'ground' });

// 曲がり角になる点。level：'ground'（地上）｜'pit'（掘削底）｜'stair'（階段の上の端）
export const NODES = {
  office: { ...PLACES.office }, car: { ...PLACES.car }, store: { ...PLACES.store },
  north: g(MID_X, SAFE_PATH[0][2] - 0.2),                                  // 安全通路の北の口
  stopN: g(STOP_MARKS[0].x, STOP_MARKS[0].z), stopS: g(STOP_MARKS[1].x, STOP_MARKS[1].z),     // 一旦停止の足のマーク
  corner: g(MID_X, MID_Z),
  gateNotch: g((NOTCH_GATE[0] + NOTCH_GATE[1]) / 2, MID_Z), notchOut: g((NOTCH_GATE[0] + NOTCH_GATE[1]) / 2, 5.0),
  notch: { ...PLACES.notch }, edge: { ...PLACES.edge },
  gatePanel: g(6.5, MID_Z), panelOut: g(6.5, 8.6), panel: { ...PLACES.panel },
  gateBench: g(9.8, MID_Z), benchSide: g(10.2, 9.8), bench: { ...PLACES.bench },
  gateStair: g(16.5, MID_Z), landing: g(16.5, 5.2),
  stairTop: { x: STAIR.x1 - 0.2, z: STAIR_Z, level: 'stair' },
  stairFoot: { x: STAIR.x0 - 0.4, z: STAIR_Z, level: 'pit' },
  bay: { ...PLACES.bay }, sump: { ...PLACES.sump }, bm: { ...PLACES.bm },
};
// 決まった所でしかつながらない区間（階段）
const FIXED = [['landing', 'stairTop'], ['stairTop', 'stairFoot']];
// 階段と踊り場の下・わき（掘削底からは入れない）
const STAIR_VOID = { x0: STAIR.x0, x1: PIT.x1, z0: STAIR.z0 - BODY, z1: PIT.z1 };
const RAMP_BOX = { x0: RAMP.x0, x1: RAMP.x1, z0: RAMP.z0 - BODY, z1: RAMP.z1 + BODY };

// 線 a→b が、四角 r（x0, x1, z0, z1）にかかるか
export function segRect(a, b, r) {
  let t0 = 0; let t1 = 1;
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, r.x0, r.x1], [a.z, b.z - a.z, r.z0, r.z1]]) {
    if (Math.abs(d) < 1e-12) { if (p <= lo || p >= hi) return false; continue; }
    let u = (lo - p) / d; let v = (hi - p) / d;
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 >= t1) return false;
  }
  return true;
}
// 線 a→b が、円 c（x, z, r）にかかるか
function segCircle(a, b, c) {
  const dx = b.x - a.x; const dz = b.z - a.z; const len = dx * dx + dz * dz;
  const t = len < 1e-12 ? 0 : Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / len));
  return Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z) < c.r;
}
const inLane = (p) => p.x >= LANE.x0 - 1e-6 && p.x <= LANE.x1 + 1e-6;

// a から b へ、まっすぐ歩いてよいか（同じ高さどうし）
function clear(a, b, level, avoid) {
  if (BLOCKS.some((k) => k.level === level && segRect(a, b, k))) return false;
  if (avoid.some((c) => segCircle(a, b, c))) return false;
  if (level === 'pit') return !segRect(a, b, STAIR_VOID);
  if (crossesBar(a, b)) return false;
  if (segRect(a, b, PIT) || segRect(a, b, RAMP_BOX)) return false;
  if (segRect(a, b, CAR_ROUTE) && !(inLane(a) && inLane(b))) return false;      // 車両通路は、安全通路の所で渡る
  return true;
}

// 今いる所の高さ。階段・踊り場の上は、決まった点へしか行けない
function startLinks(pos) {
  const zone = zoneOf(pos.x, pos.z);
  if (zone === 'stair') return { only: ['stairTop', 'stairFoot'] };
  if (zone === 'landing') return { only: ['landing', 'stairTop'] };
  return { level: zone === 'pit' ? 'pit' : 'ground' };
}

// pos から goal（{ x, z, level }）までの道順。戻り：[{x, z}, …]（はじめが今いる所、終わりが行き先）。道が無ければ null
// opts.avoid：入ってはいけない円（動いている重機の旋回範囲）[{ x, z, r }]
export function routeTo(pos, goal, { avoid = [] } = {}) {
  const ids = Object.keys(NODES);
  const pts = [{ x: pos.x, z: pos.z }, ...ids.map((id) => NODES[id]), { x: goal.x, z: goal.z, level: goal.level || 'ground' }];
  const n = pts.length; const END = n - 1;
  const from = startLinks(pos);
  const link = (i, j) => {
    if (i === j) return false;
    const a = pts[i]; const b = pts[j];
    if (i === 0 || j === 0) {
      const k = i === 0 ? j : i; const q = pts[k];
      if (from.only) return k !== END && from.only.includes(ids[k - 1]);
      return q.level === from.level && clear(pts[0], q, from.level, avoid);
    }
    const ia = ids[i - 1]; const ib = ids[j - 1];
    if (FIXED.some(([p, q]) => (p === ia && q === ib) || (p === ib && q === ia))) return true;
    if (a.level !== b.level || a.level === 'stair') return false;
    return clear(a, b, a.level, avoid);
  };
  // いちばん短い道（点の数が少ないので、総当たりで足りる）
  const dist = new Array(n).fill(Infinity); const prev = new Array(n).fill(-1); const done = new Array(n).fill(false);
  dist[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || dist[u] === Infinity) break;
    if (u === END) break;
    done[u] = true;
    for (let v = 0; v < n; v++) {
      if (done[v] || !link(u, v)) continue;
      const d = dist[u] + Math.hypot(pts[u].x - pts[v].x, pts[u].z - pts[v].z);
      if (d < dist[v]) { dist[v] = d; prev[v] = u; }
    }
  }
  if (dist[END] === Infinity) return null;
  const path = [];
  for (let i = END; i >= 0; i = prev[i]) { path.unshift({ x: pts[i].x, z: pts[i].z, level: pts[i].level }); if (i === 0) break; }
  path[0] = { x: pos.x, z: pos.z };
  return path;
}

// 道順の長さ（m）
export function pathLength(path) {
  let sum = 0;
  for (let i = 1; i < path.length; i++) sum += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return sum;
}
