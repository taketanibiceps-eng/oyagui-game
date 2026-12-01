// 現場のつくりと、歩けるかどうかの判定。画面は持たない。
// 座標：x＝東、z＝南、地上の高さは0。向き0は北（-z）。

export const SITE = { x0: -20, x1: 20, z0: -15, z1: 15 };
export const PIT = { x0: 4, x1: 18, z0: -7, z1: 5, depth: 2.4 };      // 掘削
export const RAMP = { x0: -4, x1: 4, z0: -2.5, z1: 0.5 };             // のり面（重機のスロープ）。人は歩かない
// 昇降階段：掘削の南の壁ぞい。東の端（x1）が上で、踊り場から地上へつながる
// 腹起し（南の壁ぞい）に重ならないよう、壁から離してある
export const STAIR = { x0: 11.0, x1: 15.8, z0: 3.55, z1: 4.55 };
export const LANDING = { x0: 15.8, x1: 17.2, z0: 3.55, z1: 5.6 };
// 腹起し（壁ぞいに回したH形鋼）。y：高さの中心、size：Hの大きさ、face：杭の中心からフランジの面まで。下を人が歩ける高さにしてある
export const WALE = { y: -0.46, size: 0.3, face: 0.15 };
export const BODY = 0.35;                                             // 人の体の半径
export const REACH = 1.8;                                             // 相手に届く距離
export const HOE = { x: 15.0, z: -1.5, radius: 3.5 };                 // バックホウと旋回範囲

// 近づいて用を足す相手（立つ場所）
export const PLACES = {
  office: { x: -10.5, z: -6.6, level: 'ground' }, // 作業主任者（現場指示者）。朝の円陣もここ
  car: { x: -5.5, z: -8.7, level: 'ground' },     // 車（装備と腰道具を積んである）
  store: { x: -15, z: 6.4, level: 'ground' },     // 倉庫の棚
  bench: { x: 11.5, z: 9.7, level: 'ground' },    // 矢板を切る作業台（矢板置き場のとなり）
  panel: { x: 6.5, z: 10.4, level: 'ground' },    // 分電盤
  bay: { x: 9.75, z: -5.7, level: 'pit' },        // 3番と4番の杭の間
  tank: { x: 1.2, z: 7.4, level: 'ground' },      // 水のタンク
  edge: { x: 3.2, z: 3.85, level: 'ground' },     // 掘削の西の縁（釜場の真上）。ここからサニーホースを下ろし、電工ドラムを置く
  notch: { x: -2.0, z: 4.45, level: 'ground' },   // ノッチタンク（排水先）の前
  sump: { x: 5.95, z: 3.85, level: 'pit' },       // 釜場の前
  bm: { x: 7.0, z: 0.6, level: 'pit' },           // 基準の杭（床付けの高さに合わせてある）の前
};
// 基準の杭そのものの位置
export const BM_STAKE = { x: 7.0, z: 0.0 };
// ノッチタンクへ出る口（安全通路の北のバーを、この x の間だけ開けてある）
export const NOTCH_GATE = [-2.8, -1.2];

// 車両通路：重機やダンプが、のり面の正面から場外（西）へ行き来する道。安全通路は、ここにはかけない
export const CAR_ROUTE = { x0: SITE.x0, x1: RAMP.x0, z0: RAMP.z0 - 0.8, z1: RAMP.z1 + 0.8 };
// 安全通路（緑のカラーコーンと、緑と白のバーで作る）：詰所・車の前 → 南へ → 掘削の南を東へ → 昇降階段の踊り場。[x0, x1, z0, z1]
// 車両通路を渡る所は、通路を切ってある
// 幅は2m（コーンの中心から中心まで）。人が2人並んで通れる
export const SAFE_WIDTH = 2.0;
const PATH_X = -8.0;         // 南北の通路の中心
const PATH_Z = 6.7;          // 東西の通路の中心
export const SAFE_PATH = [
  [PATH_X - SAFE_WIDTH / 2, PATH_X + SAFE_WIDTH / 2, -5.0, CAR_ROUTE.z0],
  [PATH_X - SAFE_WIDTH / 2, PATH_X + SAFE_WIDTH / 2, CAR_ROUTE.z1, PATH_Z + SAFE_WIDTH / 2],
  [PATH_X + SAFE_WIDTH / 2, 17.2, PATH_Z - SAFE_WIDTH / 2, PATH_Z + SAFE_WIDTH / 2],
  [15.9, 17.1, 5.6, PATH_Z - SAFE_WIDTH / 2],          // 昇降階段の踊り場へのつなぎ
];
// 腹起し・火打ちの近くか（掘削の中の、壁ぎわと四隅）。視点がその中に入らないように使う
export function nearWale(x, z) {
  if (x <= PIT.x0 || x >= PIT.x1 || z <= PIT.z0 || z >= PIT.z1) return false;
  const edge = WALE.face + WALE.size + 0.3;            // 壁から、腹起しの内側の面の少し先まで
  const dw = x - PIT.x0; const de = PIT.x1 - x; const dn = z - PIT.z0; const ds = PIT.z1 - z;
  const mouth = z > RAMP.z0 - 0.5 && z < RAMP.z1 + 0.5;      // のり面の口（西の壁の、腹起しが無い所）
  if (de < edge || dn < edge || ds < edge || (dw < edge && !mouth)) return true;
  const corner = 2.0 + WALE.face + 0.5;                // 火打ちの足の長さ＋余裕
  return Math.min(dw, de) + Math.min(dn, ds) < corner;
}
// 安全通路のバー（緑のコーンどうしをつなぐ、緑と白のバー）。[x0, z0, x1, z1]。出入りする所は、開けてある
export const BARRIERS = (() => {
  const [north, south, east] = SAFE_PATH;
  const W = north[0]; const E = north[1]; const N = east[2]; const S = east[3]; const END = east[1];
  return [
    [W, north[2], W, north[3]], [E, north[2], E, north[3]],     // 詰所・車の前 → 車両通路の手前（北の端は開けてある）
    [W, south[2], W, N - 0.3],                                  // 車両通路を渡った所 → 南（西側。倉庫へ出る所は開ける）
    [E, south[2], E, N],                                        // 同じく東側
    [E, N, NOTCH_GATE[0], N], [NOTCH_GATE[1], N, LANDING.x0 + 0.1, N],   // 掘削の南：北側（ノッチタンクへ出る口と、昇降階段の踊り場の口は開ける）
    [END, N, END, S],                                           // 東の端
    [W, S, 5.7, S], [7.3, S, 8.8, S], [12.5, S, END, S],        // 南側（分電盤・道具置き場と作業台へ出る所は開ける）
  ];
})();
// a から b へ動いたとき、安全通路のバーをまたいだか（開けてある所を通るのは、またいだことにならない）
export function crossesBar(a, b) {
  const side = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  return BARRIERS.some(([x0, z0, x1, z1]) => {
    const d1 = side(x0, z0, x1, z1, a.x, a.z); const d2 = side(x0, z0, x1, z1, b.x, b.z);
    const d3 = side(a.x, a.z, b.x, b.z, x0, z0); const d4 = side(a.x, a.z, b.x, b.z, x1, z1);
    return d1 * d2 < 0 && d3 * d4 < 0;
  });
}
// 車両通路を渡る手前の、一時停止の足のマーク。toward：渡るときに歩く向き
export const STOP_MARKS = [
  { x: -8.0, z: CAR_ROUTE.z0 - 0.6, toward: 'south' },
  { x: -8.0, z: CAR_ROUTE.z1 + 0.6, toward: 'north' },
];
// 道具置き場（青いシート）。ここに置いた道具は、その作業場所で使える
export const TOOL_SPOT = {
  bench: { x0: 9.0, x1: 10.6, z0: 8.3, z1: 9.4, y: 0 },
  bay: { x0: 7.3, x1: 8.9, z0: -6.5, z1: -5.4, y: -PIT.depth },
};

// 通れない物
export const BLOCKS = [
  { id: 'office', level: 'ground', x0: -18, x1: -13, z0: -13, z1: -10 },
  { id: 'foreman', level: 'ground', x0: -10.8, x1: -10.2, z0: -8.0, z1: -7.4 },
  { id: 'crew1', level: 'ground', x0: -12.3, x1: -11.7, z0: -6.5, z1: -5.9 },
  { id: 'crew2', level: 'ground', x0: -9.6, x1: -9.0, z0: -7.7, z1: -7.1 },
  { id: 'car', level: 'ground', x0: -6.4, x1: -4.6, z0: -14.3, z1: -9.6 },          // バン（後ろが南。バックドアを開けて装備を出す）
  { id: 'toilet', level: 'ground', x0: -12.65, x1: -11.75, z0: -13.0, z1: -12.1 },    // 仮設トイレ
  { id: 'board', level: 'ground', x0: -11.0, x1: -8.6, z0: -14.0, z1: -13.8 },        // 安全掲示板
  { id: 'dump', level: 'ground', x0: -18.3, x1: -12.9, z0: -2.05, z1: 0.05 },         // ダンプ（車両通路で待っている）
  { id: 'hbeams', level: 'ground', x0: -7.0, x1: -1.0, z0: 11.8, z1: 12.8 },          // H形鋼の置き場
  { id: 'store', level: 'ground', x0: -18, x1: -12, z0: 7, z1: 9.4 },
  { id: 'panel', level: 'ground', x0: 6.2, x1: 6.8, z0: 10.9, z1: 11.3 },
  { id: 'tank', level: 'ground', x0: 0, x1: 2.4, z0: 8, z1: 9.5 },
  { id: 'notch', level: 'ground', x0: -3.0, x1: -1.0, z0: 2.6, z1: 3.8 },             // ノッチタンク（ポンプの排水先。泥を沈めてから流す）
  { id: 'bench', level: 'ground', x0: 10.9, x1: 12.1, z0: 8.4, z1: 8.85 },
  { id: 'stock', level: 'ground', x0: 13.0, x1: 14.9, z0: 8.2, z1: 9.0 },
  { id: 'generator', level: 'ground', x0: 3.3, x1: 4.7, z0: 12.15, z1: 12.85 },      // 発電機
  { id: 'piperack', level: 'ground', x0: 10.0, x1: 14.0, z0: -11.45, z1: -10.55 },    // 単管パイプの置き場
  { id: 'sandbags', level: 'ground', x0: 6.95, x1: 8.05, z0: -12.05, z1: -10.95 },    // 土のうのパレット
  { id: 'flexbags', level: 'ground', x0: 15.1, x1: 17.3, z0: -13.2, z1: -11.1 },      // フレコンバッグ
  { id: 'drums', level: 'ground', x0: -18.95, x1: -17.65, z0: 10.7, z1: 11.9 },       // ドラム缶
  { id: 'barrow', level: 'ground', x0: -11.2, x1: -9.8, z0: 10.3, z1: 10.9 },         // 一輪車
  { id: 'conestack', level: 'ground', x0: -11.7, x1: -11.3, z0: 8.4, z1: 8.8 },       // 重ねたカラーコーン
  { id: 'keitruck', level: 'ground', x0: -0.74, x1: 0.74, z0: -13.4, z1: -10.0 },     // 軽トラック
  { id: 'light1', level: 'ground', x0: 2.9, x1: 3.5, z0: -8.5, z1: -7.9 },            // 投光器
  { id: 'light2', level: 'ground', x0: 18.7, x1: 19.3, z0: 7.6, z1: 8.2 },
  { id: 'light3', level: 'ground', x0: 7.9, x1: 8.5, z0: 12.3, z1: 12.9 },
  { id: 'sump', level: 'pit', x0: 4.5, x1: 5.4, z0: 3.4, z1: 4.3 },                  // 釜場（水を集める所）
  { id: 'heap', level: 'pit', x0: 16.3, x1: 17.6, z0: -6.4, z1: -5.1 },              // 残土の山
  { id: 'hoe', level: 'pit', x0: HOE.x - 1.2, x1: HOE.x + 1.2, z0: HOE.z - 1.2, z1: HOE.z + 1.2 },
];

const inRect = (x, z, r, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;
const STAIR_EDGE = 0.1;      // 階段と踊り場の、手すりぶんの幅

// その場所がどこに当たるか：
// ground（地上）／landing（階段の踊り場）／stair（昇降階段）／ramp（のり面）／pit（掘削底）／void（立てない所）
export function zoneOf(x, z) {
  if (x < SITE.x0 + BODY || x > SITE.x1 - BODY || z < SITE.z0 + BODY || z > SITE.z1 - BODY) return 'void';
  if (x >= LANDING.x0 && x <= LANDING.x1 - STAIR_EDGE && z >= LANDING.z0 + STAIR_EDGE && z <= LANDING.z1) return 'landing';
  if (x >= STAIR.x0 && x < STAIR.x1 && z >= STAIR.z0 + STAIR_EDGE && z <= STAIR.z1 - STAIR_EDGE) return 'stair';
  const mouth = z >= RAMP.z0 + BODY && z <= RAMP.z1 - BODY;
  if (mouth && x >= RAMP.x0 && x < RAMP.x1) return 'ramp';
  if (x >= (mouth ? PIT.x0 : PIT.x0 + BODY) && x <= PIT.x1 - BODY && z >= PIT.z0 + BODY && z <= PIT.z1 - BODY) {
    // 階段と踊り場の下・わきには立てない（階段の下の端からだけ出入りする）
    if (x >= STAIR.x0 && z >= STAIR.z0 - BODY) return 'void';
    return 'pit';
  }
  if (inRect(x, z, PIT, BODY)) return 'void';
  if (x >= RAMP.x0 && x <= RAMP.x1 && z >= RAMP.z0 - BODY && z <= RAMP.z1 + BODY) return 'void';
  return 'ground';
}

const stairY = (x) => -PIT.depth * (STAIR.x1 - x) / (STAIR.x1 - STAIR.x0);

export function groundY(x, z) {
  const zone = zoneOf(x, z);
  if (zone === 'pit') return -PIT.depth;
  if (zone === 'ramp') return -PIT.depth * (x - RAMP.x0) / (RAMP.x1 - RAMP.x0);
  if (zone === 'stair') return stairY(x);
  return 0;
}

const levelOf = (zone) => (zone === 'pit' ? 'pit' : 'ground');
const NEXT = {
  ground: ['ground', 'ramp', 'landing'],
  landing: ['landing', 'ground', 'stair'],
  stair: ['stair', 'landing', 'pit'],
  ramp: ['ground', 'ramp', 'pit'],
  pit: ['pit', 'ramp', 'stair'],
};

function canStand(x, z, from) {
  const zone = zoneOf(x, z);
  if (zone === 'void' || !NEXT[from].includes(zone)) return false;
  if (zone === 'ramp' || zone === 'stair' || zone === 'landing') return true;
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
  if (inRect(x, z, LANDING)) return 0;
  if (inRect(x, z, STAIR)) return stairY(x);
  if (inRect(x, z, PIT)) return -PIT.depth;
  if (inRect(x, z, RAMP)) return -PIT.depth * (x - RAMP.x0) / (RAMP.x1 - RAMP.x0);
  return 0;
}

// 歩きの視点（カメラ）の位置。ふだんは後ろ3.3m・足もとから2.05m上。土や壁、腹起し・火打ちの中に入らない所まで近づける。
// 壁ぎわを壁に沿って歩いていて、後ろがどこも腹起しの下のときは、腹起しより下へ下げる
export function cameraSpot(pos, yaw) {
  const fx = Math.sin(yaw); const fz = -Math.cos(yaw);
  const spot = (y, wale) => {
    let d = 3.3;
    for (; d > 0.7; d -= 0.3) {
      const x = pos.x - fx * d; const z = pos.z - fz * d;
      if (surfaceY(x, z) + 0.35 < y && !(wale && Math.abs(y - WALE.y) < 0.55 && nearWale(x, z))) return { x, y, z };
    }
    return null;
  };
  const high = pos.y + 2.05;
  const found = spot(high, true) || spot(Math.min(high, WALE.y - WALE.size / 2 - 0.45), false);
  if (found) return found;
  // どこにも置けない（壁を背にしている）：すぐ後ろに置く。掘削の中にいるときは、壁の中へ入れない
  const near = { x: pos.x - fx * 0.6, y: high, z: pos.z - fz * 0.6 };
  if (inRect(pos.x, pos.z, PIT) && pos.y < -0.5) {
    near.x = Math.max(PIT.x0 + 0.25, Math.min(PIT.x1 - 0.25, near.x));
    near.z = Math.max(PIT.z0 + 0.25, Math.min(PIT.z1 - 0.25, near.z));
    if (nearWale(near.x, near.z)) near.y = Math.max(near.y, WALE.y + WALE.size / 2 + 0.25);      // 腹起しの上から見下ろす
  }
  return near;
}
