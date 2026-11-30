// 歩き。スティックの向きは、視点の向き（yaw）を基準にする。
import { move } from './world.js';

export const WALK_SPEED = 2.6;    // m/秒
export const CARRY_SPEED = 1.3;   // 矢板を運ぶとき
export const HEAVY_FACTOR = 0.5;  // 道具を持ちすぎているとき（速さに掛ける）
export const MAX_DT = 0.1;        // 1コマの時間の頭打ち（画面を離れて戻ったとき用）

export function createWalker({ x, z, yaw = 0 }) {
  const w = {
    pos: { x, z },
    yaw,            // 視点の向き（0＝北、右回りに増える）
    facing: yaw,    // 体の向き
    moving: false,
    walked: 0,      // 歩いた距離の合計（足の振りと足音に使う）
    step(input, dt, opts = {}) {
      const d = Math.min(Math.max(dt, 0), MAX_DT);
      w.yaw += input.look || 0;
      let mx = input.mx || 0; let mz = input.mz || 0;
      const len = Math.hypot(mx, mz);
      if (len < 0.08) { w.moving = false; return w; }
      if (len > 1) { mx /= len; mz /= len; }
      const sp = (opts.carrying ? CARRY_SPEED : WALK_SPEED) * (opts.heavy ? HEAVY_FACTOR : 1) * d;
      const dx = (Math.sin(w.yaw) * mz + Math.cos(w.yaw) * mx) * sp;
      const dz = (-Math.cos(w.yaw) * mz + Math.sin(w.yaw) * mx) * sp;
      const before = w.pos;
      w.pos = move(before, { dx, dz });
      const gone = Math.hypot(w.pos.x - before.x, w.pos.z - before.z);
      w.walked += gone;
      w.moving = gone > 1e-6;
      w.facing = Math.atan2(dx, -dz);
      return w;
    },
    set(nx, nz, nyaw = w.yaw) { w.pos = { x: nx, z: nz }; w.yaw = nyaw; w.facing = nyaw; w.moving = false; },
  };
  return w;
}
