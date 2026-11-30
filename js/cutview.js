// 矢板を切る場所（作業台）の、動く物の見た目。板、墨の線、丸のこ、クランプ、立つ位置、切りくず。
// 判断は cut.js がする。ここは形と位置だけ。

import * as THREE from '../vendor/three.module.min.js';
import { BLOCKS } from './world.js';
import { STOCK, BENCH } from './cut.js';
import { BOARD_H } from './board.js';
import { plankTexture } from './site.js';

const B = BLOCKS.find((b) => b.id === 'bench');
const X0 = B.x0;                               // 作業台の左端（切る作業の位置 0）
const ZC = (B.z0 + B.z1) / 2;                  // 作業台の奥行きの真ん中
const TOP = 0.75;                              // 作業台の上の面の高さ
const FRONT = ZC + BOARD_H / 2;                // 板の手前の辺
export const CUT_VIEW = { cx: X0 + 0.95, cy: 0.66, z: FRONT, w: 2.7, h: 1.5, lift: 1.1 };   // 少し上から見下ろす
export const STANCE_VIEW = { cx: X0 + 1.3, cy: 1.0, z: FRONT + 0.45, w: 3.6, h: 3.3, lift: 2.0 };   // 立ち位置を選ぶとき：人の全身が入るように引く
const STANCE_X = { left: -0.7, behind: 0, right: 0.7 };   // 切る線から見た、立ち位置の左右

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

export function createCutView(toolModels = new Map()) {
  const root = new THREE.Group();
  const model = (id) => { if (!toolModels.has(id)) return null; const m = toolModels.get(id).clone(true); m.position.set(0, 0, 0); return m; };
  const wood = lambert(0xffffff, { map: plankTexture() });
  const steel = lambert(0x8a9098); const dark = lambert(0x2a2c30);

  // 作業台
  const bench = model('bench') || (() => {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(BENCH, 0.03, 0.45), lambert(0xc9a46a)); top.position.y = TOP - 0.015; g.add(top);
    for (const x of [-BENCH / 2 + 0.15, BENCH / 2 - 0.15]) for (const z of [-0.18, 0.18]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, TOP - 0.03, 0.05), steel); leg.position.set(x, (TOP - 0.03) / 2, z); g.add(leg); }
    return g;
  })();
  bench.position.set(X0 + BENCH / 2, 0, ZC);
  bench.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  root.add(bench);

  // 板：残す側（左）と、切り落とす側（右）
  function plank() {
    const geo = new THREE.BoxGeometry(1, 0.06, BOARD_H);
    const m = new THREE.Mesh(geo, wood); m.castShadow = true; m.receiveShadow = true;
    root.add(m);
    return m;
  }
  const keep = plank(); const off = plank();
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.004, BOARD_H + 0.004), dark); root.add(line);
  // スケール（板の端から線まで伸びる黄色い帯）
  const tape = new THREE.Mesh(new THREE.BoxGeometry(1, 0.004, 0.03), new THREE.MeshBasicMaterial({ color: 0xf6c21c })); root.add(tape);
  const tapeCase = model('scale') || new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.06), lambert(0xf6c21c)); root.add(tapeCase);
  // 切り落とす側の斜線（板の上に重ねる。切り落としたら、板と一緒に落ちる）
  const hatchMap = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.strokeStyle = '#1a1a1a'; g.lineWidth = 13; g.lineCap = 'square';
    for (const dx of [-64, 0, 64]) { g.beginPath(); g.moveTo(dx, 64); g.lineTo(dx + 64, 0); g.stroke(); }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const hatch = new THREE.Mesh(new THREE.PlaneGeometry(1, BOARD_H), new THREE.MeshBasicMaterial({ map: hatchMap, transparent: true, depthWrite: false }));
  hatch.rotation.x = -Math.PI / 2; hatch.position.y = 0.032;
  off.add(hatch);

  // 丸のこ
  const sawHolder = new THREE.Group(); root.add(sawHolder);
  const saw = model('marunoko') || (() => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.16), lambert(0x2f6fa8)); body.position.y = 0.09; g.add(body);
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.006, 20), steel); blade.rotation.x = Math.PI / 2; blade.position.set(0.02, 0.07, 0.085); g.add(blade);
    return g;
  })();
  saw.rotation.y = Math.PI / 2;                 // 刃の向きを、切る向き（奥へ）に合わせる
  saw.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  sawHolder.add(saw);

  // クランプ
  const clamp = model('clamp') || new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), lambert(0xe2572b));
  clamp.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  root.add(clamp);

  // 電工ドラム（電源がつながったら、作業台のわきに置く）
  const drum = model('drum') || new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 14), lambert(0xe2572b));
  drum.position.set(X0 - 0.35, 0, ZC + 0.55); drum.rotation.y = 0.5;
  drum.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  root.add(drum);


  // 切りくず
  const dust = [];
  const dustGeo = new THREE.BoxGeometry(0.012, 0.012, 0.012); const dustMat = lambert(0xe8cf9c);
  for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(dustGeo, dustMat); m.visible = false; root.add(m); dust.push({ m, vx: 0, vy: 0, vz: 0, life: 0 }); }
  let dustNext = 0; let fall = 0; let kick = 0;

  const view = {
    root,
    // 画面の点（壁の位置 x）→ 切る作業の位置
    toU: (x) => x - X0,
    boardY: TOP + 0.03,
    x0: X0,
    zc: ZC,
    front: FRONT,
    // cut の状態を見た目に写す
    sync(cut, { powered }, dt) {
      const y = TOP + 0.03;
      const lenKeep = cut.mark === null ? STOCK : cut.mark;
      keep.scale.x = lenKeep; keep.position.set(X0 + cut.pos + lenKeep / 2, y, ZC);
      off.visible = cut.mark !== null;
      line.visible = cut.mark !== null && cut.phase === 'setup';
      const cutX = X0 + cut.cutLine();
      if (cut.mark !== null) {
        const lenOff = STOCK - cut.mark;
        // 切り終わったら、切り落とした側は下へ落ちる
        fall = cut.phase === 'spin' || cut.phase === 'done' ? Math.min(1, fall + dt * 2.2) : 0;
        off.scale.x = lenOff;
        off.position.set(cutX + lenOff / 2 + fall * 0.05, y - fall * (y - 0.04), ZC + fall * 0.12);
        off.rotation.z = -fall * 0.25;
        line.position.set(cutX, y + 0.031, ZC);
        hatchMap.repeat.set(Math.max(1, Math.round(lenOff / 0.17)), 1);
      }
      hatch.visible = cut.mark !== null && cut.hatched;
      // スケールは、線を引いている間（斜線を入れるまで）だけ出す
      tape.visible = cut.phase === 'setup' && cut.mark !== null && !cut.hatched;
      tapeCase.visible = tape.visible;
      if (tape.visible) {
        tape.scale.x = cut.mark; tape.position.set(X0 + cut.pos + cut.mark / 2, y + 0.033, ZC + BOARD_H * 0.22);
        tapeCase.position.set(cutX + 0.04, y + 0.03, ZC + BOARD_H * 0.22);
      }
      // 丸のこ：墨があれば、その線の手前から奥へ進む。無ければ作業台の上に置いてある
      const p = cut.phase === 'setup' ? 0 : cut.phase === 'cutting' || cut.phase === 'kick' ? cut.progress : 1;
      // 測って線を引く間・板を動かす間は、丸のこは作業台の右の地面に置いておく（線の所にはスケールを出す）
      if (!cut.sawReady) sawHolder.position.set(X0 + BENCH + 0.42, 0, FRONT + 0.3);
      else sawHolder.position.set(cutX - 0.02, y + 0.03, FRONT + 0.16 - p * (BOARD_H + 0.3));
      // キックバック：丸のこが、立っている人のほうへ跳ね返る
      kick = cut.phase === 'kick' ? Math.min(1, kick + dt * 3.4) : 0;
      if (kick > 0) {
        const from = sawHolder.position; const tx = cutX + STANCE_X[cut.stance] * 0.9;
        sawHolder.position.set(from.x + (tx - from.x) * kick, from.y + 0.42 * kick + Math.sin(kick * Math.PI) * 0.3, from.z + (FRONT + 0.58 - from.z) * kick);
      }
      sawHolder.rotation.x = kick * 2.4;
      clamp.visible = cut.clamped;
      clamp.position.set(X0 + Math.min(BENCH - 0.12, Math.max(0.15, cut.cutLine() - 0.35)), y + 0.02, FRONT + 0.02);
      drum.visible = !!powered;
      if (cut.phase === 'cutting' && cut.progress > 0 && cut.progress < 1 && Math.random() < 0.6) {
        const d = dust[dustNext]; dustNext = (dustNext + 1) % dust.length;
        d.m.visible = true; d.m.position.copy(sawHolder.position); d.m.position.y = y + 0.04;
        d.vx = 0.4 + Math.random() * 0.6; d.vy = 0.5 + Math.random() * 0.6; d.vz = (Math.random() - 0.5) * 0.4; d.life = 0.6;
      }
      for (const d of dust) {
        if (d.life <= 0) continue;
        d.life -= dt; d.vy -= 6 * dt;
        d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
        if (d.life <= 0) d.m.visible = false;
      }
    },
    // 立ち位置（足もと）。where：'left'｜'behind'｜'right'
    stancePoint: (cut, where) => ({ x: X0 + cut.cutLine() + STANCE_X[where], z: FRONT + 0.75 }),
    // 札を出す位置
    markPoint: (cut) => ({ x: X0 + cut.cutLine(), y: TOP + 0.3, z: FRONT }),
    gapPoint: () => ({ x: X0 + 0.5, y: TOP + 0.52, z: FRONT }),
    sawPoint: (cut) => ({ x: X0 + cut.cutLine(), y: TOP + 0.36, z: FRONT }),
    // 板の上か（作業台の高さの面の上の位置 x, z で判定。指で押しやすいよう、前後に余裕をとる）
    onBoard(cut, x, z) { const u = x - X0; return Math.abs(z - ZC) < 0.3 && u > cut.pos - 0.05 && u < cut.pos + STOCK + 0.05; },
  };
  return view;
}
