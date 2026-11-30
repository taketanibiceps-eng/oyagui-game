// 現場のつくりと、歩けるかどうかの判定。画面は持たない。
// 座標：x＝東、z＝南、地上の高さは0。向き0は北（-z）。

export const SITE = { x0: -20, x1: 20, z0: -15, z1: 15 };
export const PIT = { x0: 4, x1: 18, z0: -7, z1: 5, depth: 2.4 };      // 掘削
export const RAMP = { x0: -4, x1: 4, z0: -2.5, z1: 0.5 };             // スロープ（西の端が地上、東の端が掘削底）
export const BODY = 0.35;                                             // 人の体の半径
export const REACH = 1.8;                                             // 相手に届く距離
export const HOE = { x: 14.5, z: 1.0, radius: 3.5 };                  // バックホウと旋回範囲

// 近づいて用を足す相手（立つ場所）
export const PLACES = {
  office: { x: -12, z: -9, level: 'ground' },     // 作業主任者
  store: { x: -15, z: 6.4, level: 'ground' },     // 倉庫の棚
  boards: { x: 6.4, z: 1.6, level: 'pit' },       // 矢板置き場
  bay: { x: 9.75, z: -5.7, level: 'pit' },        // 3番と4番の杭の間
  panel: { x: 1.5, z: -9.5, level: 'ground' },    // 分電盤
  tank: { x: 1.2, z: 7.4, level: 'ground' },      // 排水先のタンク
};

// 通れない物
export const BLOCKS = [
  { id: 'office', level: 'ground', x0: -18, x1: -13, z0: -13, z1: -10 },
  { id: 'foreman', level: 'ground', x0: -12.3, x1: -11.7, z0: -9.9, z1: -9.3 },
  { id: 'store', level: 'ground', x0: -18, x1: -12, z0: 7, z1: 9.4 },
  { id: 'panel', level: 'ground', x0: 1.2, x1: 1.8, z0: -10.5, z1: -10.1 },
  { id: 'tank', level: 'ground', x0: 0, x1: 2.4, z0: 8, z1: 9.5 },
  { id: 'boards', level: 'pit', x0: 5.6, x1: 7.2, z0: 2.2, z1: 3.4 },
  { id: 'hoe', level: 'pit', x0: HOE.x - 1.2, x1: HOE.x + 1.2, z0: HOE.z - 1.2, z1: HOE.z + 1.2 },
];

const inRect = (x, z, r, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;

// その場所がどこに当たるか：ground（地上）／ramp（スロープ）／pit（掘削底）／void（立てない所）
export function zoneOf(x, z) {
  if (x < SITE.x0 + BODY || x > SITE.x1 - BODY || z < SITE.z0 + BODY || z > SITE.z1 - BODY) return 'void';
  const mouth = z >= RAMP.z0 + BODY && z <= RAMP.z1 - BODY;
  if (mouth && x >= RAMP.x0 && x < RAMP.x1) return 'ramp';
  if (x >= (mouth ? PIT.x0 : PIT.x0 + BODY) && x <= PIT.x1 - BODY && z >= PIT.z0 + BODY && z <= PIT.z1 - BODY) return 'pit';
  if (inRect(x, z, PIT, BODY)) return 'void';
  if (x >= RAMP.x0 && x <= RAMP.x1 && z >= RAMP.z0 - BODY && z <= RAMP.z1 + BODY) return 'void';
  return 'ground';
}

export function groundY(x, z) {
  const zone = zoneOf(x, z);
  if (zone === 'pit') return -PIT.depth;
  if (zone === 'ramp') return -PIT.depth * (x - RAMP.x0) / (RAMP.x1 - RAMP.x0);
  return 0;
}

const levelOf = (zone) => (zone === 'pit' ? 'pit' : 'ground');
const NEXT = { ground: ['ground', 'ramp'], ramp: ['ground', 'ramp', 'pit'], pit: ['pit', 'ramp'] };

function canStand(x, z, from) {
  const zone = zoneOf(x, z);
  if (zone === 'void' || !NEXT[from].includes(zone)) return false;
  if (zone === 'ramp') return true;
  const level = levelOf(zone);
  return !BLOCKS.some((b) => b.level === level && inRect(x, z, b, BODY));
}

// pos から delta だけ動こうとした結果の場所。壁では止まり、壁に沿って滑る。
export function move(pos, delta) {
  let { x, z } = pos;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(delta.dx), Math.abs(delta.dz)) / 0.2));
  const sx = delta.dx / n; const sz = delta.dz / n;
  for (let i = 0; i < n; i++) {
    const zone = zoneOf(x, z);
    const from = zone === 'void' ? 'ground' : zone;
    if (sx && canStand(x + sx, z, from)) x += sx;
    const zone2 = zoneOf(x, z);
    if (sz && canStand(x, z + sz, zone2 === 'void' ? from : zone2)) z += sz;
  }
  return { x, z };
}

// 動いている重機の旋回範囲の中か
export function inSwing(pos, hoe) {
  return !!hoe.working && Math.hypot(pos.x - hoe.x, pos.z - hoe.z) < hoe.radius;
}

// 届く範囲で一番近い相手。同じ高さ（地上／掘削底）の相手だけ
export function nearest(pos) {
  const level = levelOf(zoneOf(pos.x, pos.z));
  let best = null;
  for (const [id, p] of Object.entries(PLACES)) {
    if (p.level !== level) continue;
    const distance = Math.hypot(pos.x - p.x, pos.z - p.z);
    if (distance <= REACH && (!best || distance < best.distance)) best = { id, distance };
  }
  return best;
}

// 地面そのものの高さ（体の幅を考えない）。カメラが土の中に入らないようにするのに使う
export function surfaceY(x, z) {
  if (inRect(x, z, PIT)) return -PIT.depth;
  if (inRect(x, z, RAMP)) return -PIT.depth * (x - RAMP.x0) / (RAMP.x1 - RAMP.x0);
  return 0;
}
