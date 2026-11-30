// 作業場所（3番と4番の杭の間）の、動く物の見た目。土、矢板、くさび、手に持つ道具、落ちる土くれ。
// 判断は soil.js / board.js がする。ここは形と位置だけ。

import * as THREE from '../vendor/three.module.min.js';
import { BAY, rectOf } from './soil.js';
import { BOARD_H } from './board.js';
import { plankTexture } from './site.js';
import { soilTexture } from './textures.js';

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

// 土の塊の形。箱を細かく割って、手前の面と角を不ぞろいに動かす（同じ位置の点は同じだけ動くので、すき間は開かない）
function lumpGeometry(w, h, seed) {
  const geo = new THREE.BoxGeometry(w, h, 1, 3, 3, 2);
  const pos = geo.attributes.position;
  const rnd = (x, y, z, k) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19 + k * 53.3) * 43758.5453; return v - Math.floor(v) - 0.5; };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); const y = pos.getY(i); const z = pos.getZ(i);
    const kx = Math.round(x / w * 6); const ky = Math.round(y / h * 6); const kz = Math.round(z * 4);
    const front = z > 0.49;
    const edge = Math.abs(x) > w * 0.49 || Math.abs(y) > h * 0.49;
    pos.setXYZ(i,
      x + rnd(kx, ky, kz, 1) * w * (edge ? 0.16 : 0.1),
      y + rnd(kx, ky, kz, 2) * h * (edge ? 0.22 : 0.12),
      front ? z - (edge ? 0.22 + rnd(kx, ky, kz, 3) * 0.2 : rnd(kx, ky, kz, 3) * 0.28) : z);
  }
  geo.computeVertexNormals();
  return geo;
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

export function createWorkView(soil, toolModels = new Map()) {
  const root = new THREE.Group();
  const plank = lambert(0xffffff, { map: plankTexture() });
  const wood = lambert(0xd0aa6c);
  const soilMap = soilTexture(1);
  const SOIL = { pf: lambert(0xb7a184, { map: soilMap, flatShading: true }), pg: lambert(0xa48d70, { map: soilMap, flatShading: true }), b: lambert(0xdcc7a6, { map: soilMap, flatShading: true }), f: lambert(0xead8b8, { map: soilMap, flatShading: true }) };

  // ---- 土 ----
  const zones = new Map();
  for (const id of soil.ids()) {
    const r = rectOf(id);
    const w = r.x1 - r.x0; const h = r.y1 - r.y0;
    const kind = id[0] === 'p' ? (id.includes(':face:') ? 'pf' : 'pg') : id[0];
    const mesh = new THREE.Mesh(lumpGeometry(w * 1.1, h * 1.14, zones.size + 1), SOIL[kind]);
    mesh.castShadow = kind === 'b';
    mesh.receiveShadow = true;
    root.add(mesh);
    zones.set(id, { mesh, kind, cx: (r.x0 + r.x1) / 2, cy: (r.y0 + r.y1) / 2 });
  }
  function setZone(id) {
    const z = zones.get(id); const a = Math.min(1.3, soil.amount(id));
    const m = z.mesh;
    m.visible = a > 0.03;
    if (!m.visible) return;
    let depth; let back;
    if (z.kind === 'pf') { depth = 0.012 + 0.055 * a; back = WALL - 0.004; }           // フランジの表面に張り付いた土
    else if (z.kind === 'pg') { depth = 0.04 + 0.085 * a; back = WALL - 0.1; }         // 溝に詰まった土
    else if (z.kind === 'b') { depth = 0.05 + 0.3 * a; back = WALL - 0.1; }            // 杭ぎわに残った土
    else { depth = 0.015 + 0.34 * a; back = WALL - 0.1; }                              // まだ掘っていない地山
    m.scale.z = depth;
    m.position.set(z.cx, z.cy, back + depth / 2);
  }
  for (const id of zones.keys()) setZone(id);

  // ---- 矢板 ----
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
  const wedgeGeo = new THREE.BoxGeometry(0.05, 0.13, 0.05);
  const wedges = [];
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
    const m = new THREE.Mesh(wedgeGeo, wood); m.castShadow = true; root.add(m); oldWedges[side] = m;
    m.position.set(side === 'left' ? TIP_A + 0.03 : TIP_B - 0.03, BAY.top + BOARD_H * 0.55, WALL + 0.035 - 2 * 0.022);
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
  const quat = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  let swingT = 0;
  let flash = null;
  // 巻き尺のテープ
  const tape = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 0.004), lambert(0xf2c21a));
  tape.visible = false; root.add(tape);

  // ---- 落ちる土くれ ----
  const crumbs = [];
  const crumbGeo = new THREE.BoxGeometry(0.03, 0.03, 0.03);
  for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(crumbGeo, SOIL.b); m.visible = false; root.add(m); crumbs.push({ m, vx: 0, vy: 0, vz: 0, life: 0 }); }
  let crumbNext = 0;

  const view = {
    root,
    syncSoil() { for (const id of soil.consumeChanged()) setZone(id); },

    // 手に持つ道具を、壁の (x, y) に当てて見せる。point が null なら隠す。busy＝使っている最中
    setTool(id, point, busy, dt) {
      if (flash) { flash.t -= dt; if (flash.t <= 0) flash = null; }
      if (flash && !point) { id = flash.id; point = flash.point; busy = true; }
      for (const [k, g] of Object.entries(tools)) g.visible = k === id && !!point;
      if (!tools[id] || !point) return;
      const g = tools[id];
      swingT += dt * (busy ? 14 : 0);
      const wob = busy ? Math.sin(swingT) * 0.03 : 0;
      HANDLE.set(GRIP.x - point.x, GRIP.y - point.y, GRIP.z - WALL).normalize();
      quat.setFromUnitVectors(UP, HANDLE);
      g.quaternion.copy(quat);
      const lift = id === 'kakeya' || id === 'hammer' ? 0.12 : 0.02;
      g.position.set(point.x + HANDLE.x * wob, point.y + HANDLE.y * wob + (id === 'kakeya' || id === 'hammer' ? -0.02 : 0), (point.z === undefined ? WALL : point.z) + lift + HANDLE.z * wob);
    },
    // 掛矢・ハンマーを振った（1回）
    strike() { swingT += 1; },
    // スコップ・つるはしを1回入れた：その場所に道具を少しの間見せる
    dig(id, point) { flash = { id, point, t: 0.28 }; },

    setTape(y) {
      tape.visible = y !== null;
      if (y === null) return;
      tape.scale.x = TIP_B - TIP_A; tape.position.set(MID, y, WALL + 0.02);
    },

    crumble(x, y, amount) {
      const n = Math.min(3, Math.ceil(amount * 30));
      for (let i = 0; i < n; i++) {
        const c = crumbs[crumbNext]; crumbNext = (crumbNext + 1) % crumbs.length;
        c.m.visible = true; c.m.position.set(x + (Math.random() - 0.5) * 0.08, y + (Math.random() - 0.5) * 0.05, WALL + 0.06 + Math.random() * 0.1);
        c.vx = (Math.random() - 0.5) * 0.5; c.vy = 0.3 * Math.random(); c.vz = 0.3 + Math.random() * 0.5; c.life = 1.2;
      }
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
      return { left: lx, right: lx + length, y, z: lz };
    },
    hideFit() { if (held) held.visible = false; },
    // はめ終わった矢板として残す
    fixBoard(row, length, offset, gapAbove, tilt = 0) {
      const m = makeBoard(length);
      m.position.set(MID + offset, boardY(row, gapAbove - Math.abs(tilt) / 2), BOARD_Z);
      m.rotation.z = Math.asin(tilt / length);
      root.add(m); fixed.push(m);
      if (held) held.visible = false;
    },
    // 入れた矢板とくさびを全部外す（入れ直し）
    clearBoards() {
      for (const m of fixed) root.remove(m);
      fixed.length = 0;
      for (const w of wedges) w.m.visible = false;
      for (const m of nailMeshes) root.remove(m);
      nailMeshes.length = 0;
      for (const side of ['left', 'right']) battens[side].visible = false;
      if (held) held.visible = false;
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
      if (state < 0) { if (w) w.m.visible = false; return; }
      if (!w) { w = { key, m: new THREE.Mesh(wedgeGeo, wood) }; w.m.castShadow = true; root.add(w.m); wedges.push(w); }
      w.m.visible = true;
      const x = side === 'left' ? TIP_A + 0.03 : TIP_B - 0.03;
      w.m.position.set(x, boardY(row) + 0.02, WALL + 0.035 - state * 0.022);
    },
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
    setOldWedge(side, hits) { oldWedges[side].position.z = WALL + 0.035 - Math.min(2, hits) * 0.022 + (hits < 2 ? 0.03 : 0); },
    oldWedgePoint: (side) => ({ x: side === 'left' ? TIP_A + 0.03 : TIP_B - 0.03, y: BAY.top + BOARD_H * 0.55 }),

    update(dt) {
      for (const c of crumbs) {
        if (c.life <= 0) continue;
        c.life -= dt; c.vy -= 5.5 * dt;
        c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt;
        if (c.life <= 0 || c.m.position.y < BAY.bottom + 0.02) { c.life = 0; c.m.visible = false; }
      }
    },
    constants: { TIP_A, TIP_B, MID, WALL, HOLD_Z },
  };
  return view;
}
