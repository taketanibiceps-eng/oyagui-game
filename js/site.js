// 現場の動かない物（地面、掘削、土留め壁、詰所、倉庫、仮囲い など）を組み立てる。
// 配置は world.js の数字に合わせる。

import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { SITE, PIT, RAMP, STAIR, LANDING, BLOCKS, SAFE_PATH, BARRIERS, CAR_ROUTE, STOP_MARKS, TOOL_SPOT, WALE, HOE } from './world.js';
import { BAY } from './soil.js';
import { BOARD_H } from './board.js';
import { soilTexture, gravelTexture, asphaltTexture, labelPlane } from './textures.js';

const FONT = '"Yu Gothic UI","Hiragino Sans","Noto Sans JP",sans-serif';

function canvasTexture(w, h, draw, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

function seeded(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// 横矢板（木の板を横に並べた模様）。1枚の高さが絵の1/4
export function plankTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const rnd = seeded(11);
    for (let i = 0; i < 4; i++) {
      const y = i * h / 4;
      const tone = 150 + Math.floor(rnd() * 30);
      ctx.fillStyle = 'rgb(' + (tone + 28) + ',' + (tone - 4) + ',' + (tone - 52) + ')';
      ctx.fillRect(0, y, w, h / 4);
      ctx.strokeStyle = 'rgba(70,45,20,0.28)'; ctx.lineWidth = 1;
      for (let k = 0; k < 9; k++) { const yy = y + 4 + rnd() * (h / 4 - 8); ctx.beginPath(); ctx.moveTo(0, yy); ctx.bezierCurveTo(w * 0.3, yy + rnd() * 6 - 3, w * 0.7, yy + rnd() * 6 - 3, w, yy); ctx.stroke(); }
      ctx.fillStyle = 'rgba(40,25,10,0.75)'; ctx.fillRect(0, y, w, 3);
    }
  });
}

function steelTexture() {
  return canvasTexture(128, 256, (ctx, w, h) => {
    const rnd = seeded(5);
    ctx.fillStyle = '#6a4636'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { ctx.fillStyle = 'rgba(' + (60 + rnd() * 80) + ',' + (30 + rnd() * 40) + ',' + (20 + rnd() * 20) + ',0.35)'; ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 9); }
  });
}

function corrugated(color) {
  return canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x, 0, 5, h); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x + 8, 0, 4, h); }
  });
}

function numberPlate(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#c0392b'; ctx.font = 'bold 96px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: tex }));
}

// 同じ材料の物をまとめて、描く回数を減らす。userData.keep の付いた物はそのまま残す
function mergeStatic(group) {
  group.updateMatrixWorld(true);
  const out = new THREE.Group();
  const buckets = new Map();
  for (const child of [...group.children]) {
    if (child.userData.keep) { out.add(child); continue; }
    child.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const shape = Object.keys(geo.attributes).sort().map((k) => k + geo.attributes[k].itemSize).join(',') + (geo.index ? '|i' : '|n');
      const key = o.material.uuid + '|' + shape + '|' + (o.castShadow ? 'c' : 'n');
      if (!buckets.has(key)) buckets.set(key, { material: o.material, list: [], cast: o.castShadow });
      buckets.get(key).list.push(geo);
    });
  }
  for (const { material, list, cast } of buckets.values()) {
    const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true; mesh.castShadow = cast;
    out.add(mesh);
  }
  return out;
}

// props：場内の物の模型（名前 → 模型）。無い物は、箱で組んだ仮の形にする
export function buildSite(props = new Map()) {
  const g = new THREE.Group();
  // 模型を、その場所に置く（影を落とす。まとめずに、そのまま残す）
  const put = (name, x, z, ry = 0) => {
    if (!props.has(name)) return false;
    const m = props.get(name).clone(true);
    m.position.set(x, 0, z); m.rotation.y = ry;
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    m.userData.keep = true;
    g.add(m);
    return m;
  };
  const blockOf = (id) => { const b = BLOCKS.find((k) => k.id === id); return { ...b, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2 }; };
  const M = {
    soil: new THREE.MeshLambertMaterial({ map: soilTexture(1) }),
    pitSoil: new THREE.MeshLambertMaterial({ map: soilTexture(1), color: 0xb9a48c }),
    face: new THREE.MeshLambertMaterial({ map: soilTexture(1), color: 0x9c8468 }),
    plank: new THREE.MeshLambertMaterial({ map: plankTexture() }),
    wood: new THREE.MeshLambertMaterial({ color: 0xc9a46a }),
    steel: new THREE.MeshLambertMaterial({ map: steelTexture() }),
    office: new THREE.MeshLambertMaterial({ color: 0xe9e6dc }),
    car: new THREE.MeshLambertMaterial({ color: 0xf2f2ee }),
    tire: new THREE.MeshLambertMaterial({ color: 0x1d1e21 }),
    roof: new THREE.MeshLambertMaterial({ color: 0x8b949c }),
    glass: new THREE.MeshLambertMaterial({ color: 0x8fb4cf }),
    door: new THREE.MeshLambertMaterial({ color: 0x5b6672 }),
    store: new THREE.MeshLambertMaterial({ map: corrugated('#2f6b4f') }),
    shelf: new THREE.MeshLambertMaterial({ color: 0x8a8f96 }),
    fence: new THREE.MeshLambertMaterial({ color: 0xf2f2ee }),
    fenceBase: new THREE.MeshLambertMaterial({ color: 0x9aa0a6 }),
    panel: new THREE.MeshLambertMaterial({ color: 0xd9d4c4 }),
    tank: new THREE.MeshLambertMaterial({ color: 0x2f6fa8 }),
    cone: new THREE.MeshLambertMaterial({ color: 0xe2572b }),
    yellow: new THREE.MeshLambertMaterial({ color: 0xf2c21a }),
  };
  const box = (w, h, d, mat, x, y, z, cast = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = cast;
    g.add(m);
    return m;
  };
  // 上を向いた面（地面）。模様は4mで1回くり返す
  const flat = (x0, x1, z0, z1, y, mat, every = 4) => {
    const w = x1 - x0; const d = z1 - z0;
    const geo = new THREE.PlaneGeometry(w, d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * w) / every, (z0 + uv.getY(i) * d) / every);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    g.add(m);
    return m;
  };

  // ---- 地面（掘削とスロープの所を抜く）----
  const FAR = 60;
  flat(-FAR, RAMP.x0, -FAR, FAR, 0, M.soil);
  flat(RAMP.x0, PIT.x0, -FAR, RAMP.z0, 0, M.soil);
  flat(RAMP.x0, PIT.x0, RAMP.z1, FAR, 0, M.soil);
  flat(PIT.x0, PIT.x1, -FAR, PIT.z0, 0, M.soil);
  flat(PIT.x0, PIT.x1, PIT.z1, FAR, 0, M.soil);
  flat(PIT.x1, FAR, -FAR, FAR, 0, M.soil);
  flat(PIT.x0, PIT.x1, PIT.z0, PIT.z1, -PIT.depth, M.pitSoil, 3);

  // ---- スロープ（斜めの面と、両わきの土の壁）----
  {
    const len = RAMP.x1 - RAMP.x0; const wid = RAMP.z1 - RAMP.z0;
    const v = [
      RAMP.x0, 0, RAMP.z0, RAMP.x0, 0, RAMP.z1, RAMP.x1, -PIT.depth, RAMP.z1,
      RAMP.x0, 0, RAMP.z0, RAMP.x1, -PIT.depth, RAMP.z1, RAMP.x1, -PIT.depth, RAMP.z0,
    ];
    const uv = [0, 0, 0, wid / 3, len / 3, wid / 3, 0, 0, len / 3, wid / 3, len / 3, 0];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, M.pitSoil));
    for (const [z, flip] of [[RAMP.z0, false], [RAMP.z1, true]]) {
      const a = [RAMP.x0, 0, z]; const b = [RAMP.x1, 0, z]; const c = [RAMP.x1, -PIT.depth, z];
      const tri = flip ? [...a, ...c, ...b] : [...a, ...b, ...c];
      const side = new THREE.BufferGeometry();
      side.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
      side.setAttribute('uv', new THREE.Float32BufferAttribute(flip ? [0, 1, 2.6, 0.2, 2.6, 1] : [0, 1, 2.6, 1, 2.6, 0.2], 2));
      side.computeVertexNormals();
      g.add(new THREE.Mesh(side, M.face));
    }
  }

  // ---- 土留め壁（親杭と横矢板）----
  const PILE_TOP = 0.35; const PILE_H = PIT.depth + PILE_TOP + 0.2;
  const pileY = PILE_TOP - PILE_H / 2;
  // 杭1本。dir：掘削の側を向く向き（'n'＝北の壁なので南向き、など）
  const pile = (x, z, wall) => {
    const along = wall === 'n' || wall === 's';     // 壁が x 方向にのびる
    const out = wall === 'n' || wall === 'w' ? 1 : -1;   // 掘削の側（北・西の壁は ＋ の向き）
    const f = (w, d, off) => {
      const m = along ? box(w, PILE_H, d, M.steel, x, pileY, z + off * out, true) : box(d, PILE_H, w, M.steel, x + off * out, pileY, z, true);
      return m;
    };
    f(BAY.flange, 0.016, 0.142);     // 掘削側のフランジ
    f(0.012, 0.27, 0);               // ウェブ
    f(BAY.flange, 0.016, -0.142);    // 地山側のフランジ
  };
  // 杭と杭の間の横矢板（まとめて1枚の板として描く）。y0 から上を張る
  const lagging = (a, b, fixed, wall, y0 = -PIT.depth) => {
    const along = wall === 'n' || wall === 's';
    const out = wall === 'n' || wall === 'w' ? 1 : -1;
    const len = Math.abs(b - a) - 0.02; const h = 0.12 - y0; const mid = (a + b) / 2;
    const geo = new THREE.BoxGeometry(along ? len : 0.06, h, along ? 0.06 : len);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len / 1.2), uv.getY(i) * (h / (BOARD_H * 4)));
    const m = new THREE.Mesh(geo, M.plank);
    if (along) m.position.set(mid, y0 + h / 2, fixed + 0.1 * out); else m.position.set(fixed + 0.1 * out, y0 + h / 2, mid);
    g.add(m);
  };
  const STEP = 1.5;
  const wallN = PIT.z0; const wallS = PIT.z1; const wallW = PIT.x0; const wallE = PIT.x1;   // 杭の中心。掘削側のフランジの面は、そこから0.15m内側
  const xs = []; for (let x = PIT.x0 + 0.5; x <= PIT.x1 - 0.4; x += STEP) xs.push(x);
  const zs = []; for (let z = PIT.z0 + 0.75; z <= PIT.z1 - 0.4; z += STEP) zs.push(z);
  xs.forEach((x, i) => {
    pile(x, wallN, 'n'); pile(x, wallS, 's');
    if (i >= 1) { const plate = numberPlate(String(i)); plate.position.set(x, -0.13, wallN + 0.152); plate.userData.keep = true; g.add(plate); }
    if (i > 0) {
      const isBay = Math.abs(xs[i - 1] - BAY.pileA) < 0.01;
      lagging(xs[i - 1], x, wallN, 'n', isBay ? BAY.top : -PIT.depth);
      lagging(xs[i - 1], x, wallS, 's');
    }
  });
  lagging(PIT.x0 - 0.2, xs[0], wallN, 'n'); lagging(xs[xs.length - 1], PIT.x1 + 0.2, wallN, 'n');
  lagging(PIT.x0 - 0.2, xs[0], wallS, 's'); lagging(xs[xs.length - 1], PIT.x1 + 0.2, wallS, 's');
  zs.forEach((z, i) => {
    pile(wallE, z, 'e');
    const inMouth = z > RAMP.z0 - 0.3 && z < RAMP.z1 + 0.3;
    if (!inMouth) pile(wallW, z, 'w');
    if (i > 0) {
      lagging(zs[i - 1], z, wallE, 'e');
      const a = zs[i - 1]; const b = z;
      if (b <= RAMP.z0 + 0.01 || a >= RAMP.z1 - 0.01) lagging(a, b, wallW, 'w');
      else { if (a < RAMP.z0 - 0.05) lagging(a, RAMP.z0, wallW, 'w'); if (b > RAMP.z1 + 0.05) lagging(RAMP.z1, b, wallW, 'w'); }
    }
  });
  lagging(PIT.z0 - 0.2, zs[0], wallE, 'e'); lagging(zs[zs.length - 1], PIT.z1 + 0.2, wallE, 'e');
  lagging(PIT.z0 - 0.2, zs[0], wallW, 'w'); lagging(zs[zs.length - 1], PIT.z1 + 0.2, wallW, 'w');
  // 作業する杭の間：まだ矢板の入っていない所の、素掘りの面
  {
    const w = BAY.pileB - BAY.pileA; const h = BAY.top - BAY.bottom;
    const geo = new THREE.PlaneGeometry(w, h);
    const m = new THREE.Mesh(geo, M.face);
    m.position.set((BAY.pileA + BAY.pileB) / 2, (BAY.top + BAY.bottom) / 2, BAY.wallZ - 0.1);
    g.add(m);
  }

  // ---- 掘削の中：腹起し・火打ち・アンカー頭部、釜場と排水溝、残土の山、クローラの跡 ----
  {
    const lease = new THREE.MeshLambertMaterial({ color: 0x8a4a34 });                         // 山留め材（赤茶のさび止め）
    const plateMat = new THREE.MeshLambertMaterial({ color: 0x8a4a34, side: THREE.DoubleSide });
    const dark = new THREE.MeshLambertMaterial({ color: 0x3b3f45 });
    const WY = WALE.y; const WH = WALE.size;
    const n = PIT.z0 + WALE.face; const s2 = PIT.z1 - WALE.face; const w = PIT.x0 + WALE.face; const e = PIT.x1 - WALE.face;   // 杭のフランジの面
    // H形鋼を横に寝かせる（フランジが立ち、ウェブが水平）。along：のびる向き、a〜b：その範囲、fixed：中心の線
    const hbeam = (along, a, b, fixed, size = WH, y = WY) => {
      const len = b - a; const mid = (a + b) / 2;
      for (const off of [-size / 2 + 0.008, size / 2 - 0.008]) {
        if (along === 'x') box(len, size, 0.016, lease, mid, y, fixed + off, true); else box(0.016, size, len, lease, fixed + off, y, mid, true);
      }
      if (along === 'x') box(len, 0.012, size - 0.03, lease, mid, y, fixed, true); else box(size - 0.03, 0.012, len, lease, fixed, y, mid, true);
    };
    hbeam('x', w, e, n + WH / 2);                                    // 北
    hbeam('x', w, e, s2 - WH / 2);                                   // 南
    hbeam('z', n + WH, s2 - WH, e - WH / 2);                         // 東
    hbeam('z', n + WH, RAMP.z0 - 0.5, w + WH / 2);                   // 西（のり面の口は開ける）
    hbeam('z', RAMP.z1 + 0.5, s2 - WH, w + WH / 2);
    // 腹起しを受けるブラケット（杭ごとに、三角の板）
    const bracket = (x, z, wall) => {
      const out = wall === 'n' || wall === 'w' ? 1 : -1;
      const top = WY - WH / 2; const d = WH * 0.95; const h = 0.32;
      const along = wall === 'n' || wall === 's';
      const v = along
        ? [x, top, z, x, top - h, z, x, top, z + d * out]
        : [x, top, z, x, top - h, z, x + d * out, top, z];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, plateMat); m.castShadow = true; g.add(m);
      if (along) box(0.16, 0.012, d, lease, x, top - 0.006, z + d / 2 * out); else box(d, 0.012, 0.16, lease, x + d / 2 * out, top - 0.006, z);
    };
    for (const x of xs) { bracket(x, n, 'n'); bracket(x, s2, 's'); }
    for (const z of zs) { bracket(e, z, 'e'); if (z < RAMP.z0 - 0.5 || z > RAMP.z1 + 0.5) bracket(w, z, 'w'); }
    // 火打ち（四隅を斜めにつなぐ）
    const brace = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const m = box(len, 0.2, 0.2, lease, (x0 + x1) / 2, WY, (z0 + z1) / 2, true);
      m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    };
    const L = 2.0;
    brace(w + L, n + WH, w + WH, n + L); brace(e - L, n + WH, e - WH, n + L);
    brace(w + L, s2 - WH, w + WH, s2 - L); brace(e - L, s2 - WH, e - WH, s2 - L);
    // アンカーの頭（腹起しの内側の面に、3mおきに。台座と、頭の金物）
    const anchor = (x, z, wall) => {
      const along = wall === 'n' || wall === 's';
      const out = wall === 'n' || wall === 'w' ? 1 : -1;
      const at = (d) => (along ? [x, WY, z + d * out] : [x + d * out, WY, z]);
      const seat = at(WH + 0.04); const head = at(WH + 0.13); const cap = at(WH + 0.22);
      if (along) box(0.3, 0.26, 0.08, dark, ...seat, true); else box(0.08, 0.26, 0.3, dark, ...seat, true);
      for (const [p, r, l, mat] of [[head, 0.075, 0.1, M.shelf], [cap, 0.03, 0.1, M.yellow]]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 12), mat);
        if (along) c.rotation.x = Math.PI / 2; else c.rotation.z = Math.PI / 2;
        c.position.set(...p); c.castShadow = true; g.add(c);
      }
    };
    for (let i = 0; i + 1 < xs.length; i += 2) { const x = (xs[i] + xs[i + 1]) / 2; anchor(x, n, 'n'); if (x < STAIR.x0 - 0.5) anchor(x, s2, 's'); }
    for (let i = 0; i + 1 < zs.length; i += 2) { const z = (zs[i] + zs[i + 1]) / 2; anchor(e, z, 'e'); if (z < RAMP.z0 - 0.6 || z > RAMP.z1 + 0.6) anchor(w, z, 'w'); }

    const floor = -PIT.depth;
    const decal = (x0, x1, z0, z1, mat, y = 0.004) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, floor + y, (z0 + z1) / 2); g.add(m); return m; };
    // 排水溝（南と西の壁ぎわの、浅い素掘りの溝）→ 釜場へ
    const wet = new THREE.MeshLambertMaterial({ color: 0x5e4f3c });
    const sump = BLOCKS.find((b) => b.id === 'sump');
    decal(sump.x1, STAIR.x0 - 0.3, PIT.z1 - 0.62, PIT.z1 - 0.42, wet);
    decal(PIT.x0 + 0.42, PIT.x0 + 0.62, RAMP.z1 + 0.6, sump.z0, wet);
    // 釜場：水のたまった穴、まわりの土のう、ポンプを入れる管
    const sx = (sump.x0 + sump.x1) / 2; const sz = (sump.z0 + sump.z1) / 2;
    decal(sump.x0 + 0.1, sump.x1 - 0.1, sump.z0 + 0.1, sump.z1 - 0.1, new THREE.MeshLambertMaterial({ color: 0x2f3b40 }), 0.006);
    const bagMat = new THREE.MeshLambertMaterial({ color: 0xcfc6ad });
    const bag = (x, y, z, ry) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), bagMat); b.scale.set(0.46, 0.15, 0.28); b.rotation.y = ry; b.position.set(x, floor + y, z); b.castShadow = true; g.add(b); };
    for (let k = 0; k < 3; k++) { bag(sump.x0 + 0.15 + k * 0.32, 0.07, sump.z0 + 0.02, 0); bag(sump.x1 - 0.02, 0.07, sump.z0 + 0.2 + k * 0.3, Math.PI / 2); }
    for (let k = 0; k < 2; k++) { bag(sump.x0 + 0.31 + k * 0.32, 0.2, sump.z0 + 0.03, 0); bag(sump.x1 - 0.03, 0.2, sump.z0 + 0.35 + k * 0.3, Math.PI / 2); }
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.45, 16, 1, true), new THREE.MeshLambertMaterial({ color: 0x24272b, side: THREE.DoubleSide }));
    pipe.position.set(sx, floor + 0.22, sz); pipe.castShadow = true; g.add(pipe);
    // 残土の山（重機が掘った土）
    const heap = BLOCKS.find((b) => b.id === 'heap');
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.face);
    mound.scale.set((heap.x1 - heap.x0) / 2 + 0.15, 0.85, (heap.z1 - heap.z0) / 2 + 0.15);
    mound.position.set((heap.x0 + heap.x1) / 2, floor, (heap.z0 + heap.z1) / 2); mound.castShadow = true; g.add(mound);
    // 重機のクローラの跡（のり面の口 → 重機）
    const track = new THREE.MeshLambertMaterial({ color: 0x6b5a46, transparent: true, opacity: 0.6 });
    for (const dz of [-0.62, 0.62]) decal(PIT.x0 + 0.1, HOE.x - 1.0, (RAMP.z0 + RAMP.z1) / 2 + dz - 0.19, (RAMP.z0 + RAMP.z1) / 2 + dz + 0.19, track);
  }

  // ---- 詰所 ----
  {
    const b = BLOCKS.find((k) => k.id === 'office');
    const cx = (b.x0 + b.x1) / 2; const cz = (b.z0 + b.z1) / 2; const w = b.x1 - b.x0; const d = b.z1 - b.z0;
    const model = put('Office', cx, cz);
    if (!model) {
      box(w, 2.5, d, M.office, cx, 1.25, cz, true);
      box(w + 0.3, 0.12, d + 0.3, M.roof, cx, 2.56, cz, true);
      box(0.9, 1.9, 0.06, M.door, cx + 1.4, 0.95, b.z1 + 0.03);
      box(1.6, 0.9, 0.06, M.glass, cx - 0.9, 1.5, b.z1 + 0.03);
    }
    const sign = labelPlane('詰所', model ? { width: 0.86, height: 0.27, bg: '#ffffff', fg: '#14254a' } : { width: 1.2, height: 0.42, bg: '#14254a', fg: '#ffffff' });
    if (model) sign.position.set(cx - 0.1, 1.9, b.z1 + 0.035); else sign.position.set(cx - 0.9, 2.2, b.z1 + 0.04);
    sign.userData.keep = true; g.add(sign);
  }

  // ---- 車（装備と腰道具を積んである）。バンの模型があれば main.js が置く（バックドアを動かすため）。無ければ、箱で組む ----
  if (!props.has('Van')) {
    const c = BLOCKS.find((k) => k.id === 'car');
    const cx = (c.x0 + c.x1) / 2; const cz = (c.z0 + c.z1) / 2;
    box(4.1, 0.85, 1.7, M.car, cx, 0.72, cz, true);                 // 車体の下半分
    box(3.3, 0.75, 1.62, M.car, cx - 0.3, 1.5, cz, true);           // 上半分
    box(0.06, 0.5, 1.4, M.glass, cx - 1.96, 1.52, cz);              // 後ろの窓
    box(0.9, 0.5, 0.04, M.glass, cx + 0.75, 1.52, c.z1 + 0.0);      // 横の窓
    box(1.3, 1.25, 0.05, M.door, cx - 0.75, 1.05, c.z1 - 0.06);     // 開いた戸口（中が暗く見える）
    box(1.3, 0.06, 0.5, M.shelf, cx - 0.75, 0.55, c.z1 + 0.2);      // 荷台の端（装備を並べてある）
    for (const [dx, col] of [[-1.15, 0xf2c21a], [-0.85, 0x2f6fa8], [-0.55, 0xf4f4f0], [-0.3, 0xe2572b]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.26), new THREE.MeshLambertMaterial({ color: col }));
      m.position.set(cx + dx, 0.66, c.z1 + 0.22); m.userData.keep = true; g.add(m);
    }
    for (const dx of [-1.35, 1.3]) for (const dz of [-0.82, 0.82]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16), M.tire);
      wheel.rotation.x = Math.PI / 2; wheel.position.set(cx + dx, 0.32, cz + dz); wheel.castShadow = true; g.add(wheel);
    }
  }

  // ---- 倉庫（北側が開いたコンテナ。中に棚）----
  {
    const b = BLOCKS.find((k) => k.id === 'store');
    const cx = (b.x0 + b.x1) / 2; const w = b.x1 - b.x0; const d = b.z1 - b.z0;
    box(w, 2.4, 0.08, M.store, cx, 1.2, b.z1 - 0.04, true);
    box(0.08, 2.4, d, M.store, b.x0 + 0.04, 1.2, (b.z0 + b.z1) / 2, true);
    box(0.08, 2.4, d, M.store, b.x1 - 0.04, 1.2, (b.z0 + b.z1) / 2, true);
    box(w + 0.1, 0.1, d + 0.1, M.store, cx, 2.45, (b.z0 + b.z1) / 2, true);
    box(w - 0.2, 0.06, d - 0.2, M.shelf, cx, 0.03, (b.z0 + b.z1) / 2);
    for (const y of [0.55, 1.1, 1.65]) box(w - 0.4, 0.05, 0.7, M.shelf, cx, y, b.z1 - 0.5);
    for (let x = b.x0 + 0.3; x <= b.x1 - 0.25; x += (w - 0.6) / 4) box(0.06, 1.9, 0.06, M.shelf, x, 0.95, b.z1 - 0.84);
    const sign = labelPlane('倉庫', { width: 1.2, height: 0.42, bg: '#14254a', fg: '#ffffff' });
    sign.position.set(cx, 2.72, b.z0 + 0.02); sign.rotation.y = Math.PI; sign.userData.keep = true; g.add(sign);
  }

  // ---- 分電盤、排水先のタンク、矢板置き場 ----
  {
    const p = BLOCKS.find((k) => k.id === 'panel');
    const cx = (p.x0 + p.x1) / 2; const cz = (p.z0 + p.z1) / 2;
    box(0.06, 0.8, 0.06, M.fenceBase, cx - 0.22, 0.4, cz); box(0.06, 0.8, 0.06, M.fenceBase, cx + 0.22, 0.4, cz);
    box(0.6, 0.8, 0.3, M.panel, cx, 1.2, cz, true);
    const sign = labelPlane('分電盤', { width: 0.5, height: 0.16, bg: '#f2c21a', fg: '#1a1a1a' });
    sign.position.set(cx, 1.42, cz + 0.16); sign.userData.keep = true; g.add(sign);
    const t = BLOCKS.find((k) => k.id === 'tank');
    box(t.x1 - t.x0, 1.2, t.z1 - t.z0, M.tank, (t.x0 + t.x1) / 2, 0.6, (t.z0 + t.z1) / 2, true);
    // ノッチタンク（ポンプの排水先。泥を沈めてから流す）：上の開いた鋼の箱、仕切り板、たまった水
    {
      const n = blockOf('notch'); const w = n.x1 - n.x0; const d = n.z1 - n.z0; const H = 1.0;
      const steel = new THREE.MeshLambertMaterial({ color: 0x5f7f86 }); const dark = new THREE.MeshLambertMaterial({ color: 0x3b4a50 });
      for (const z of [n.z0 + 0.03, n.z1 - 0.03]) box(w, H, 0.06, steel, n.cx, H / 2 + 0.08, z, true);
      for (const x of [n.x0 + 0.03, n.x1 - 0.03]) box(0.06, H, d - 0.12, steel, x, H / 2 + 0.08, n.cz, true);
      box(w, 0.06, d, dark, n.cx, 0.11, n.cz);
      for (const x of [n.x0 + 0.3, n.x1 - 0.3]) box(0.1, 0.08, d + 0.1, dark, x, 0.04, n.cz);                    // 台
      for (const x of [n.cx - 0.33, n.cx + 0.33]) box(0.03, H - 0.25, d - 0.12, dark, x, H / 2 + 0.05, n.cz);       // 仕切り板
      for (const x of [n.x0, n.cx, n.x1]) box(0.05, H + 0.04, 0.05, dark, x, H / 2 + 0.08, n.z1 + 0.01);            // 補強のリブ
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.14, d - 0.14), new THREE.MeshLambertMaterial({ color: 0x8b8f80 }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(n.cx, 0.82, n.cz); g.add(pool);
      const sign = labelPlane('ノッチタンク', { width: 0.9, height: 0.2, bg: '#ffffff', fg: '#14254a' });
      sign.position.set(n.cx + 0.4, 0.72, n.z1 + 0.045); sign.userData.keep = true; g.add(sign);
    }
    // 矢板置き場：掘削の肩から離した地上に、平積み（作業台のとなり）
    const s = BLOCKS.find((k) => k.id === 'stock');
    for (let i = 0; i < 9; i++) box(s.x1 - s.x0 - 0.1, 0.06, BOARD_H, M.wood, (s.x0 + s.x1) / 2, 0.11 + (i % 3) * 0.065, s.z0 + 0.14 + Math.floor(i / 3) * 0.27, true);
    box(0.1, 0.08, s.z1 - s.z0, M.fenceBase, s.x0 + 0.3, 0.04, (s.z0 + s.z1) / 2);
    box(0.1, 0.08, s.z1 - s.z0, M.fenceBase, s.x1 - 0.3, 0.04, (s.z0 + s.z1) / 2);
    const stockSign = labelPlane('矢板置き場', { width: 0.9, height: 0.22, bg: '#ffffff', fg: '#14254a' });
    stockSign.position.set((s.x0 + s.x1) / 2, 0.55, s.z1 + 0.02); stockSign.userData.keep = true; g.add(stockSign);
    box(0.05, 0.66, 0.05, M.fenceBase, (s.x0 + s.x1) / 2, 0.33, s.z1);
  }

  // ---- 仮囲い（白い鋼板のパネル。50cmごとに継ぎ目）----
  {
    const H = 2.0;
    const panelMat = (len) => new THREE.MeshLambertMaterial({ map: canvasTexture(64, 64, (ctx, w, h) => {
      ctx.fillStyle = '#f1f1ec'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d3d5d2'; ctx.fillRect(0, 0, 3, h); ctx.fillRect(w / 2, 0, 2, h);
      ctx.fillStyle = '#c2c5c4'; ctx.fillRect(0, h - 5, w, 5);
    }, Math.max(1, Math.round(len / 1.0)), 1) });
    const fenceX = (len, x, z) => box(len, H, 0.06, panelMat(len), x, H / 2, z);      // 東西に長い面
    const fenceZ = (len, x, z) => { const m = box(0.06, H, len, panelMat(len), x, H / 2, z); return m; };   // 南北に長い面
    fenceX(SITE.x1 - SITE.x0, 0, SITE.z0 - 0.03); fenceX(SITE.x1 - SITE.x0, 0, SITE.z1 + 0.03);
    // 西：車両通路の所は、出入口（パネルゲート）のぶん開ける
    const gz = (CAR_ROUTE.z0 + CAR_ROUTE.z1) / 2; const g0 = gz - 3.5; const g1 = gz + 3.5;      // ゲート（柱とたたんだパネルを入れて、全長7.2m）
    fenceZ(g0 - SITE.z0, SITE.x0 - 0.03, (SITE.z0 + g0) / 2); fenceZ(SITE.z1 - g1, SITE.x0 - 0.03, (g1 + SITE.z1) / 2);
    fenceZ(SITE.z1 - SITE.z0, SITE.x1 + 0.03, 0);
    if (!put('Gate', SITE.x0, (CAR_ROUTE.z0 + CAR_ROUTE.z1) / 2)) for (const z of [CAR_ROUTE.z0, CAR_ROUTE.z1]) box(0.2, 3.0, 0.2, M.fenceBase, SITE.x0, 1.5, z, true);
    box(SITE.x1 - SITE.x0, 0.12, 0.12, M.fenceBase, 0, 0.06, SITE.z0 + 0.06); box(SITE.x1 - SITE.x0, 0.12, 0.12, M.fenceBase, 0, 0.06, SITE.z1 - 0.06);
  }

  // ---- 場内の物：仮設トイレ、安全掲示板、ダンプ、H形鋼の置き場 ----
  {
    const t = blockOf('toilet');
    if (!put('Toilet', t.cx, t.cz)) box(0.9, 2.3, 0.9, M.office, t.cx, 1.15, t.cz, true);
    const bd = blockOf('board');
    if (!put('Board', bd.cx, bd.cz)) { box(2.4, 1.2, 0.05, M.fence, bd.cx, 1.5, bd.cz, true); for (const dx of [-1.0, 1.0]) box(0.06, 2.1, 0.06, M.fenceBase, bd.cx + dx, 1.05, bd.cz); }
    // 掲示板の字（板は模型、字はここで付ける）
    const note = (text, w, h, y, bg, fg) => { const p = labelPlane(text, { width: w, height: h, bg, fg }); p.position.set(bd.cx, y, bd.cz + 0.06); p.userData.keep = true; g.add(p); };
    note('安全掲示板', 2.3, 0.18, 2.0, '#17964f', '#ffffff');
    note('本日の作業　横矢板入れ', 2.0, 0.26, 1.62, '#ffffff', '#14254a');
    note('重機の旋回範囲に入らない', 2.0, 0.22, 1.3, '#ffffff', '#d8281e');
    note('昇降階段・安全通路を使う', 2.0, 0.22, 1.05, '#ffffff', '#14254a');
    const d = blockOf('dump');
    const dumpModel = put('Dump', d.cx, d.cz);
    g.userData.dump = dumpModel || null;
    if (!dumpModel) { box(3.4, 1.2, 2.0, M.store, d.cx + 0.9, 1.4, d.cz, true); box(1.6, 1.8, 2.0, M.car, d.cx - 1.8, 1.3, d.cz, true); }
    const hb = blockOf('hbeams');
    if (!put('Hbeams', hb.cx, hb.cz)) box(6, 0.6, 0.9, M.steel, hb.cx, 0.4, hb.cz, true);
    // 車両通路：ゲートの内と外に敷いた鉄板と、タイヤの跡
    const plate = new THREE.MeshLambertMaterial({ color: 0x4a4f55 });
    for (let k = 0; k < 4; k++) box(1.5, 0.022, 3.0, plate, SITE.x0 - 1.6 + k * 1.52, 0.011, (CAR_ROUTE.z0 + CAR_ROUTE.z1) / 2);
    const track = new THREE.MeshLambertMaterial({ color: 0x6f5f4c, transparent: true, opacity: 0.55 });
    for (const dz of [-0.85, 0.85]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(RAMP.x0 - (SITE.x0 + 4.5), 0.42), track);
      m.rotation.x = -Math.PI / 2; m.position.set((RAMP.x0 + SITE.x0 + 4.5) / 2, 0.012, (RAMP.z0 + RAMP.z1) / 2 + dz); g.add(m);
    }
    // 場外の道路（ゲートの外）
    const road = new THREE.MeshLambertMaterial({ map: asphaltTexture(2, 30) });
    const r = new THREE.Mesh(new THREE.PlaneGeometry(7, 2 * 58), road); r.rotation.x = -Math.PI / 2; r.position.set(SITE.x0 - 5.5, 0.008, 0); g.add(r);
    const lineMat = new THREE.MeshLambertMaterial({ color: 0xe9e9e4 });
    for (let z = -56; z < 56; z += 6) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 3), lineMat); l.rotation.x = -Math.PI / 2; l.position.set(SITE.x0 - 5.5, 0.012, z); g.add(l); }
  }

  // ---- 地上の見た目：砕石の敷地、水たまり、資材と機材、電柱と電線、掲示、場外の建物と木 ----
  {
    // 詰所と車のまわり（北西）は、砕石を敷いてある
    const gravel = new THREE.MeshLambertMaterial({ map: gravelTexture(1) });
    flat(SITE.x0 + 0.1, RAMP.x0 - 0.7, SITE.z0 + 0.1, CAR_ROUTE.z0, 0.006, gravel, 3);
    flat(RAMP.x0 - 0.7, 3.4, SITE.z0 + 0.1, -8.3, 0.006, gravel, 3);          // 軽トラックを止めてある所まで
    // 水たまり
    const water = new THREE.MeshPhongMaterial({ color: 0x5b6a74, transparent: true, opacity: 0.62, shininess: 90, specular: 0xbfd4e2 });
    for (const [x, z, rx, rz, ry] of [[-15.0, 3.6, 1.2, 0.65, 0.3], [-2.4, 9.7, 0.85, 0.5, -0.5], [17.6, 11.2, 0.7, 0.42, 0.9], [-11.5, -0.4, 0.9, 0.4, 0.1], [1.5, -6.2, 0.75, 0.45, -0.2]]) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(1, 18), water);
      p.rotation.x = -Math.PI / 2; p.rotation.z = ry; p.scale.set(rx, rz, 1); p.position.set(x, 0.009, z); p.userData.keep = true; g.add(p);
    }
    // 資材と機材（模型が無い物は、箱で場所だけ示す）
    const steelGrey = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 });
    const prop = (name, id, ry = 0, fallbackH = 0.8, mat = steelGrey) => {
      const b = blockOf(id);
      if (!put(name, b.cx, b.cz, ry)) box(b.x1 - b.x0, fallbackH, b.z1 - b.z0, mat, b.cx, fallbackH / 2, b.cz, true);
      return b;
    };
    prop('Generator', 'generator', 0, 0.95, M.yellow);
    prop('PipeRack', 'piperack', 0, 0.9);
    prop('SandbagPallet', 'sandbags', 0, 0.7, M.office);
    { const b = blockOf('flexbags'); for (const [dx, dz, ry] of [[-0.55, 0.5, 0.1], [0.6, 0.5, -0.15], [0.0, -0.55, 0.4]]) if (!put('FlexBag', b.cx + dx, b.cz + dz, ry)) box(1, 1, 1, M.office, b.cx + dx, 0.5, b.cz + dz, true); }
    { const b = blockOf('drums'); for (const [dx, dz] of [[-0.31, -0.28], [0.31, -0.28], [0.0, 0.28]]) if (!put('Drum', b.cx + dx, b.cz + dz)) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.9, 12), M.tank); c.position.set(b.cx + dx, 0.45, b.cz + dz); c.castShadow = true; g.add(c); } }
    prop('Wheelbarrow', 'barrow', 0.25, 0.5);
    prop('ConeStack', 'conestack', 0, 1.1, M.cone);
    prop('KeiTruck', 'keitruck', 0, 1.6, M.car);
    prop('Floodlight', 'light1', Math.PI / 4, 2.0, M.yellow);          // 掘削の北西の角から、掘削を照らす
    prop('Floodlight', 'light2', -Math.PI * 0.75, 2.0, M.yellow);      // 南東から
    prop('Floodlight', 'light3', Math.PI, 2.0, M.yellow);              // 作業台を照らす
    // 仮設の電柱（南の仮囲いぞい）と電線。分電盤へ引き込む
    const POLES = [-17, -5.5, 6, 17.5]; const PZ = SITE.z1 - 0.55; const PH = 5.6;
    for (const x of POLES) if (!put('Pole', x, PZ, Math.PI)) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 8), steelGrey); c.position.set(x, 3, PZ); c.castShadow = true; g.add(c); box(1.2, 0.08, 0.08, steelGrey, x, PH, PZ); }
    const wire = new THREE.MeshLambertMaterial({ color: 0x2b2d31 });
    const cable = (a, b, sag) => {
      const mid = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(...a), mid, new THREE.Vector3(...b)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.012, 4, false), wire));
    };
    for (let i = 0; i + 1 < POLES.length; i++) for (const dx of [-0.5, 0, 0.5]) cable([POLES[i] + dx, PH + 0.12, PZ], [POLES[i + 1] + dx, PH + 0.12, PZ], 0.55);
    const pn = blockOf('panel');
    cable([POLES[2], PH - 0.4, PZ], [pn.cx, 1.75, pn.cz], 0.5);            // 分電盤への引き込み
    // 仮囲いの掲示
    const banner = (text, w, h, x, y, z, ry, bg, fg) => { const p = labelPlane(text, { width: w, height: h, bg, fg }); p.position.set(x, y, z); p.rotation.y = ry; p.userData.keep = true; g.add(p); };
    banner('安全第一', 3.2, 0.62, 4.6, 1.45, SITE.z0 + 0.012, 0, '#ffffff', '#17964f');
    banner('関係者以外立入禁止', 2.2, 0.36, SITE.x0 + 0.012, 1.5, CAR_ROUTE.z1 + 5.0, Math.PI / 2, '#ffffff', '#d8281e');
    banner('出入口　一時停止', 1.9, 0.36, SITE.x0 + 0.012, 1.5, CAR_ROUTE.z0 - 5.0, Math.PI / 2, '#f6c21c', '#1a1a1a');

    // 場外：遠くの建物（窓の模様）、木、道路ぞいの電柱
    const windowMap = canvasTexture(64, 64, (ctx, w, h) => {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#5d7389';
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) ctx.fillRect(6 + i * 32, 8 + j * 32, 20, 16);
    });
    const walls = [0xc9cdd2, 0xd9d2c4, 0xb9c3cc, 0xcfc7bd].map((c) => new THREE.MeshLambertMaterial({ map: windowMap, color: c }));
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x8d9399 });
    const building = (x, z, w, d, h, k) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const face = Math.floor(i / 4);                       // 0,1＝東西の面、2,3＝上下、4,5＝南北の面
        const wide = face < 2 ? d : w;
        if (face === 2 || face === 3) uv.setXY(i, 0.02, 0.02); else uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(wide / 7)), uv.getY(i) * Math.max(1, Math.round(h / 6.5)));
      }
      const m = new THREE.Mesh(geo, walls[k % walls.length]); m.position.set(x, h / 2, z); g.add(m);
      box(w + 0.4, 0.5, d + 0.4, roofMat, x, h + 0.25, z);
    };
    const rnd = seeded(77);
    const lots = [];
    for (let x = -44; x <= 46; x += 13) { lots.push([x, -36 - rnd() * 10]); lots.push([x + 4, 34 + rnd() * 10]); }
    for (let z = -22; z <= 24; z += 14) { lots.push([40 + rnd() * 10, z]); lots.push([-44 - rnd() * 8, z + 5]); }
    lots.forEach(([x, z], i) => building(x, z, 9 + rnd() * 8, 9 + rnd() * 7, 9 + rnd() * 22, i));
    const trunk = new THREE.MeshLambertMaterial({ color: 0x6b4f35 }); const leaf = new THREE.MeshLambertMaterial({ color: 0x3f7f47 }); const leaf2 = new THREE.MeshLambertMaterial({ color: 0x57944f });
    const tree = (x, z, h, mat) => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, h * 0.5, 6), trunk); t.position.set(x, h * 0.25, z); g.add(t);
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.27, 0), mat); c.scale.y = 1.3; c.position.set(x, h * 0.72, z); g.add(c);
    };
    for (let x = -18; x <= 19; x += 6.2) { tree(x + rnd() * 2, SITE.z0 - 3.5 - rnd() * 2, 4.6 + rnd() * 2.2, rnd() < 0.5 ? leaf : leaf2); tree(x + 2 + rnd() * 2, SITE.z1 + 3.5 + rnd() * 2, 4.6 + rnd() * 2.2, rnd() < 0.5 ? leaf : leaf2); }
    for (let z = -12; z <= 13; z += 6.5) tree(SITE.x1 + 3.5 + rnd() * 2, z + rnd() * 2, 4.6 + rnd() * 2.2, rnd() < 0.5 ? leaf : leaf2);
    const pole = new THREE.MeshLambertMaterial({ color: 0x8b8f93 });
    const RX = SITE.x0 - 9.4;                                   // 道路の向こうがわ
    const tops = [];
    for (let z = -42; z <= 42; z += 14) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 9, 8), pole); c.position.set(RX, 4.5, z); g.add(c);
      box(0.1, 0.1, 1.6, pole, RX, 8.3, z);
      tops.push(z);
    }
    for (let i = 0; i + 1 < tops.length; i++) for (const dz of [-0.6, 0.6]) cable([RX, 8.4, tops[i] + dz], [RX, 8.4, tops[i + 1] + dz], 0.7);
  }

  // ---- 掘削のふちの手すりと、カラーコーン ----
  {
    const rail = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0); const along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      for (const y of [0.55, 1.0]) box(along ? len : 0.04, 0.04, along ? 0.04 : len, M.yellow, (x0 + x1) / 2, y, (z0 + z1) / 2);
      const n = Math.max(1, Math.round(len / 1.8));
      for (let i = 0; i <= n; i++) box(0.045, 1.05, 0.045, M.yellow, x0 + (x1 - x0) * i / n, 0.52, z0 + (z1 - z0) * i / n);
    };
    const o = 0.45;
    rail(PIT.x0 - o, PIT.z0 - o, PIT.x1 + o, PIT.z0 - o);
    rail(PIT.x0 - o, PIT.z1 + o, LANDING.x0 - 0.05, PIT.z1 + o); rail(LANDING.x1 + 0.05, PIT.z1 + o, PIT.x1 + o, PIT.z1 + o);
    rail(PIT.x1 + o, PIT.z0 - o, PIT.x1 + o, PIT.z1 + o);
    rail(PIT.x0 - o, PIT.z0 - o, PIT.x0 - o, RAMP.z0 - o); rail(PIT.x0 - o, RAMP.z1 + o, PIT.x0 - o, PIT.z1 + o);
    rail(RAMP.x0, RAMP.z0 - o, PIT.x0 - o, RAMP.z0 - o); rail(RAMP.x0, RAMP.z1 + o, PIT.x0 - o, RAMP.z1 + o);
  }

  // ---- 昇降階段（南の壁ぞい。東の端が上で、踊り場から地上へ）----
  {
    const n = 12; const run = (STAIR.x1 - STAIR.x0) / n; const rise = PIT.depth / n;
    const zc = (STAIR.z0 + STAIR.z1) / 2; const wid = STAIR.z1 - STAIR.z0 - 0.1;
    for (let i = 0; i < n; i++) box(run + 0.02, 0.04, wid, M.shelf, STAIR.x1 - (i + 0.5) * run, -(i + 1) * rise + rise * 0.5 + 0.0, zc, true);
    const len = Math.hypot(STAIR.x1 - STAIR.x0, PIT.depth); const ang = Math.atan2(PIT.depth, STAIR.x1 - STAIR.x0);
    const sloped = (h, y, z, mat, th = 0.05) => { const m = box(len, h, th, mat, (STAIR.x0 + STAIR.x1) / 2, y, z, true); m.rotation.z = ang; return m; };
    for (const z of [STAIR.z0 + 0.03, STAIR.z1 - 0.03]) {
      sloped(0.16, -PIT.depth / 2 - 0.1, z, M.fenceBase);            // けた
      sloped(0.045, -PIT.depth / 2 + 1.0, z, M.yellow, 0.045);       // 手すり
      sloped(0.04, -PIT.depth / 2 + 0.55, z, M.yellow, 0.04);        // 中さん
      for (let i = 0; i <= 4; i++) { const x = STAIR.x0 + (STAIR.x1 - STAIR.x0) * i / 4; const y0 = -PIT.depth * (STAIR.x1 - x) / (STAIR.x1 - STAIR.x0); box(0.045, 1.05, 0.045, M.yellow, x, y0 + 0.5, z); }
    }
    for (const x of [STAIR.x0 + 1.6, STAIR.x0 + 3.2]) { const y0 = -PIT.depth * (STAIR.x1 - x) / (STAIR.x1 - STAIR.x0); for (const z of [STAIR.z0 + 0.03, STAIR.z1 - 0.03]) box(0.06, y0 + PIT.depth, 0.06, M.fenceBase, x, (y0 - PIT.depth) / 2, z); }
    // 踊り場
    const lx = (LANDING.x0 + LANDING.x1) / 2; const lz = (LANDING.z0 + LANDING.z1) / 2;
    box(LANDING.x1 - LANDING.x0, 0.06, LANDING.z1 - LANDING.z0, M.shelf, lx, -0.03, lz, true);
    for (const [x, z] of [[LANDING.x0 + 0.05, LANDING.z0 + 0.05], [LANDING.x1 - 0.05, LANDING.z0 + 0.05], [LANDING.x0 + 0.05, PIT.z1 - 0.2], [LANDING.x1 - 0.05, PIT.z1 - 0.2]]) box(0.07, PIT.depth, 0.07, M.fenceBase, x, -PIT.depth / 2, z);
    const hand = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0); const along = Math.abs(x1 - x0) > Math.abs(z1 - z0); for (const y of [0.55, 1.0]) box(along ? l : 0.04, 0.04, along ? 0.04 : l, M.yellow, (x0 + x1) / 2, y, (z0 + z1) / 2); box(0.045, 1.05, 0.045, M.yellow, x0, 0.52, z0); box(0.045, 1.05, 0.045, M.yellow, x1, 0.52, z1); };
    hand(LANDING.x0, LANDING.z0 + 0.03, LANDING.x1 - 0.03, LANDING.z0 + 0.03);     // 北
    hand(LANDING.x1 - 0.03, LANDING.z0 + 0.03, LANDING.x1 - 0.03, LANDING.z1);     // 東
    hand(LANDING.x0 + 0.03, STAIR.z1, LANDING.x0 + 0.03, LANDING.z1);              // 西（階段の口より南）
    const sign = labelPlane('昇降階段', { width: 1.0, height: 0.3, bg: '#1e8e4e', fg: '#ffffff' });
    sign.position.set(lx, 2.75, LANDING.z1 + 0.25); sign.userData.keep = true; g.add(sign);      // 歩いている人の顔に重ならない高さ
    for (const x of [LANDING.x0 + 0.1, LANDING.x1 - 0.1]) box(0.05, 2.95, 0.05, M.fenceBase, x, 1.47, LANDING.z1 + 0.25);
  }

  // ---- 安全通路（詰所・車の前から、昇降階段まで）と、道具置き場 ----
  {
    // 安全通路：緑のカラーコーンと、緑と白のバーで簡易に作る。出入りする所は、開けておく
    const coneMat = new THREE.MeshLambertMaterial({ color: 0x1f9d55 });
    const baseMat = new THREE.MeshLambertMaterial({ color: 0x1b5c38 });
    const barMat = new THREE.MeshLambertMaterial({ map: canvasTexture(8, 64, (ctx, w, h) => { ctx.fillStyle = '#f4f4f0'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#17964f'; ctx.fillRect(0, 0, w, h / 2); }) });
    const placed = new Set();
    const cone = (x, z) => {
      const key = x.toFixed(2) + ',' + z.toFixed(2);
      if (placed.has(key)) return;
      placed.add(key);
      box(0.38, 0.03, 0.38, baseMat, x, 0.015, z);
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.7, 12), coneMat); c.position.set(x, 0.38, z); c.castShadow = true; g.add(c);
    };
    // コーンを2m以内の間隔で並べ、コーンどうしを緑と白のバーでつなぐ
    const barrier = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0); const n = Math.max(1, Math.ceil(len / 2.0 - 1e-6));
      const at = (i) => [x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n];
      for (let i = 0; i <= n; i++) cone(...at(i));
      for (let i = 0; i < n; i++) {
        const [ax, az] = at(i); const [bx, bz] = at(i + 1); const l = Math.hypot(bx - ax, bz - az);
        const geo = new THREE.CylinderGeometry(0.018, 0.018, l, 8);
        const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * l / 0.5);     // 緑と白を25cmずつ
        const bar = new THREE.Mesh(geo, barMat);
        bar.rotation.z = Math.PI / 2; bar.rotation.y = -Math.atan2(bz - az, bx - ax);
        bar.position.set((ax + bx) / 2, 0.6, (az + bz) / 2); bar.castShadow = true; g.add(bar);
      }
    };
    const [north, south, east] = SAFE_PATH;
    const E = north[1]; const N = east[2]; const S = east[3];
    for (const b of BARRIERS) barrier(...b);          // バーの位置は world.js（またいだかどうかの判定と同じ並び）
    // バーに下げる小さな札
    const tag = (x, z, ry) => {
      for (const r of [ry, ry + Math.PI]) {
        const t = labelPlane('安全通路', { width: 0.62, height: 0.2, bg: '#ffffff', fg: '#17964f' });
        t.position.set(x, 0.46, z); t.rotation.y = r; t.userData.keep = true; g.add(t);
      }
    };
    tag(E, (south[2] + N) / 2, Math.PI / 2); tag(-1.0, N, 0); tag(-1.0, S, 0); tag(14.0, S, 0);
    // 車両通路（のり面の正面 → 場外）を渡る手前：一時停止の足のマーク。ここには安全通路を作らない
    const stopMap = canvasTexture(256, 208, (ctx, w, h) => {
      ctx.fillStyle = '#f6c21c'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(48, 14, w - 96, 56);
      ctx.strokeStyle = '#d8281e'; ctx.lineWidth = 6; ctx.strokeRect(48, 14, w - 96, 56);
      ctx.fillStyle = '#d8281e'; ctx.font = 'bold 44px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('とまれ', w / 2, 44);
      ctx.fillStyle = '#1a1a1a';
      for (const cx of [w / 2 - 30, w / 2 + 30]) {
        ctx.beginPath(); ctx.ellipse(cx, 116, 19, 30, 0, 0, Math.PI * 2); ctx.fill();      // 足の前のほう
        ctx.beginPath(); ctx.ellipse(cx, 166, 15, 17, 0, 0, Math.PI * 2); ctx.fill();      // かかと
      }
      ctx.font = 'bold 22px ' + FONT;
      ctx.fillText('左', 34, 140); ctx.fillText('右', w - 34, 140);
      ctx.font = 'bold 17px ' + FONT;
      ctx.fillText('よし', 34, 166); ctx.fillText('よし', w - 34, 166);
    });
    stopMap.wrapS = stopMap.wrapT = THREE.ClampToEdgeWrapping;
    const stopMat = new THREE.MeshBasicMaterial({ map: stopMap });
    for (const m of STOP_MARKS) {
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.81), stopMat);
      mark.rotation.set(-Math.PI / 2, 0, m.toward === 'south' ? Math.PI : 0);     // 渡る向きに歩く人から、字が読める向き
      mark.position.set(m.x, 0.02, m.z); mark.userData.keep = true; g.add(mark);
    }
    // 道具置き場（青いシート）：ここに置いた道具は、作業中に使える
    const sheet = new THREE.MeshLambertMaterial({ color: 0x2c6fb3 });
    for (const [id, r] of Object.entries(TOOL_SPOT)) {
      box(r.x1 - r.x0, 0.02, r.z1 - r.z0, sheet, (r.x0 + r.x1) / 2, r.y + 0.01, (r.z0 + r.z1) / 2);
      const sign = labelPlane('道具置き場', { width: 0.9, height: 0.24, bg: '#2c6fb3', fg: '#ffffff' });
      if (id === 'bench') { sign.position.set((r.x0 + r.x1) / 2, 0.5, r.z0 - 0.02); sign.rotation.y = Math.PI; }
      else { sign.position.set((r.x0 + r.x1) / 2, r.y + 0.75, r.z0 + 0.03); }
      sign.userData.keep = true; g.add(sign);
    }
  }

  const merged = mergeStatic(g);
  merged.userData.materials = M;
  merged.userData.dump = g.userData.dump || null;      // ダンプの模型（走ってくるダンプは、これを写して作る）
  return merged;
}
