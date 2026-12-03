// 歩いている画面で、車・倉庫そのものをタッチ（クリック）したときの決まり。画面は持たない。
// 押した所から奥へ伸ばした線が、車・倉庫の箱に当たるかで決める。

import { BLOCKS, nearest } from './world.js';

export const TAP_FAR = 12;                         // これより遠くに見えている物は、押しても選ばない（m）
const HEIGHT = { car: 2.0, store: 2.95 };          // 箱の高さ（m）。倉庫は、屋根の上の看板まで

export function tapBoxes() {
  return Object.keys(HEIGHT).map((id) => {
    const b = BLOCKS.find((k) => k.id === id);
    return { id, x0: b.x0, x1: b.x1, y0: 0, y1: HEIGHT[id], z0: b.z0, z1: b.z1 };
  });
}

// 線（o から d の向き）が箱に当たるまでの距離。当たらなければ null
export function rayBox(o, d, b) {
  let t0 = 0; let t1 = Infinity;
  for (const k of ['x', 'y', 'z']) {
    const lo = b[k + '0']; const hi = b[k + '1'];
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo || o[k] > hi) return null; continue; }
    let a = (lo - o[k]) / d[k]; let c = (hi - o[k]) / d[k];
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    if (t0 > t1) return null;
  }
  return t0;
}

// 押した線の先にある物（'car'｜'store'）。無ければ null。両方に当たるときは、手前のほう
export function tapTarget(o, d) {
  let best = null;
  for (const b of tapBoxes()) {
    const t = rayBox(o, d, b);
    if (t !== null && t <= TAP_FAR && (!best || t < best.t)) best = { id: b.id, t };
  }
  return best ? best.id : null;
}

// 押した物と、自分の立っている所から、起こすこと。そば（ボタンが出るのと同じ距離）なら、選ぶ画面を開く
export function tapEvent(id, pos) {
  if (!id) return null;
  const near = nearest(pos);
  return near && near.id === id ? { event: 'near:' + id } : { note: 'tapFar' };
}
