// 車両通路（ダンプの通り道）を渡るときの決まり。画面は持たない。
// 渡る手前で一旦停止し、右と左を確かめてから渡る。確かめずに入ると、走ってきたダンプと接触する。

import { CAR_ROUTE, SITE } from './world.js';

export const KERB = 1.6;            // 渡る手前とみなす幅（車両通路のふちから）
export const STOP_SECONDS = 0.4;    // 「止まった」とみなすまでの時間
export const LOOK_VALID = 10;       // 確かめてから、渡り始めるまでに待てる時間。これを過ぎたら、もう一度確かめる
const SIDES = ['right', 'left'];

export function createCrossing(route = CAR_ROUTE) {
  const C = {
    zone: 'away',                    // 'road'（車両通路の中）｜'kerb'（渡る手前）｜'away'
    right: false, left: false,       // 確かめた向き
    still: 0,                        // 止まっている時間
    age: 0,                          // はじめに確かめてからの時間
    get clear() { return C.right && C.left; },
    // 「右よし」「左よし」を出す場面か（渡る手前で、止まっている）
    get canCheck() { return C.zone === 'kerb' && C.still >= STOP_SECONDS && !C.clear; },
    zoneOf(pos) {
      if (pos.x < route.x0 || pos.x > route.x1) return 'away';
      if (pos.z > route.z0 && pos.z < route.z1) return 'road';
      if ((pos.z <= route.z0 && pos.z >= route.z0 - KERB) || (pos.z >= route.z1 && pos.z <= route.z1 + KERB)) return 'kerb';
      return 'away';
    },
    forget() { C.right = false; C.left = false; C.age = 0; },
    // 歩いている間、毎回呼ぶ。hit：確かめずに車両通路へ入った、safe：止まって左右を確かめてから、渡り始めた
    update(pos, moving, dt) {
      const zone = C.zoneOf(pos); const prev = C.zone;
      let hit = false; let safe = false;
      if (zone === 'kerb') {
        if (prev === 'road') C.forget();                       // 渡り終わった
        C.still = moving ? 0 : C.still + dt;
        if (C.right || C.left) { C.age += dt; if (C.age > LOOK_VALID) C.forget(); }
      } else if (zone === 'away') {
        C.forget(); C.still = 0;
      } else {
        C.still = 0;
        if (prev !== 'road') { hit = !C.clear; safe = C.clear; }
      }
      C.zone = zone;
      return { hit, safe };
    },
    // 止まって、その向きを確かめる
    check(side) {
      if (!SIDES.includes(side)) return { ok: false };
      if (C.zone !== 'kerb') return { ok: false };
      if (C.still < STOP_SECONDS) return { ok: false, note: 'stopFirst' };
      C[side] = true;
      return { ok: true, clear: C.clear };
    },
    // 場所を飛んだ（やり直し・確認用）：そこから数え直す
    sync(pos) { C.forget(); C.still = 0; C.zone = C.zoneOf(pos); },
    // 接触するダンプの走り方。parked：止まっているダンプの x の範囲、half：車の長さの半分。
    // 返す x は車の中心。from：来る向き（'east'＝のり面の側から西へ走る、'west'＝ゲートから東へ走る）
    dumpRun(pos, parked, half) {
      const z = Math.max(route.z0 + 1.05, Math.min(route.z1 - 1.05, pos.z));
      if (pos.x < parked.x0) return { from: 'west', z, startX: SITE.x0 - half - 1, endX: pos.x - 0.45 - half };
      return { from: 'east', z, startX: route.x1 + half + 1.5, endX: pos.x + 0.45 + half };
    },
  };
  return C;
}
