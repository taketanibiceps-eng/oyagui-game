// 作業場所（3番と4番の杭の間）の、動く物の見た目。土、矢板、くさび、手に持つ道具、落ちる土くれ。
// 判断は soil.js / board.js がする。ここは形と位置だけ。

import * as THREE from '../vendor/three.module.min.js';
import { BAY, rectOf, pileId, baseId, faceId } from './soil.js';
import { BOARD_H, WEDGE_LENGTH, wedgeOut } from './board.js';
import { plankTexture } from './site.js';
import { dugSoilTextures, mudSmearTexture, dustTexture } from './textures.js';

const WALL = BAY.wallZ;                       // フランジの表面（z）
const TIP_A = BAY.pileA + BAY.flange / 2;     // 左の杭のフランジの端
const TIP_B = BAY.pileB - BAY.flange / 2;
const MID = (TIP_A + TIP_B) / 2;
const BOARD_Z = WALL - 0.045;                 // 矢板の入る位置（フランジの裏）
const HOLD_Z = WALL + 0.3;                    // 矢板を手前で持っている位置
const SWING_Z = WALL + 0.5;                   // 片側だけ入れたとき、もう片方の端が出ている位置
// 杭のわきから、溝をのぞく視点。pile：'A'（左の杭）｜'B'（右の杭）
export function sideCam(pile) {
  const tip = pile === 'A' ? TIP_A : TIP_B; const dir = pile === 'A' ? 1 : -1;
  const mid = (BAY.top + BAY.bottom) / 2;
  return { pos: [tip + dir * 1.1, mid + 0.22, WALL + 0.78], look: [tip - dir * 0.03, mid, WALL - 0.13], tip, x: tip + dir * 0.06 };
}
export const VIEW = { cx: (BAY.pileA + BAY.pileB) / 2, cy: -1.76, z: WALL, w: 2.15, h: 1.46 };   // 上は1次分の最下段の矢板まで、下は掘削底まで。上のボタンの列には重ねない

const rowTop = (row) => BAY.top - row * BOARD_H;
export const boardY = (row, gapAbove = 0) => rowTop(row) - BOARD_H / 2 - gapAbove;

// 確認で見る4か所（壁の上の位置）
export const CHECK_POINTS = {
  gap: { x: MID - 0.34, y: BAY.top - BOARD_H },
  kakari: { x: TIP_A + 0.16, y: BAY.top - BOARD_H * 2.2 },
  uki: { x: MID + 0.08, y: BAY.top - BOARD_H * 2.5 },
  harami: { x: TIP_B - 0.24, y: BAY.top - BOARD_H * 0.5 },
};

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

// ---- 土の形を決める、小さな道具 ----
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// 位置から決まる乱れ（いつも同じ形になる）。0〜1
const hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
function vnoise(x, y, s) {
  const xi = Math.floor(x); const yi = Math.floor(y); const fx = x - xi; const fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx); const uy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s); const b = hash(xi + 1, yi, s); const c = hash(xi, yi + 1, s); const d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
const fbm = (x, y, s) => vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.15;

const BACK = WALL - 0.1;                      // 素掘りの面（これより奥に土は見せない）
const X0 = TIP_A; const X1 = TIP_B; const Y0 = BAY.bottom; const Y1 = BAY.top;
const ROWS = BAY.rows; const ROW_H = (Y1 - Y0) / ROWS;
const TILE = 0.62;                            // 土の絵の1枚ぶんの大きさ（m）
const G = 9.2;                                // 落ちる土の、下向きの加速
const FLAT = false;                           // 土の面を、面ごとの陰（角ばった見た目）にするか

// 量 → 奥行き。量が 0.03 より少ない土は見せない（0.02〜0.06 で、なめらかに消える）
function depthOf(kind, amount) {
  const a = Math.min(1.3, amount);
  const g = clamp((a - 0.02) / 0.04, 0, 1);
  if (kind === 'pf') return g * (0.008 + 0.042 * a);     // フランジの表面に、薄くこびり付いた泥
  if (kind === 'pg') return g * (0.04 + 0.085 * a);      // 溝に詰まった土
  if (kind === 'b') return g * (0.05 + 0.3 * a);         // 杭ぎわに残った土
  return g * (0.015 + 0.34 * a);                         // まだ掘っていない地山
}
// となりの区画との境目の奥行き。どちらも土があれば平均（なだらかにつながる）、
// 片方が掘ってあれば低いほう（掘った区画には、となりの土がはみ出さない）
const mix2 = (a, b, lim) => { const m = a < b ? a : b; const k = 1 - sstep(0, lim, m); return (a + b) * 0.5 * (1 - k) + m * k; };
const mix4 = (a, b, c, d, lim) => { const m = Math.min(a, b, c, d); const k = 1 - sstep(0, lim, m); return (a + b + c + d) * 0.25 * (1 - k) + m * k; };
// 段（上が0）と、境目へのつながり具合
function rowOf(y) {
  const t = clamp((Y1 - y) / ROW_H, 0, ROWS - 1e-4); const r = Math.floor(t); const f = t - r;
  let n = r + (f < 0.5 ? -1 : 1); if (n < 0 || n >= ROWS) n = r;
  return { r, n, w: sstep(0.2, 1, Math.abs(f - 0.5) * 2) };
}

function toolModel(id) {
  const g = new THREE.Group();          // 先（当てる所）が原点、柄は +y へのびる
  const wood = lambert(0xd9b782); const steel = lambert(0x4a4f57); const black = lambert(0x24262b);
  const add = (geo, mat, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; g.add(m); return m; };
  if (id === 'dobera') {
    // 長い木の柄の先に、先が広がった平たい鉄の刃
    const shape = new THREE.Shape();
    shape.moveTo(-0.075, 0); shape.lineTo(0.075, 0); shape.lineTo(0.04, 0.16); shape.lineTo(-0.04, 0.16); shape.closePath();
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false }), steel);
    blade.position.z = -0.003; blade.castShadow = true; g.add(blade);
    add(new THREE.CylinderGeometry(0.02, 0.024, 0.07, 8), black, 0, 0.185, 0);
    add(new THREE.CylinderGeometry(0.017, 0.019, 1.25, 8), wood, 0, 0.84, 0);
  } else if (id === 'kensaki' || id === 'kaku') {
    const shape = new THREE.Shape();
    if (id === 'kensaki') { shape.moveTo(0, 0); shape.quadraticCurveTo(0.11, 0.06, 0.11, 0.2); shape.lineTo(0.1, 0.3); shape.lineTo(-0.1, 0.3); shape.lineTo(-0.11, 0.2); shape.quadraticCurveTo(-0.11, 0.06, 0, 0); }
    else { shape.moveTo(-0.11, 0); shape.lineTo(0.11, 0); shape.lineTo(0.11, 0.28); shape.lineTo(-0.11, 0.28); shape.closePath(); }
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false }), steel);
    blade.position.z = -0.003; blade.castShadow = true; g.add(blade);
    add(new THREE.CylinderGeometry(0.018, 0.02, 0.75, 8), wood, 0, 0.66, 0);
    add(new THREE.BoxGeometry(0.13, 0.03, 0.03), wood, 0, 1.05, 0);
  } else if (id === 'tsuruhashi') {
    add(new THREE.BoxGeometry(0.42, 0.035, 0.035), steel, 0, 0.02, 0);
    add(new THREE.CylinderGeometry(0.018, 0.021, 0.85, 8), wood, 0, 0.44, 0);
  } else if (id === 'kakeya' || id === 'hammer') {
    if (id === 'kakeya') add(new THREE.CylinderGeometry(0.075, 0.075, 0.26, 12), wood, 0, 0, 0, Math.PI / 2);
    else add(new THREE.BoxGeometry(0.07, 0.07, 0.2), steel, 0, 0, 0);
    add(new THREE.CylinderGeometry(0.018, 0.02, 0.85, 8), id === 'kakeya' ? wood : lambert(0x9a6a3a), 0, 0.43, 0);
  } else if (id === 'kusabi') {
    add(new THREE.BoxGeometry(0.05, 0.14, 0.035), wood, 0, 0.07, 0);
  } else if (id === 'tsukibo') {
    add(new THREE.CylinderGeometry(0.025, 0.028, 0.04, 10), steel, 0, 0.02, 0);
    add(new THREE.CylinderGeometry(0.014, 0.014, 1.26, 8), steel, 0, 0.67, 0);
  } else if (id === 'sangi') {
    add(new THREE.BoxGeometry(0.045, 1.2, 0.024), wood, 0, 0.6, 0);
  } else if (id === 'kanazuchi') {
    add(new THREE.BoxGeometry(0.095, 0.028, 0.028), steel, 0, 0, 0);
    add(new THREE.CylinderGeometry(0.012, 0.014, 0.33, 8), wood, 0, 0.165, 0);
  } else if (id === 'suiheiki') {
    add(new THREE.BoxGeometry(0.6, 0.05, 0.022), lambert(0xc9ced4), 0, 0.025, 0);
  } else if (id === 'scale') {
    add(new THREE.BoxGeometry(0.07, 0.07, 0.035), lambert(0xf2c21a), 0, 0.035, 0);
  }
  g.visible = false;
  return g;
}

// 土くれ1つの形（不ぞろいな、ごろっとした塊）。大きさ1（直径）
function clodGeometry() {
  const geo = new THREE.IcosahedronGeometry(0.5, 1);
  const pos = geo.attributes.position; const nor = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); const y = pos.getY(i); const z = pos.getZ(i);
    const k = 0.74 + 0.5 * hash(Math.round(x * 9), Math.round(y * 9) + Math.round(z * 9) * 3.7, 5);    // 同じ位置の点は同じだけ動く
    pos.setXYZ(i, x * k, y * k, z * k);
    nor.setXYZ(i, x * 2, y * 2, z * 2);         // 面の境目を立てすぎない（石ではなく、土の塊に見せる）
  }
  return geo;
}

export function createWorkView(soil, toolModels = new Map()) {
  const root = new THREE.Group();
  const plank = lambert(0xffffff, { map: plankTexture() });
  const wood = lambert(0xd0aa6c);
  const dug = dugSoilTextures();
  // 土は全部この1つの材質。濃さ（湿り・乾き・くぼみの陰）は頂点の色で付ける
  const soilMat = lambert(0xffffff, { map: dug.map, bumpMap: dug.bump, bumpScale: 2.2, vertexColors: true, flatShading: FLAT });
  const farSphere = () => new THREE.Sphere(new THREE.Vector3(MID, (Y0 + Y1) / 2, WALL + 0.2), 2.2);
  // 目の位置と向き（描くたびに覚える）。道具の先や土ぼこりを、見た目の線に合わせるのに使う
  const camPos = new THREE.Vector3(); const camRight = new THREE.Vector3(1, 0, 0); const camUp = new THREE.Vector3(0, 1, 0);
  let camKnown = false;

  // ================= 土 =================
  // 見せている量。本当の量（soil.js）を少し遅れて追いかける（スコップは、こじった時にえぐれる）
  const shown = new Map();
  for (const id of soil.ids()) shown.set(id, { a: soil.amount(id), hold: 0 });
  const chasing = new Set();

  // 矢板の入っている段（0〜2）。そこでは、土を矢板の裏より手前に見せない
  const cover = new Uint8Array(BAY.boardRows); const fixedRows = new Set(); let heldRow = -1;
  const COVER_Z = WALL - 0.08;
  const boardRowOf = (y) => clamp(Math.floor((Y1 - y) / BOARD_H), 0, BAY.boardRows - 1);

  // ---- 杭の間の地山と、杭ぎわの土：1枚の、でこぼこの面 ----
  // 区画の並び：左から 杭ぎわA、地山6列、杭ぎわB。上から6段
  const GC = BAY.cols + 2;
  const gId = (c, r) => (c === 0 ? baseId('A', r) : c === GC - 1 ? baseId('B', r) : faceId(c - 1, r));
  const gIndex = new Map();
  const colEdge = [];
  for (let c = 0; c < GC; c++) { colEdge.push(rectOf(gId(c, 0)).x0); for (let r = 0; r < ROWS; r++) gIndex.set(gId(c, r), r * GC + c); }
  colEdge.push(X1);
  const gDep = new Float32Array(GC * ROWS);
  const ground = (() => {
    const NX = 60; const NY = 38;
    const gx = [X0 - 0.003, X0 + 0.006]; for (let i = 1; i < NX; i++) gx.push(X0 + (X1 - X0) * i / NX); gx.push(X1 - 0.006, X1 + 0.003);
    const gy = [Y0 - 0.012]; for (let j = 1; j < NY; j++) gy.push(Y0 + (Y1 - Y0) * j / NY); gy.push(Y1 - 0.006, Y1 + 0.002);
    const nx = gx.length; const ny = gy.length; const n = nx * ny;
    const pos = new Float32Array(n * 3); const col = new Float32Array(n * 3); const uv = new Float32Array(n * 2);
    // 点ごとの、変わらない値
    const cell = new Int16Array(n); const cellX = new Int16Array(n); const cellY = new Int16Array(n); const cellXY = new Int16Array(n);
    const wx = new Float32Array(n); const wy = new Float32Array(n);
    const n1 = new Float32Array(n); const n2 = new Float32Array(n); const n3 = new Float32Array(n); const tone = new Float32Array(n);
    const edge = new Uint8Array(n); const brow = new Uint8Array(n);
    // 変わる値：スコップの跡、湿り、乾いたあとに残る湿り
    const mark = new Float32Array(n); const wet = new Float32Array(n); const damp = new Float32Array(n);
    const zs = new Float32Array(n);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const border = i === 0 || i === nx - 1 || j === ny - 1;
      const inner = i >= 2 && i <= nx - 3 && j >= 1 && j <= ny - 3;
      const x = gx[i] + (inner ? (hash(i, j, 1) - 0.5) * 0.012 : 0);
      const y = gy[j] + (inner ? (hash(i, j, 2) - 0.5) * 0.012 : 0);
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = BACK + 0.001;
      edge[k] = border ? 1 : 0; brow[k] = boardRowOf(y);
      const xc = clamp(x, X0, X1 - 1e-4);
      let c = 0; while (c < GC - 1 && xc >= colEdge[c + 1]) c++;
      const s = (xc - colEdge[c]) / (colEdge[c + 1] - colEdge[c]);
      let cn = c + (s < 0.5 ? -1 : 1); if (cn < 0 || cn >= GC) cn = c;
      const row = rowOf(y);
      cell[k] = row.r * GC + c; cellX[k] = row.r * GC + cn; cellY[k] = row.n * GC + c; cellXY[k] = row.n * GC + cn;
      wx[k] = sstep(0.2, 1, Math.abs(s - 0.5) * 2); wy[k] = row.w;
      n1[k] = fbm(x * 5.5, y * 5.5, 3) * 2 - 1;                       // 大きなうねり
      n2[k] = fbm(x * 17, y * 17, 11) * 2 - 1;                        // 土くれの大きさのでこぼこ
      n3[k] = hash(i, j, 21) * 2 - 1;                                 // 点ごとのざらつき
      tone[k] = fbm(x * 3.1, y * 9.5, 31);                            // 横にのびる、土の層の色むら
    }
    const index = [];
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i; const b = a + 1; const c2 = a + nx; const d = c2 + 1;
      if (hash(i, j, 41) < 0.5) index.push(a, b, d, a, d, c2); else index.push(a, b, c2, b, d, c2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.boundingSphere = farSphere();
    const mesh = new THREE.Mesh(geo, soilMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.onBeforeRender = (renderer, scene, camera) => {
      camPos.setFromMatrixPosition(camera.matrixWorld); camRight.setFromMatrixColumn(camera.matrixWorld, 0); camUp.setFromMatrixColumn(camera.matrixWorld, 1); camKnown = true;
    };
    root.add(mesh);

    let drying = false;
    function rebuild() {
      for (let g = 0; g < GC * ROWS; g++) { const c = g % GC; gDep[g] = depthOf(c === 0 || c === GC - 1 ? 'b' : 'f', shown.get(gId(c, (g - c) / GC)).a); }
      for (let k = 0; k < n; k++) {
        if (edge[k]) { zs[k] = 0; pos[k * 3 + 2] = BACK + 0.001; continue; }
        const D = gDep[cell[k]]; const Dx = gDep[cellX[k]]; const Dy = gDep[cellY[k]]; const Dxy = gDep[cellXY[k]];
        const Ex = mix2(D, Dx, 0.1); const Ey = mix2(D, Dy, 0.1); const C = mix4(D, Dx, Dy, Dxy, 0.1);
        const a = wx[k]; const b = wy[k];
        const d0 = D + (Ex - D) * a + (Ey - D) * b + (D - Ex - Ey + C) * a * b;
        const rel = n1[k] * 0.2 + n2[k] * 0.12 + mark[k] * 0.1;
        const d = Math.max(0, d0 * (1 + rel) + (n3[k] * 0.004 + n2[k] * 0.016 + mark[k] * 0.028) * sstep(0, 0.06, d0));
        const relief = 0.004 + 0.011 * (0.5 + 0.5 * clamp(n2[k] * 0.8 + mark[k] * 0.5, -1, 1));     // 掘り切った所にも残る、地山の肌（矢板の裏より奥）
        zs[k] = d0;
        pos[k * 3 + 2] = cover[brow[k]] ? Math.min(BACK + relief + d, COVER_Z) : BACK + relief + d;
      }
      drying = false;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i; const z = pos[k * 3 + 2];
        // くぼみ・穴の中は暗く、出っ張りは明るく（まわりの高さとくらべる。影を落とさない設定でも、掘った形が分かるように）
        const near = (pos[(j * nx + Math.max(0, i - 3)) * 3 + 2] + pos[(j * nx + Math.min(nx - 1, i + 3)) * 3 + 2] + pos[(Math.max(0, j - 3) * nx + i) * 3 + 2] + pos[(Math.min(ny - 2, j + 3) * nx + i) * 3 + 2]) * 0.25;
        const far = (pos[(j * nx + Math.max(1, i - 8)) * 3 + 2] + pos[(j * nx + Math.min(nx - 2, i + 8)) * 3 + 2] + pos[(Math.max(0, j - 8) * nx + i) * 3 + 2] + pos[(Math.min(ny - 2, j + 8) * nx + i) * 3 + 2]) * 0.25;
        const occl = Math.max(0, near - z) * 5 + Math.max(0, far - z) * 2.6;
        const shade = edge[k] ? 0.6 : clamp(1 - occl, 0.5, 1) * (1 + clamp(z - near, 0, 0.03) * 3) * lerp(0.78, 1, sstep(0, 0.26, z - BACK));
        // 掘りたては湿って濃い。浅く残った土・掘り切った肌も、奥の湿った土なので濃いめ
        const w = Math.max(wet[k], 0.5 * (1 - sstep(0.03, 0.24, zs[k])));
        if (wet[k] > damp[k] + 0.01) drying = true;
        const t = tone[k]; const grain = 1 + n3[k] * 0.05;
        const m = shade * grain;
        col[k * 3] = lerp(lerp(0.84, 0.74, t), 0.47, w) * m;
        col[k * 3 + 1] = lerp(lerp(0.7, 0.65, t), 0.36, w) * m;
        col[k * 3 + 2] = lerp(lerp(0.52, 0.54, t), 0.26, w) * m;
        const dz = z - BACK;
        uv[k * 2] = (pos[k * 3] - dz * 0.6) / TILE; uv[k * 2 + 1] = (pos[k * 3 + 1] - dz * 0.6) / TILE;     // 奥行きも入れて、切り立った面で絵がのびすぎないようにする
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.attributes.uv.needsUpdate = true;
      if (!FLAT) geo.computeVertexNormals();
    }
    // その区画の土が減った（増えた）：そこを湿った色にする
    function wetCell(g, amount) { for (let k = 0; k < n; k++) if (cell[k] === g) { wet[k] = Math.max(wet[k], amount); damp[k] = Math.max(damp[k], 0.3); } }
    // スコップ・つるはしの跡。(x, y) を中心に、刃の形にえぐれた肌を付ける
    function gouge(x, y, tool) {
      const rx = tool === 'tsuruhashi' ? 0.04 : tool === 'kaku' ? 0.1 : 0.085; const ry = tool === 'tsuruhashi' ? 0.06 : 0.11;
      const lean = (Math.random() - 0.5) * 0.5; const ph = Math.random() * 6.283;
      for (let k = 0; k < n; k++) {
        const u0 = pos[k * 3] - x; const v0 = pos[k * 3 + 1] - y;
        if (Math.abs(u0) > rx * 1.5 || Math.abs(v0) > ry * 1.5) continue;
        const u = u0 + v0 * lean; const v = v0;
        const q = (u * u) / (rx * rx) + (v * v) / (ry * ry);
        if (q > 2.2) continue;
        // まん中が深く、上のふちは切り立ち、ふちは少し盛り上がる。刃のすべった縦の筋も入る
        const bowl = -Math.exp(-q * 1.6) + 0.45 * Math.exp(-(q - 1.3) * (q - 1.3) * 5) + 0.16 * Math.sin(u * 95 + ph) * Math.exp(-q);
        const wgt = 1 - sstep(1.2, 2.2, q);
        mark[k] = clamp(lerp(mark[k], bowl * 1.25 + (v > 0 ? 0.25 * sstep(0, ry, v) : 0), wgt * 0.85), -1.3, 1);
        wet[k] = Math.max(wet[k], wgt); damp[k] = Math.max(damp[k], 0.3);
      }
    }
    function dry(dt) { for (let k = 0; k < n; k++) if (wet[k] > damp[k]) wet[k] = Math.max(damp[k], wet[k] - dt / 16); }
    // その (x, y) の、土の面の z（杭の間の外は null）
    function surfaceZ(x, y) {
      if (x < X0 || x > X1 || y < Y0 || y > Y1) return null;
      const i = clamp(Math.round((x - X0) / (X1 - X0) * NX) + 1, 1, nx - 2); const j = clamp(Math.round((y - Y0) / (Y1 - Y0) * NY), 0, ny - 3);
      return pos[(j * nx + i) * 3 + 2];
    }
    return { mesh, rebuild, wetCell, gouge, dry, surfaceZ, isDrying: () => drying };
  })();

  // ---- 杭に付いた土：フランジの表面にこびり付いた泥（pf）と、フランジの裏の溝に詰まった土（pg）。2本ぶんで1つ ----
  const PILES = [{ p: 'A', cx: BAY.pileA, tip: TIP_A, dir: 1 }, { p: 'B', cx: BAY.pileB, tip: TIP_B, dir: -1 }];
  const pIndex = new Map();
  PILES.forEach((pl, pi) => ['face', 'groove'].forEach((kind, ki) => { for (let r = 0; r < ROWS; r++) pIndex.set(pileId(pl.p, kind, r), (pi * 2 + ki) * ROWS + r); }));
  const pDep = new Float32Array(4 * ROWS);
  const pWet = new Float32Array(4 * ROWS);
  const pileSoil = (() => {
    const NY = 38;
    const gy = [Y0 - 0.012]; for (let j = 1; j < NY; j++) gy.push(Y0 + (Y1 - Y0) * j / NY); gy.push(Y1 - 0.006, Y1 + 0.002);
    const ny = gy.length;
    const P = []; const index = [];        // 点：{ x, y, base, r, n, w, groove, u, pat, nz, edge }
    for (let pi = 0; pi < PILES.length; pi++) {
      const pl = PILES[pi];
      for (let ki = 0; ki < 2; ki++) {
        const groove = ki === 1;
        const cols = [];
        if (!groove) { const N = 12; for (let k = 0; k <= N; k++) cols.push({ x: pl.cx - 0.15 + 0.3 * k / N, u: k / N, edge: k === 0 || k === N }); } else {
          const N = 7; const xa = Math.min(pl.tip - pl.dir * 0.02, pl.tip + pl.dir * 0.12);
          for (let k = 0; k <= N; k++) { const u = pl.dir > 0 ? k / N : 1 - k / N; cols.push({ x: xa + 0.14 * k / N, u, edge: u > 0.999 }); }   // u＝0 がフランジの裏、1 が杭の間の側
        }
        const start = P.length; const nc = cols.length;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nc; i++) {
          const row = rowOf(gy[j]); const c = cols[i];
          const jit = c.edge || j === 0 || j >= ny - 2 ? 0 : 1;
          const x = c.x + jit * (hash(i + pi * 31, j, 51 + ki) - 0.5) * 0.008; const y = gy[j] + jit * (hash(i + pi * 31, j, 52 + ki) - 0.5) * 0.01;
          P.push({
            x, y, base: (pi * 2 + ki) * ROWS, r: row.r, n: row.n, w: row.w, groove, u: c.u, edge: c.edge || j === ny - 1,
            pat: groove ? fbm(x * 21, y * 15, 61 + pi) : clamp(fbm(x * 19, y * 8.5, 71 + pi) * 1.5 - 0.25, 0, 1),     // 泥は、縦に垂れた形のむらで付く
            nz: fbm(x * 37, y * 37, 81 + pi) * 2 - 1,
          });
        }
        for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nc - 1; i++) {
          const a = start + j * nc + i; const b = a + 1; const c2 = a + nc; const d = c2 + 1;
          if (hash(i, j, 91 + ki) < 0.5) index.push(a, b, d, a, d, c2); else index.push(a, b, c2, b, d, c2);
        }
      }
    }
    const n = P.length;
    const pos = new Float32Array(n * 3); const col = new Float32Array(n * 3); const uv = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) { pos[k * 3] = P[k].x; pos[k * 3 + 1] = P[k].y; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.boundingSphere = farSphere();
    const mesh = new THREE.Mesh(geo, soilMat);
    mesh.receiveShadow = true;
    root.add(mesh);

    // 鋼の面に残る、薄い泥の跡（フランジの表面に貼る、透けた膜）。量が少ないほど薄い
    const LV = ROWS + 2;
    const sPos = new Float32Array(PILES.length * LV * 2 * 3); const sCol = new Float32Array(PILES.length * LV * 2 * 4); const sUv = new Float32Array(PILES.length * LV * 2 * 2);
    const sIndex = [];
    const levelY = (l) => (l === 0 ? Y1 : l === LV - 1 ? Y0 : Y1 - (l - 0.5) * ROW_H);
    PILES.forEach((pl, pi) => {
      for (let l = 0; l < LV; l++) for (let s = 0; s < 2; s++) {
        const k = (pi * LV + l) * 2 + s; const x = pl.cx + (s ? 0.148 : -0.148); const y = levelY(l);
        sPos[k * 3] = x; sPos[k * 3 + 1] = y; sPos[k * 3 + 2] = WALL + 0.0015;
        sUv[k * 2] = s + pi * 0.37; sUv[k * 2 + 1] = (y - Y0) / 0.6;
        sCol[k * 4] = 0.64; sCol[k * 4 + 1] = 0.51; sCol[k * 4 + 2] = 0.36; sCol[k * 4 + 3] = 0.8;
      }
      for (let l = 0; l < LV - 1; l++) { const a = (pi * LV + l) * 2; sIndex.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    });
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 4));
    sGeo.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
    sGeo.setIndex(sIndex);
    sGeo.computeVertexNormals();
    sGeo.boundingSphere = farSphere();
    const stain = new THREE.Mesh(sGeo, lambert(0xffffff, { alphaMap: mudSmearTexture(), vertexColors: true, transparent: true, depthWrite: false }));
    stain.receiveShadow = true; stain.renderOrder = 1;
    root.add(stain);

    function rebuild() {
      for (const [id, i] of pIndex) pDep[i] = depthOf(i % (2 * ROWS) < ROWS ? 'pf' : 'pg', shown.get(id).a);
      for (let k = 0; k < n; k++) {
        const v = P[k];
        const D = pDep[v.base + v.r]; const Dn = pDep[v.base + v.n];
        const d0 = lerp(D, mix2(D, Dn, v.groove ? 0.03 : 0.012), v.w);
        const wetRow = lerp(pWet[v.base + v.r], pWet[v.base + v.n], v.w * 0.5);
        let z; let cr; let cg; let cb;
        if (!v.groove) {
          // 泥：量が減ると、むらの濃い所だけが島のように残る
          const cover = sstep(0.011, 0.04, d0); const th = 0.16 + 0.42 * (1 - cover);
          const t = v.edge ? 0 : d0 * (0.45 + 0.95 * v.pat) * sstep(th, th + 0.2, v.pat) + (d0 > 0.004 ? v.nz * 0.002 : 0);
          z = t > 0.0012 ? WALL + t : WALL - 0.006;                     // 無い所は、鋼の中に隠す
          const dryness = sstep(0.014, 0.042, t) * (1 - wetRow * 0.8);  // 厚く残った所は表面が乾いて白っぽい。薄い所は濡れて濃い
          const m = 0.9 + 0.18 * v.pat + v.nz * 0.05;
          cr = lerp(0.44, 0.7, dryness) * m; cg = lerp(0.34, 0.57, dryness) * m; cb = lerp(0.24, 0.42, dryness) * m;
        } else {
          // 詰まった土：フランジの端のすぐ裏がいちばん厚く、杭の間の側へ薄くなる
          const prof = v.u < 0.1 ? 0.6 : v.u <= 0.45 ? 1 : lerp(1, 0.12, sstep(0.45, 1, v.u));
          const d = v.edge ? 0 : Math.max(0, d0 * prof * (0.86 + 0.34 * v.pat) + v.nz * 0.007 * sstep(0, 0.03, d0));
          z = BACK + 0.001 + d;
          if (v.u < 0.1) z = Math.min(z, WALL - 0.02);                  // フランジの裏に入っている分は、鋼より手前に出さない
          if (cover[boardRowOf(v.y)]) z = Math.min(z, COVER_Z);
          const m = (0.8 + 0.3 * v.pat + v.nz * 0.06) * (1 - wetRow * 0.25);
          cr = 0.54 * m; cg = 0.43 * m; cb = 0.32 * m;
        }
        pos[k * 3 + 2] = z;
        col[k * 3] = cr; col[k * 3 + 1] = cg; col[k * 3 + 2] = cb;
        const dz = z - BACK;
        uv[k * 2] = (v.x - dz * 0.6) / (TILE * 0.8); uv[k * 2 + 1] = (v.y - dz * 0.6) / (TILE * 0.8);
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.attributes.uv.needsUpdate = true;
      if (!FLAT) geo.computeVertexNormals();
      // 泥の跡の濃さ
      PILES.forEach((pl, pi) => {
        for (let l = 0; l < LV; l++) {
          const r = clamp(l - 1, 0, ROWS - 1);
          const a = Math.min(1.3, shown.get(pileId(pl.p, 'face', r)).a);
          const alpha = l === 0 ? 0 : 0.36 + 0.6 * sstep(0, 0.45, a);     // いちばん上は、ぼかして消す
          for (let s = 0; s < 2; s++) sCol[((pi * LV + l) * 2 + s) * 4 + 3] = alpha;
        }
      });
      sGeo.attributes.color.needsUpdate = true;
    }
    return { mesh, stain, rebuild };
  })();

  ground.rebuild(); pileSoil.rebuild();
  let groundDirty = false; let pileDirty = false; let colorTimer = 0;
  function syncCover() {
    for (let r = 0; r < cover.length; r++) { const on = fixedRows.has(r) || heldRow === r ? 1 : 0; if (cover[r] !== on) { cover[r] = on; groundDirty = true; pileDirty = true; } }
  }
  // 道具の先を当てる奥行き。その (x, y) の土の面。ただし、すぐ下（手前）の土に刃がもぐらない深さまで（杭の間の外は null）
  function tipZ(x, y) {
    const s0 = ground.surfaceZ(x, y);
    if (s0 === null) return null;
    let z = Math.max(s0, WALL - 0.085);
    for (let i = 1; i <= 5; i++) { const s = ground.surfaceZ(x, y - 0.04 * i); if (s !== null) z = Math.max(z, s - 0.092 * i + 0.02); }     // 柄は、手前・下へ のびている
    return z;
  }
  // 目から壁の (x, y) を見る線の上で、奥行き z の点（正面から見ているとき、道具の先を指の位置に合わせる）
  const rayPoint = new THREE.Vector3();
  function onRay(x, y, z) {
    if (!camKnown || Math.abs(camPos.z - WALL) < 0.3) return rayPoint.set(x, y, z);
    const t = (z - camPos.z) / (WALL - camPos.z);
    return rayPoint.set(camPos.x + (x - camPos.x) * t, camPos.y + (y - camPos.y) * t, z);
  }

  // ================= 落ちる土 =================
  // ---- 足もとにたまる土の山（低い。杭の間の前に、横に長く育つ）----
  const HEAP = { x0: TIP_A - 0.32, x1: TIP_B + 0.32, n: 18, max: 0.062, ref: 2.2 };
  const heapVol = new Float32Array(HEAP.n); const heapH = new Float32Array(HEAP.n);
  const heapTop = (x) => {
    const t = (x - HEAP.x0) / (HEAP.x1 - HEAP.x0) * HEAP.n - 0.5; const i = Math.floor(t); const f = t - i;
    const a = heapH[clamp(i, 0, HEAP.n - 1)]; const b = heapH[clamp(i + 1, 0, HEAP.n - 1)];
    return (a + (b - a) * f) * sstep(HEAP.x0, HEAP.x0 + 0.12, x) * (1 - sstep(HEAP.x1 - 0.12, HEAP.x1, x));
  };
  const heapProf = (u) => sstep(0, 0.14, u) * (1 - sstep(0.14, 0.46, u));        // 壁から14cmの所がいちばん高い（壁ぎわは低く、矢板の下を隠さない）
  const floorAt = (x, z) => Y0 + heapTop(x) * heapProf(z - WALL);
  const heap = (() => {
    const NX = 36; const us = [-0.02, 0.03, 0.07, 0.11, 0.15, 0.2, 0.27, 0.36, 0.47];
    const nx = NX + 1; const nz = us.length; const n = nx * nz;
    const pos = new Float32Array(n * 3); const col = new Float32Array(n * 3); const uv = new Float32Array(n * 2);
    const nh = new Float32Array(n);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; const inner = i > 0 && i < nx - 1 && j > 0 && j < nz - 1;
      const x = HEAP.x0 + (HEAP.x1 - HEAP.x0) * i / NX + (inner ? (hash(i, j, 101) - 0.5) * 0.02 : 0);
      const z = WALL + us[j] + (inner ? (hash(i, j, 102) - 0.5) * 0.016 : 0);
      pos[k * 3] = x; pos[k * 3 + 1] = Y0 - 0.01; pos[k * 3 + 2] = z;
      uv[k * 2] = x / TILE; uv[k * 2 + 1] = z / TILE;
      nh[k] = fbm(x * 14, z * 14, 111);
    }
    const index = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i; const b = a + 1; const c2 = a + nx; const d = c2 + 1;
      if (hash(i, j, 121) < 0.5) index.push(a, c2, d, a, d, b); else index.push(a, c2, b, b, c2, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.boundingSphere = farSphere();
    const mesh = new THREE.Mesh(geo, soilMat);
    mesh.receiveShadow = true; mesh.visible = false;
    root.add(mesh);
    function rebuild() {
      let any = false;
      for (let i = 0; i < HEAP.n; i++) { heapH[i] = HEAP.max * (1 - Math.exp(-heapVol[i] / HEAP.ref)); if (heapH[i] > 0.004) any = true; }
      mesh.visible = any;
      if (!any) return;
      for (let k = 0; k < n; k++) {
        const x = pos[k * 3]; const z = pos[k * 3 + 2];
        const h = heapTop(x) * heapProf(z - WALL) * (0.62 + 0.76 * nh[k]);
        pos[k * 3 + 1] = Y0 - 0.008 + h;                          // 山の無い所は、掘削底の下に隠す
        const m = 0.78 + 0.34 * nh[k];
        col[k * 3] = 0.66 * m; col[k * 3 + 1] = 0.54 * m; col[k * 3 + 2] = 0.41 * m;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      if (!FLAT) geo.computeVertexNormals();
    }
    return { mesh, rebuild };
  })();
  let heapDirty = false; let heapTimer = 0;
  function addHeap(x, mass) {
    if (mass <= 0) return;
    const t = (x - HEAP.x0) / (HEAP.x1 - HEAP.x0) * HEAP.n; const i = Math.floor(t);
    for (const [di, share] of [[-1, 0.22], [0, 0.56], [1, 0.22]]) { const b = i + di; if (b >= 0 && b < HEAP.n) heapVol[b] += mass * share; }
    heapDirty = true;
  }

  // ---- 土くれ・土の薄い板（1つの形を、大きさと向きを変えて、まとめて描く）----
  const CLODS = 96;
  const clodMesh = new THREE.InstancedMesh(clodGeometry(), lambert(0xffffff, { map: dug.map }), CLODS);
  clodMesh.castShadow = true; clodMesh.receiveShadow = true; clodMesh.visible = false;
  clodMesh.boundingSphere = farSphere(); clodMesh.boundingSphere.radius = 3;
  root.add(clodMesh);
  const dummy = new THREE.Object3D(); const tint = new THREE.Color();
  // 状態：0＝無し、1＝落ちている、2＝止まった、3＝スコップの刃にのっている
  const clods = [];
  for (let i = 0; i < CLODS; i++) {
    clods.push({ s: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, sx: 0, sy: 0, sz: 0, slide: 0, wait: 0, hit: 0, mass: 0, flat: false, lx: 0, ly: 0, lz: 0 });
    dummy.scale.set(0, 0, 0); dummy.updateMatrix(); clodMesh.setMatrixAt(i, dummy.matrix); clodMesh.setColorAt(i, tint.setRGB(1, 1, 1));
  }
  let clodNext = 0; let clodMoved = false;
  function putClod(i) {
    const c = clods[i];
    dummy.position.set(c.x, c.y, c.z); dummy.rotation.set(c.rx, c.ry, c.rz);
    if (c.wait > 0) dummy.scale.set(0, 0, 0); else dummy.scale.set(c.sx, c.sy, c.sz);
    dummy.updateMatrix(); clodMesh.setMatrixAt(i, dummy.matrix); clodMoved = true;
  }
  // 土くれを1つ出す。o：{ x, y, z, vx, vy, vz, size（直径）, flat（薄い板）, slide（面をすべる秒）, wait（出るまでの秒）, mass, tone（色の濃さ）, carried }
  function spawnClod(o) {
    let i = clodNext; let tries = 0;
    while (clods[i].s === 3 && tries++ < CLODS) i = (i + 1) % CLODS;
    clodNext = (i + 1) % CLODS;
    const c = clods[i];
    if (c.s === 1) addHeap(c.x, c.mass);                  // まだ落ちている途中の物を使い回すときは、その分を山へ
    const R = Math.random;
    c.s = o.carried ? 3 : 1; c.x = o.x; c.y = o.y; c.z = o.z; c.vx = o.vx || 0; c.vy = o.vy || 0; c.vz = o.vz || 0;
    c.flat = !!o.flat; c.slide = o.slide || 0; c.wait = o.wait || 0; c.hit = 0; c.mass = o.mass || 0;
    if (c.flat) {       // 薄い板：はじめは面に張り付いた向き
      c.sx = o.size * (0.7 + R() * 0.6); c.sy = o.size * (0.9 + R() * 0.8); c.sz = 0.007 + R() * 0.008;
      c.rx = (R() - 0.5) * 0.2; c.ry = (R() - 0.5) * 0.2; c.rz = (R() - 0.5) * 1.4;
      c.wx = 2.5 + R() * 5; c.wy = (R() - 0.5) * 3; c.wz = (R() - 0.5) * 3;
    } else {
      c.sx = o.size * (0.75 + R() * 0.6); c.sy = o.size * (0.6 + R() * 0.55); c.sz = o.size * (0.7 + R() * 0.6);
      c.rx = R() * 6.283; c.ry = R() * 6.283; c.rz = R() * 6.283;
      const spin = o.spin === undefined ? 9 : o.spin;
      c.wx = (R() - 0.5) * spin * 2; c.wy = (R() - 0.5) * spin; c.wz = (R() - 0.5) * spin * 2;
    }
    if (o.carried) { c.lx = o.lx; c.ly = o.ly; c.lz = o.lz; }
    const t = (o.tone === undefined ? 0.7 : o.tone) * (0.9 + R() * 0.24);
    clodMesh.setColorAt(i, tint.setRGB(t, t * 0.84, t * 0.66)); clodMesh.instanceColor.needsUpdate = true;
    clodMesh.visible = true;
    putClod(i);
    return c;
  }

  // ---- 土ぼこり（半透明の丸を、少しだけ）----
  const PUFFS = 14;
  const puffs = [];
  const dPos = new Float32Array(PUFFS * 12); const dCol = new Float32Array(PUFFS * 16); const dUv = new Float32Array(PUFFS * 8); const dIndex = [];
  for (let i = 0; i < PUFFS; i++) {
    puffs.push({ life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r0: 0, r1: 0, a: 0 });
    dUv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); dIndex.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    for (let v = 0; v < 4; v++) dCol.set([0.86, 0.78, 0.66, 0], (i * 4 + v) * 4);
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 4));
  dGeo.setAttribute('uv', new THREE.BufferAttribute(dUv, 2));
  dGeo.setIndex(dIndex);
  dGeo.boundingSphere = farSphere();
  const dustMesh = new THREE.Mesh(dGeo, new THREE.MeshBasicMaterial({ map: dustTexture(), vertexColors: true, transparent: true, depthWrite: false }));
  dustMesh.visible = false; dustMesh.renderOrder = 2;
  root.add(dustMesh);
  let puffNext = 0;
  function puff(x, y, z, size, alpha) {
    const p = puffs[puffNext]; puffNext = (puffNext + 1) % PUFFS;
    p.life = 0.55 + Math.random() * 0.35; p.age = 0; p.x = x; p.y = y; p.z = z;
    p.vx = (Math.random() - 0.5) * 0.12; p.vy = 0.04 + Math.random() * 0.1; p.vz = 0.05 + Math.random() * 0.1;
    p.r0 = size * 0.45; p.r1 = size * (1 + Math.random() * 0.5); p.a = alpha;
    dustMesh.visible = true;
  }

  // ================= 矢板 =================
  function makeBoard(length) {
    const geo = new THREE.BoxGeometry(length, BOARD_H - 0.006, 0.06);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (length / 1.2), uv.getY(i) * 0.25);
    const m = new THREE.Mesh(geo, plank);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  const fixed = [];                 // はめ終わった矢板
  let held = null;                  // いま扱っている矢板
  // 矢板を持っている相番者の手（2つ）
  const handMarks = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.06), lambert(0xf3f1ea)); m.visible = false; root.add(m); return m; });
  // ---- くさび ----
  // 正面から見て分かるよう、杭に向かって先の細い形にし、フランジの端から横へ打ち込んで見せる。
  // フランジの裏へ入った分は見せない（端の位置で切る）。叩くたびに、出ている長さが短くなる（board.js の wedgeOut）
  const WEDGE_H = 0.085; const WEDGE_T = 0.05; const WEDGE_Z = WALL + 0.012;
  const HIT_DELAY = 0.13;          // 掛矢を振りかぶってから、当たるまでの時間（秒）
  const wedgeParts = {};
  for (const side of ['left', 'right']) {
    const dir = side === 'left' ? 1 : -1;                       // 頭（太い側）が向く向き。先は杭のほう
    const geo = new THREE.BoxGeometry(WEDGE_LENGTH, WEDGE_H, WEDGE_T);
    geo.translate(-dir * WEDGE_LENGTH / 2, 0, 0);               // 頭の面を x＝0 に
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) > 0.001) pos.setY(i, pos.getY(i) * 0.16);   // 先を細く
    geo.computeVertexNormals();
    const clip = [new THREE.Plane(new THREE.Vector3(dir, 0, 0), -dir * (side === 'left' ? TIP_A : TIP_B))];   // フランジの端より杭の側は、描かない
    wedgeParts[side] = { dir, geo, edges: new THREE.EdgesGeometry(geo), mat: lambert(0xffd27a, { clippingPlanes: clip, emissive: 0x3a2600 }), line: new THREE.LineBasicMaterial({ color: 0x4a3418, clippingPlanes: clip }) };
  }
  const wedges = [];
  // くさびを1つ作る。out：フランジの端から出ている長さ、want：その行き先、delay：動き出すまでの時間
  function makeWedge(key, side, y) {
    const part = wedgeParts[side];
    const g = new THREE.Group();
    const m = new THREE.Mesh(part.geo, part.mat); m.castShadow = true;
    g.add(m, new THREE.LineSegments(part.edges, part.line));
    root.add(g);
    const w = { key, side, g, y, out: wedgeOut(0), want: wedgeOut(0), delay: 0, hits: 0, loose: false };
    placeWedge(w);
    return w;
  }
  function placeWedge(w) {
    const dir = wedgeParts[w.side].dir;
    w.g.position.set((w.side === 'left' ? TIP_A : TIP_B) + dir * w.out, w.y, WEDGE_Z);
    w.g.rotation.z = w.loose ? dir * 0.16 : 0;                   // 浮いているくさびは、頭が少し下がって見える
  }
  // くさびの頭（掛矢を当てる所）
  const wedgeHead = (w) => ({ x: (w.side === 'left' ? TIP_A : TIP_B) + wedgeParts[w.side].dir * w.out, y: w.y });
  // 叩いた回数を見た目に移す。増えたときは、掛矢を横から振って、当たった時に奥へ入る
  function driveWedge(w, hits, loose = false) {
    const more = hits > w.hits;
    w.hits = hits; w.want = wedgeOut(hits);
    if (more) { const h = wedgeHead(w); startHit(h.x, h.y, wedgeParts[w.side].dir); w.delay = HIT_DELAY; w.looseAfter = loose; }
    else { w.out = w.want; w.delay = 0; w.loose = loose; placeWedge(w); }
  }
  // 立てかけてある、次の矢板
  const spare = [];
  for (let i = 0; i < 3; i++) {
    const m = makeBoard(1.25); m.rotation.x = -0.32; m.position.set(BAY.pileB + 0.75 + i * 0.012, BAY.bottom + 0.12 + i * 0.012, WALL + 0.14 + i * 0.07);
    m.rotation.y = Math.PI / 2; m.rotation.order = 'YXZ'; m.visible = false; root.add(m); spare.push(m);
  }

  // ---- 縦桟木（左右）と釘、1次分の最下段のくさび ----
  const battenX = (side) => (side === 'left' ? TIP_A + 0.14 : TIP_B - 0.14);
  const battenTop = BAY.top + BOARD_H * 1.6;                 // 1次分の最下段の矢板に重ねる
  const battens = {};
  for (const side of ['left', 'right']) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1, 0.024), lambert(0xe6cb93));
    m.visible = false; m.castShadow = true; root.add(m); battens[side] = m;
  }
  const nailGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.014, 8); const nailMat = lambert(0x2f3236);
  const nailMeshes = [];
  const oldWedges = {};
  for (const side of ['left', 'right']) {
    const w = makeWedge('old' + side, side, BAY.top + BOARD_H * 0.55);
    w.hits = 2; w.out = w.want = wedgeOut(2); placeWedge(w);       // 1次分のくさびは、打ち終わった形（浮いている側だけ、あとで setOldWedge が出す）
    oldWedges[side] = w;
  }

  // ---- 手に持つ道具 ----
  const tools = {};
  for (const id of ['dobera', 'kensaki', 'kaku', 'tsuruhashi', 'kakeya', 'hammer', 'kusabi', 'scale', 'suiheiki', 'tsukibo', 'sangi', 'kanazuchi']) {
    // 模型があればそれを使う（先が原点、柄は +y という決まりは同じ）。無ければ箱で組んだ仮の形
    if (toolModels.has(id)) { tools[id] = new THREE.Group(); const m = toolModels.get(id).clone(true); m.position.set(0, 0, 0); tools[id].add(m); tools[id].visible = false; }
    else tools[id] = toolModel(id);
    root.add(tools[id]);
  }
  const HANDLE = new THREE.Vector3();                                // 柄がのびる向き（当てた所から、自分の手元へ）
  const GRIP = new THREE.Vector3(VIEW.cx + 0.12, VIEW.cy - 0.72, WALL + 1.15);   // 自分の手元（画面の下の真ん中あたり）
  const quat = new THREE.Quaternion(); const quat2 = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const AXIS = new THREE.Vector3(); const V = new THREE.Vector3(); const E = new THREE.Euler();
  let swingT = 0;
  // 掛矢・ハンマーを1回振る動き。{ x, y：当てる所、sx：横から振る向き（0＝手前から）、t }。指を離したあとも、振り終わるまで道具を見せる
  let hit = null;
  const HIT_TIME = 0.34;
  function startHit(x, y, sx = 0) { hit = { x, y, sx, t: 0 }; }
  // 振りかぶって（当てる所から離れる）→ 当てる → 少しはね返る。返すのは、当てる所からの離れ（m）
  function hitBack(t) {
    if (t < 0.09) return 0.24 * sstep(0, 0.09, t);
    if (t < HIT_DELAY) return 0.24 * (1 - sstep(0.09, HIT_DELAY, t));
    if (t < 0.2) return 0.035 * Math.sin((t - HIT_DELAY) / (0.2 - HIT_DELAY) * Math.PI);
    return 0;
  }
  // スコップ・つるはし・突き棒を1回入れる動き。{ id, x, y, z, t, dur, excav（土を掘り出した）, fresh（この回が始まったばかり）, burst, loaded, released }
  let flash = null;
  const cur = { id: null, held: false, side: false };     // setTool で最後に言われた道具
  let scrapeAcc = 0; let crumbAcc = 0; let dustAcc = 0;
  // 巻き尺のテープ
  const tape = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 0.004), lambert(0xf2c21a));
  tape.visible = false; root.add(tape);

  const T_IN = 0.09; const T_PRY = 0.23; const T_DROP = 0.3;     // 差し込む → こじる → 土をのせて引く（途中で土が落ちる）
  // 刃にのった土を放す（落ちはじめる）
  function releaseLoad() {
    for (const c of clods) {
      if (c.s !== 3) continue;
      c.s = 1; c.vx += (Math.random() - 0.5) * 0.5; c.vy += -0.2 + Math.random() * 0.5; c.vz += 0.15 + Math.random() * 0.45;
    }
  }
  // 掘った土が出る：面からくずれる小さな土くれと、刃にのる塊
  function burst(f) {
    const b = f.burst; const R = Math.random;
    const big = f.id === 'tsuruhashi' ? 0 : 3;
    const small = clamp(Math.round(3 + b.amount * 3.5), 4, 8);
    const each = b.amount / (big * 3 + small);
    for (let i = 0; i < small; i++) {
      const x = f.x + (R() - 0.5) * 0.16; const y = f.y + (R() - 0.35) * 0.12;
      spawnClod({ x, y, z: f.z + 0.01 + R() * 0.04, vx: (R() - 0.5) * 1.1, vy: 0.1 + R() * 1.1, vz: 0.35 + R() * 1.0, size: 0.016 + R() * R() * 0.04, wait: R() * 0.07, mass: each, tone: 0.58 + R() * 0.2 });
    }
    for (let i = 0; i < big; i++) {
      const size = 0.04 + R() * 0.035;
      spawnClod({ x: f.x, y: f.y, z: f.z, size, carried: true, lx: (i - 1) * 0.055 + (R() - 0.5) * 0.02, ly: 0.07 + R() * 0.11, lz: -(0.012 + size * 0.28), mass: each * 3, tone: 0.58 + R() * 0.14, spin: 5 });
    }
    puff(f.x, f.y, f.z + 0.06, 0.16, 0.2);
    if (b.amount > 0.6) puff(f.x + (R() - 0.5) * 0.1, f.y - 0.04, f.z + 0.1, 0.2, 0.15);
    ground.gouge(f.x, f.y, f.id); groundDirty = true;
    f.loaded = true;
  }
  // 1回入れる動きの、今の姿勢
  function poseFlash(dt) {
    const f = flash; const g = tools[f.id];
    if (!g) return;
    g.visible = true;
    HANDLE.set(GRIP.x - f.x, GRIP.y - f.y, GRIP.z - WALL).normalize();
    quat.setFromUnitVectors(UP, HANDLE);
    let along; let pry = 0; let roll = 0; let drop = 0;
    const t = f.t;
    if (!f.excav) {                                        // 入れて、戻すだけ（裏込め・突き固め・空振り）
      const s = t / f.dur;
      along = s < 0.32 ? lerp(0.15, 0, sstep(0, 0.32, s)) : lerp(0, 0.12, sstep(0.45, 1, s));
    } else if (t < T_IN) {
      const s = t / T_IN; along = lerp(0.2, -0.06, 1 - (1 - s) * (1 - s));
    } else if (t < T_PRY) {
      const s = (t - T_IN) / (T_PRY - T_IN); along = lerp(-0.06, -0.02, s); pry = 0.26 * sstep(0, 1, s);
    } else {
      const s = clamp((t - T_PRY) / (f.dur - T_PRY), 0, 1);
      along = lerp(-0.02, 0.24, s * s); pry = 0.26 - 0.1 * s; roll = 0.75 * sstep(0.3, 1, s); drop = 0.05 * s;
    }
    if (pry) { AXIS.set(-HANDLE.y, HANDLE.x, 0).normalize(); quat2.setFromAxisAngle(AXIS, f.id === 'tsuruhashi' ? pry * 0.5 : pry); quat.premultiply(quat2); }   // 柄を下げて、刃先で土を起こす
    if (roll) { quat2.setFromAxisAngle(UP, roll * (f.x < MID ? 1 : -1)); quat.multiply(quat2); }                                                              // 刃を傾けて、のった土を落とす
    g.quaternion.copy(quat);
    V.set(0, 1, 0).applyQuaternion(quat);
    g.position.set(f.x + V.x * along, f.y + V.y * along - drop, f.z + V.z * along);
    // 刃にのっている土
    for (let i = 0; i < CLODS; i++) {
      const c = clods[i];
      if (c.s !== 3) continue;
      V.set(c.lx, c.ly, c.lz).applyQuaternion(quat).add(g.position);
      if (dt > 0) { c.vx = clamp((V.x - c.x) / dt * 0.6, -1.5, 1.5); c.vy = clamp((V.y - c.y) / dt * 0.6, -1.5, 1.5); c.vz = clamp((V.z - c.z) / dt * 0.6, -1.5, 1.5); }   // 放したときの勢い
      c.x = V.x; c.y = V.y; c.z = V.z;
      E.setFromQuaternion(quat); c.rx = E.x + c.lx * 9; c.ry = E.y + c.ly * 7; c.rz = E.z;
      putClod(i);
    }
  }

  const view = {
    root,
    syncSoil() {
      const list = soil.consumeChanged();
      if (!list.length) return;
      const scooped = flash && flash.fresh && flash.excav;     // いまスコップを入れた：見た目は、こじるまで待つ
      for (const id of list) {
        const s = shown.get(id);
        if (!s) continue;
        if (scooped) s.hold = T_IN + 0.02;
        chasing.add(id);
      }
    },

    // 手に持つ道具を、壁の (x, y) に当てて見せる。point が null なら隠す。busy＝使っている最中
    setTool(id, point, busy, dt) {
      const striker = id === 'kakeya' || id === 'hammer' || id === 'kanazuchi';
      if (hit) { hit.t += dt; if (hit.t >= HIT_TIME || !striker) hit = null; }
      if (hit) point = { x: hit.x, y: hit.y };          // 振っている間は、当てる所に道具を見せる（指を離していても）
      cur.id = id; cur.held = !!point; cur.side = !!point && point.z !== undefined;
      const flashOn = !!flash && !point;
      for (const [k, g] of Object.entries(tools)) g.visible = (k === id && !!point) || (flashOn && k === flash.id);
      if (!tools[id] || !point) return;
      const g = tools[id];
      HANDLE.set(GRIP.x - point.x, GRIP.y - point.y, GRIP.z - WALL).normalize();
      quat.setFromUnitVectors(UP, HANDLE);
      g.quaternion.copy(quat);
      if (id === 'dobera') {
        // 刃先を土（泥）の面に当て、下へ押してそぐ → 戻す、をくり返す
        swingT += dt * (busy ? 12.5 : 0);
        let push = 0; let down = 0;
        if (busy) { const ph = (swingT / 6.283) % 1; const st = ph < 0.7 ? sstep(0, 0.7, ph) : 1 - sstep(0.7, 1, ph); down = 0.03 - 0.07 * st; push = -0.012 * Math.sin(ph * 6.283); }
        if (point.z === undefined) {
          const s = tipZ(point.x, point.y);
          const p = onRay(point.x, point.y + down, s === null ? WALL + 0.012 : s + 0.004);
          g.position.set(p.x + HANDLE.x * push, p.y + HANDLE.y * push, p.z + HANDLE.z * push);
        } else g.position.set(point.x + HANDLE.x * push, point.y + down + HANDLE.y * push, point.z + 0.02 + HANDLE.z * push);
        return;
      }
      swingT += dt * (busy ? 14 : 0);
      const wob = busy ? Math.sin(swingT) * 0.03 : 0;
      const lift = id === 'kakeya' || id === 'hammer' ? 0.12 : 0.02;
      g.position.set(point.x + HANDLE.x * wob, point.y + HANDLE.y * wob + (id === 'kakeya' || id === 'hammer' ? -0.02 : 0), (point.z === undefined ? WALL : point.z) + lift + HANDLE.z * wob);
      if (hit) {
        // 振る動き：くさびは横から（杭へ向かって）、ほかは手前から
        const back = hitBack(hit.t);
        if (hit.sx) { g.position.x += hit.sx * (0.05 + back); g.position.z += back * 0.35 - 0.05; }
        else g.position.z += back - (hit.t >= HIT_DELAY ? 0.05 : 0.05 * hit.t / HIT_DELAY);
      }
    },
    // 掛矢・ハンマーを振った（1回）。x, y：当てた所（渡せば、振る動きを見せる）
    strike(x, y) { swingT += 1; if (x !== undefined && !(hit && hit.sx && hit.t < HIT_DELAY)) startHit(x, y, 0); },
    // スコップ・つるはしを1回入れた：その場所に道具を入れる動きを見せる
    dig(id, point) {
      releaseLoad();
      if (flash && tools[flash.id]) tools[flash.id].visible = false;
      flash = { id, x: point.x, y: point.y, z: WALL + 0.02, t: 0, dur: 0.3, excav: false, fresh: true, burst: null, loaded: false, released: false };
    },

    setTape(y) {
      tape.visible = y !== null;
      if (y === null) return;
      tape.scale.x = TIP_B - TIP_A; tape.position.set(MID, y, WALL + 0.02);
    },

    // 土が落ちた。(x, y)：壁の上の位置、amount：落ちた量
    crumble(x, y, amount) {
      const R = Math.random;
      if (flash && flash.fresh) {
        // スコップ・つるはしで掘った：土の面まで刃を入れ、こじった時に土を出す
        const s = tipZ(x, y);
        const p = onRay(x, y, s === null ? WALL + 0.02 : s);
        flash.x = p.x; flash.y = p.y; flash.z = p.z;
        flash.excav = true; flash.dur = 0.42; flash.burst = { amount };
        return;
      }
      // どべらでそいだ
      scrapeAcc += amount; crumbAcc += amount; dustAcc += amount;
      const dir = x < MID ? 1 : -1;
      const onFlange = Math.abs(x - BAY.pileA) < BAY.flange / 2 + 0.02 || Math.abs(x - BAY.pileB) < BAY.flange / 2 + 0.02;
      if (cur.side) {
        // 溝の土：詰まった土が、かたまりで杭の間の側へこぼれ落ちる
        while (scrapeAcc > 0.05) {
          scrapeAcc -= 0.05;
          spawnClod({ x: x + dir * (0.02 + R() * 0.07), y: y + (R() - 0.5) * 0.06, z: WALL - 0.085 + R() * 0.07, vx: dir * (0.15 + R() * 0.5), vy: -0.1 + R() * 0.5, vz: 0.1 + R() * 0.45, size: 0.018 + R() * R() * 0.04, mass: 0.05, tone: 0.44 + R() * 0.12, spin: 7 });
        }
        if (dustAcc > 0.5) { dustAcc = 0; puff(x + dir * 0.08, y, WALL - 0.02, 0.12, 0.14); }
        return;
      }
      if (onFlange) {
        // フランジの泥：薄い板になってはがれ、面をすべってから落ちる。細かいかけらも少し
        while (scrapeAcc > 0.06) {
          scrapeAcc -= 0.06;
          spawnClod({ x: x + (R() - 0.5) * 0.1, y: y - 0.015 + (R() - 0.5) * 0.05, z: WALL + 0.045 + R() * 0.015, vx: (R() - 0.5) * 0.2, vy: -0.1 - R() * 0.25, vz: 0.03, size: 0.04 + R() * 0.045, flat: true, slide: 0.1 + R() * 0.16, mass: 0.045, tone: 0.5 + R() * 0.16 });
        }
        while (crumbAcc > 0.045) {
          crumbAcc -= 0.045;
          spawnClod({ x: x + (R() - 0.5) * 0.1, y: y + (R() - 0.5) * 0.04, z: WALL + 0.02 + R() * 0.02, vx: (R() - 0.5) * 0.5, vy: -0.1 + R() * 0.5, vz: 0.15 + R() * 0.4, size: 0.008 + R() * 0.012, mass: 0.015, tone: 0.44 + R() * 0.14 });
        }
        if (dustAcc > 0.7) { dustAcc = 0; puff(x, y - 0.03, WALL + 0.06, 0.1, 0.1); }
        return;
      }
      // 地山・杭ぎわの土をどべらでこすった：細かい土くれがぽろぽろ落ちる
      scrapeAcc = 0;
      const s = ground.surfaceZ(x, y);
      const p = onRay(x, y, s === null ? WALL + 0.02 : s + 0.01);
      const px = p.x; const py = p.y; const pz = p.z;
      while (crumbAcc > 0.022) {
        crumbAcc -= 0.022;
        spawnClod({ x: px + (R() - 0.5) * 0.09, y: py + (R() - 0.5) * 0.05, z: pz + R() * 0.02, vx: (R() - 0.5) * 0.5, vy: -0.1 + R() * 0.5, vz: 0.15 + R() * 0.45, size: 0.01 + R() * R() * 0.028, mass: 0.022, tone: 0.5 + R() * 0.16 });
      }
      if (dustAcc > 0.35) { dustAcc = 0; puff(px, py, pz + 0.04, 0.1, 0.12); }
    },

    showSpare(count) { spare.forEach((m, i) => { m.visible = i < count; }); },

    // いま扱っている矢板を、作業の進み具合に合わせて置く
    // fit：board.js の作業、row：段（0〜2）、length：矢板の長さ
    showFit(fit, row, length) {
      if (!held || held.userData.length !== length) { if (held) root.remove(held); held = makeBoard(length); held.userData.length = length; root.add(held); }
      held.visible = true;
      const res = fit.result();
      const p = fit.progress();
      const a0 = Math.asin(Math.min(0.95, (SWING_Z - BOARD_Z) / length));    // 片側だけ入れたとき：もう片方は手前に出ている
      const yIn = boardY(row, res.gapAbove);
      const r0 = Math.asin(Math.min(0.3, Math.max(0, yIn - (BAY.bottom + 0.16))) / length);   // …そして下がっている（斜め）
      const yHold = Math.max(boardY(row, 0.06) - 0.1, BAY.bottom + 0.22);   // 一番下の段でも、画面の中で持てる高さにする
      const xIn = TIP_A - (length - (TIP_B - TIP_A)) - 0.005;                // 左の端を、溝の奥まで入れた位置
      let lx; let lz; let ang; let roll; let y;
      if (fit.phase === 'grip') { lx = MID - length / 2; lz = HOLD_Z; ang = 0; roll = 0; y = yHold; }
      else if (fit.phase === 'tilt') { const t = p.tilt; lx = (MID - length / 2) + (xIn - (MID - length / 2)) * t; lz = HOLD_Z + (BOARD_Z - HOLD_Z) * t; ang = a0 * t; roll = r0 * t; y = yHold + (yIn - yHold) * t; }
      else if (fit.phase === 'swing') { lx = xIn; lz = BOARD_Z; ang = a0 * (1 - p.swing); roll = r0 * (1 - p.swing); y = yIn; }
      else { lx = MID + fit.offset - length / 2; lz = BOARD_Z; ang = 0; roll = 0; y = yIn; }
      if (fit.phase === 'lift' || fit.phase === 'back') { const g = fit.gaps(); y = boardY(row, g.left); roll = Math.asin((g.right - g.left) / length); }   // 左右の隙間の差だけ傾く
      // 左の端（差し込んだ側）を支点に、手前へ ang、下へ roll だけ傾ける
      const dx = Math.cos(roll) * Math.cos(ang); const dy = -Math.sin(roll); const dz = Math.cos(roll) * Math.sin(ang);
      held.rotation.set(0, -ang, -roll, 'YZX');
      held.position.set(lx + dx * length / 2, y + dy * length / 2, lz + dz * length / 2);
      heldRow = fit.phase === 'grip' || fit.phase === 'tilt' || fit.phase === 'swing' ? -1 : row; syncCover();
      return { left: lx, right: lx + length, y, z: lz };
    },
    hideFit() { if (held) held.visible = false; heldRow = -1; syncCover(); },
    // はめ終わった矢板として残す
    fixBoard(row, length, offset, gapAbove, tilt = 0) {
      const m = makeBoard(length);
      m.position.set(MID + offset, boardY(row, gapAbove - Math.abs(tilt) / 2), BOARD_Z);
      m.rotation.z = Math.asin(tilt / length);
      root.add(m); fixed.push(m);
      if (held) held.visible = false;
      fixedRows.add(row); heldRow = -1; syncCover();
    },
    // 入れた矢板とくさびを全部外す（入れ直し）
    clearBoards() {
      for (const m of fixed) root.remove(m);
      fixed.length = 0;
      for (const w of wedges) w.g.visible = false;
      for (const m of nailMeshes) root.remove(m);
      nailMeshes.length = 0;
      for (const side of ['left', 'right']) battens[side].visible = false;
      if (held) held.visible = false;
      fixedRows.clear(); heldRow = -1; syncCover();
    },

    // 矢板を持っている手（ts：矢板の上の位置 0〜1 の並び）。null で消す
    setHands(row, length, offset, ts) {
      handMarks.forEach((m, i) => {
        m.visible = !!ts && ts[i] !== undefined;
        if (m.visible) m.position.set(MID + offset - length / 2 + ts[i] * length, boardY(row) - 0.01, WALL + 0.005);
      });
    },
    // くさび。state：-1＝無し、0〜2＝叩いた回数
    setWedge(row, side, state) {
      const key = row + side;
      let w = wedges.find((k) => k.key === key);
      if (state < 0) { if (w) w.g.visible = false; return; }
      if (!w) { w = makeWedge(key, side, boardY(row) + 0.02); wedges.push(w); }
      if (!w.g.visible || state === 0) { w.g.visible = true; w.hits = 0; w.out = w.want = wedgeOut(0); w.delay = 0; placeWedge(w); }
      if (state > 0) driveWedge(w, state);
    },
    // くさびの見た目の今の形（確認用）。out：フランジの端から出ている長さ
    wedgeLook(row, side) { const w = row === 'old' ? oldWedges[side] : wedges.find((k) => k.key === row + side); return w && w.g.visible ? { out: w.out, want: w.want, hits: w.hits, loose: w.loose, x: w.g.position.x } : null; },
    hitting: () => !!hit,
    wedgePoint: (row, side) => ({ x: side === 'left' ? TIP_A + 0.03 : TIP_B - 0.03, y: boardY(row) + 0.02 }),
    // 縦桟木を当てる。row：いちばん下の矢板の段（そこまで伸ばす）
    setBatten(side, row) {
      const m = battens[side];
      const bottom = BAY.top - (row + 1) * BOARD_H + 0.012;
      m.visible = true;
      m.scale.y = battenTop - bottom;
      m.position.set(battenX(side), (battenTop + bottom) / 2, WALL - 0.002);
    },
    battenPoint: (side, y) => ({ x: battenX(side), y }),
    lapY: BAY.top + BOARD_H * 0.5,                 // 1次分の最下段の矢板に重ねて止める高さ
    addNail(side, y) {
      const m = new THREE.Mesh(nailGeo, nailMat);
      m.rotation.x = Math.PI / 2; m.position.set(battenX(side), y, WALL + 0.014);
      root.add(m); nailMeshes.push(m);
    },
    // 1次分の最下段のくさび。hits：打ち直した回数（0＝浮いている、2＝締まった）
    setOldWedge(side, hits) { driveWedge(oldWedges[side], Math.min(2, hits), hits < 2); },
    oldWedgePoint: (side) => ({ x: side === 'left' ? TIP_A + 0.03 : TIP_B - 0.03, y: BAY.top + BOARD_H * 0.55 }),

    update(dt) {
      // ---- くさび：掛矢が当たった時に、奥へ入る（少しほこりが立つ）----
      for (const w of [...wedges, oldWedges.left, oldWedges.right]) {
        if (w.out === w.want && !w.delay) continue;
        if (w.delay > 0) { w.delay -= dt; if (w.delay > 0) continue; w.delay = 0; const h = wedgeHead(w); puff(h.x, h.y, WEDGE_Z + 0.04, 0.09, 0.5); }
        if (w.looseAfter !== undefined) { w.loose = w.looseAfter; w.looseAfter = undefined; }
        const step = 1.6 * dt;
        w.out = Math.abs(w.want - w.out) <= step ? w.want : w.out + Math.sign(w.want - w.out) * step;
        placeWedge(w);
      }
      // ---- スコップを1回入れる動き ----
      if (flash) {
        const f = flash;
        f.fresh = false;
        f.t += dt;
        if (f.excav && !f.loaded && f.t >= T_IN + 0.02) burst(f);
        if (f.excav && !f.released && f.t >= T_DROP) { f.released = true; releaseLoad(); }
        if (f.t >= f.dur) {
          releaseLoad();
          if (tools[f.id] && !(cur.held && cur.id === f.id)) tools[f.id].visible = false;
          flash = null;
        } else if (!cur.held) poseFlash(dt);
      }

      // ---- 見せている土の量を、本当の量へ寄せる ----
      if (chasing.size) {
        for (const id of chasing) {
          const s = shown.get(id); const want = soil.amount(id);
          if (s.hold > 0) { s.hold -= dt; continue; }
          const before = s.a;
          const step = 7 * dt;
          s.a = Math.abs(want - s.a) <= step ? want : s.a + Math.sign(want - s.a) * step;
          if (s.a === want) chasing.delete(id);
          if (gIndex.has(id)) { groundDirty = true; ground.wetCell(gIndex.get(id), s.a < before ? 1 : 0.7); } else { pileDirty = true; if (s.a < before) pWet[pIndex.get(id)] = 1; }
        }
      }
      // 掘りたての湿った色は、時間がたつと乾いて薄くなる（色は、ときどき塗り直す）
      colorTimer -= dt;
      if (colorTimer <= 0) {
        colorTimer = 0.25;
        if (ground.isDrying()) { ground.dry(0.25); groundDirty = true; }
        for (let i = 0; i < pWet.length; i++) if (pWet[i] > 0) { pWet[i] = Math.max(0, pWet[i] - 0.25 / 10); pileDirty = true; }
      }
      if (groundDirty) { groundDirty = false; ground.rebuild(); }
      if (pileDirty) { pileDirty = false; pileSoil.rebuild(); }

      // ---- 落ちる土くれ ----
      for (let i = 0; i < CLODS; i++) {
        const c = clods[i];
        if (c.s !== 1) continue;
        if (c.wait > 0) { c.wait -= dt; if (c.wait <= 0) putClod(i); continue; }
        if (c.slide > 0) {             // はがれた板：しばらくは面にそってずり落ちる
          c.slide -= dt; c.vy -= 3.2 * dt; c.rx += c.wx * dt * 0.25;
          if (c.slide <= 0) { c.vz += 0.2 + Math.random() * 0.4; c.vx += (Math.random() - 0.5) * 0.3; }
        } else {
          c.vy -= G * dt;
          c.rx += c.wx * dt; c.ry += c.wy * dt; c.rz += c.wz * dt;
        }
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        const half = (c.flat ? c.sz : Math.min(c.sx, c.sy, c.sz)) * 0.4;
        const floor = floorAt(c.x, c.z) + half;
        if (c.y <= floor && c.vy < 0) {
          c.y = floor;
          if (!c.hit && c.vy < -1.1) {
            // 掘削底で1回はねる
            c.hit = 1; c.vy *= -(0.16 + Math.random() * 0.14); c.vx = c.vx * 0.45 + (Math.random() - 0.5) * 0.25; c.vz = c.vz * 0.4 + (Math.random() - 0.3) * 0.2;
            c.wx *= 0.5; c.wy *= 0.5; c.wz *= 0.5;
            if (c.sx > 0.045 && Math.random() < 0.5) puff(c.x, c.y + 0.02, c.z, 0.1, 0.1);
          } else {
            // 止まる。薄い板は寝かせる。たまった分だけ、山が育つ
            c.s = 2;
            if (c.flat) { c.rx = Math.PI / 2 + (Math.random() - 0.5) * 0.3; c.rz = (Math.random() - 0.5) * 0.3; }
            addHeap(c.x, c.mass);
          }
        }
        putClod(i);
      }
      if (clodMoved) { clodMoved = false; clodMesh.instanceMatrix.needsUpdate = true; }

      // ---- たまった土の山 ----
      heapTimer -= dt;
      if (heapDirty && heapTimer <= 0) { heapDirty = false; heapTimer = 0.12; heap.rebuild(); }

      // ---- 土ぼこり ----
      if (dustMesh.visible) {
        let alive = false;
        for (let i = 0; i < PUFFS; i++) {
          const p = puffs[i];
          let r = 0; let a = 0;
          if (p.life > 0) {
            p.age += dt;
            if (p.age >= p.life) p.life = 0;
            else {
              alive = true;
              const s = p.age / p.life;
              p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
              r = lerp(p.r0, p.r1, 1 - (1 - s) * (1 - s)); a = p.a * Math.min(1, s * 7) * (1 - s) * (1 - s);
            }
          }
          for (let v = 0; v < 4; v++) {
            const sx = v === 0 || v === 3 ? -r : r; const sy = v < 2 ? -r : r;
            const k = (i * 4 + v) * 3;
            dPos[k] = p.x + camRight.x * sx + camUp.x * sy; dPos[k + 1] = p.y + camRight.y * sx + camUp.y * sy; dPos[k + 2] = p.z + camRight.z * sx + camUp.z * sy;
            dCol[(i * 4 + v) * 4 + 3] = a;
          }
        }
        dGeo.attributes.position.needsUpdate = true; dGeo.attributes.color.needsUpdate = true;
        if (!alive) dustMesh.visible = false;
      }
    },
    constants: { TIP_A, TIP_B, MID, WALL, HOLD_Z },
  };
  return view;
}
