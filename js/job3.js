// 作業③（雨の日の水中ポンプ）を、画面の動きにつなぐ所。決まりは pump.js が持つ。
// env：main.js から渡す道具（場面・画面・音・歩き・持ち物など）

import * as THREE from '../vendor/three.module.min.js';
import * as T from './text.js';
import { PIT, BLOCKS, PLACES } from './world.js';
import { createPump, HOSE_LENGTH } from './pump.js';
import { pumpPlace } from './guide.js';

const FLOOR = -PIT.depth;
const SUMP = BLOCKS.find((b) => b.id === 'sump');
const NOTCH = BLOCKS.find((b) => b.id === 'notch');
const SX = (SUMP.x0 + SUMP.x1) / 2; const SZ = (SUMP.z0 + SUMP.z1) / 2;       // 釜場の真ん中（ポンプを入れる管）
export const PUMP_AT = { x: 5.85, z: 3.5 };       // 据える前に、ポンプを置いておく所
const BLOCK_AT = { x: 5.75, z: 4.35 };            // ブロックを置いてある所
const ROPE_AT = { x: 6.2, z: 3.95 };              // ロープの束
const DRUM_AT = { x: 3.25, z: 3.1 };              // 電工ドラムを置く所（縁の、水のかからない所）
const EDGE = { x: 3.6, z: SZ };                   // ホースが縁をこえる所
const TANK_IN = { x: (NOTCH.x0 + NOTCH.x1) / 2, z: NOTCH.z1 };                 // ホースの先を入れる所（タンクの南のふち）
export const SUMP_VIEW = { pos: [6.95, FLOOR + 1.3, 4.25], look: [5.45, FLOOR + 0.22, 3.8] };
const SAMPLE = 0.6;                               // ホースを伸ばすとき、この距離ごとに通った所を覚える
const KINK_REACH = 1.5;
const HIT = 74;                                   // 押した所が、物に当たったとみなす幅（px）
const RAIN = 520;                                 // 雨の線の数

const v = (x, y, z) => new THREE.Vector3(x, y, z);

export function createPumpJob(env) {
  const { scene, ui, sound, walker, models } = env;
  const pump = createPump(env.seed);
  const root = new THREE.Group();
  const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const tool = (id) => { const m = models.tools.get(id); if (!m) return null; const o = m.clone(true); o.position.set(0, 0, 0); return o; };

  // ---- 物 ----
  const pumpObj = tool('pump') || new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.4, 14).translate(0, 0.2, 0), lambert(0x2f6fd0));
  pumpObj.visible = false; root.add(pumpObj);
  const blockObj = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.1, 0.19), lambert(0x9a9c9e));
  blockObj.position.set(BLOCK_AT.x, FLOOR + 0.05, BLOCK_AT.z); blockObj.rotation.y = 0.4; blockObj.castShadow = true; root.add(blockObj);
  const ropeObj = tool('rope'); if (ropeObj) { ropeObj.visible = false; root.add(ropeObj); }
  const drumObj = tool('drum'); if (drumObj) { drumObj.position.set(DRUM_AT.x, 0, DRUM_AT.z); drumObj.rotation.y = Math.PI / 2; drumObj.visible = false; root.add(drumObj); }
  // ホースバンド（締めると、つなぎ目に付く）
  const bandObj = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.009, 6, 14), lambert(0xc8ccd0));
  bandObj.visible = false; root.add(bandObj);
  const hoseMat = lambert(0x2b78c8);
  const hose = new THREE.Mesh(new THREE.BufferGeometry(), hoseMat); hose.castShadow = true; hose.visible = false; root.add(hose);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xcdb98a });
  const ropeLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([v(0, 0, 0), v(0, 0, 0)]), lineMat); ropeLine.visible = false; ropeLine.frustumCulled = false; root.add(ropeLine);
  const cable = new THREE.Mesh(new THREE.BufferGeometry(), lambert(0x1c1d20)); cable.visible = false; root.add(cable);
  // 折れの印（ホースがくの字に持ち上がっている）
  const kinkObjs = [0, 1].map(() => {
    const g = new THREE.Group();
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.1), hoseMat); m.position.set(s * 0.075, 0.07, 0); m.rotation.z = s * 0.75; g.add(m); }
    g.visible = false; root.add(g); return g;
  });
  // たまった水（掘削底の全体）と、タンクへ出る水
  const water = new THREE.Mesh(new THREE.PlaneGeometry(PIT.x1 - PIT.x0 - 0.3, PIT.z1 - PIT.z0 - 0.3), new THREE.MeshPhongMaterial({ color: 0x6f7f82, transparent: true, opacity: 0.5, shininess: 120, specular: 0x9fb0bd, depthWrite: false }));
  water.rotation.x = -Math.PI / 2; water.position.set((PIT.x0 + PIT.x1) / 2, FLOOR + 0.06, (PIT.z0 + PIT.z1) / 2); root.add(water);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.5, 8), new THREE.MeshLambertMaterial({ color: 0xb9c6c8, transparent: true, opacity: 0.8 }));
  stream.position.set(TANK_IN.x, 0.72, TANK_IN.z - 0.33); stream.visible = false; root.add(stream);
  // 雨
  const rainPos = new Float32Array(RAIN * 6);
  const rainSeed = [];
  for (let i = 0; i < RAIN; i++) rainSeed.push([Math.random() * 24 - 12, Math.random() * 9, Math.random() * 24 - 12]);
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.42 }));
  rain.frustumCulled = false; root.add(rain);
  let rainT = 0;

  let pumpPlaced = false;            // ポンプを、釜場のわきに置いたか（はじめて「ポンプを据える」を押したとき）
  let lowerT = -1;                   // 下ろす動きの進み（0〜1）。-1＝動いていない
  let samples = [];                  // ホースを伸ばすときに通った所
  let last = null;                   // 前のコマにいた所
  let hoseDirty = true; let hoseTimer = 0;
  let kinkAt = [];                   // 折れの場所（x, z）
  let drumPlaced = false;
  let key = '';

  // ポンプの今の位置と向き。下ろす途中は、持ち上げてから管の中へ
  function pumpPose() {
    if (!pump.lowered) return { x: PUMP_AT.x, y: FLOOR, z: PUMP_AT.z, ry: 0 };
    const t = lowerT < 0 ? 1 : lowerT;
    const s = t * t * (3 - 2 * t);
    return { x: PUMP_AT.x + (SX - PUMP_AT.x) * s, y: FLOOR + 0.1 * s + Math.sin(Math.PI * t) * 0.55, z: PUMP_AT.z + (SZ - PUMP_AT.z) * s, ry: Math.PI * s };
  }
  // 吐出口の位置（ホースをつなぐ所）
  function portPos() {
    const p = pumpPose();
    return v(p.x + Math.cos(p.ry) * 0.18, p.y + 0.3, p.z - Math.sin(p.ry) * 0.18);
  }
  // 縁からタンクまでの、地面の上の道すじ
  function groundPath() {
    const pts = [v(EDGE.x, 0.04, EDGE.z), ...samples.map((s) => v(s.x, 0.04, s.z))];
    if (pump.laying) pts.push(v(walker.pos.x, 0.9, walker.pos.z));
    else if (pump.endFixed) pts.push(v(TANK_IN.x, 0.04, TANK_IN.z + 0.3), v(TANK_IN.x, 1.06, TANK_IN.z + 0.04), v(TANK_IN.x, 0.98, TANK_IN.z - 0.3));
    else pts.push(v(EDGE.x - 0.5, 0.06, EDGE.z + 0.25));          // まだ伸ばしていない：巻いたまま置いてある
    return pts;
  }
  function hosePoints() {
    const pts = [];
    const port = portPos();
    if (pump.lowered && lowerT < 0) pts.push(port, v(port.x, port.y + 0.3, port.z), v(4.75, FLOOR + 0.85, SZ));
    else if (pump.connected) pts.push(port, v(port.x + 0.02, port.y + 0.16, port.z - 0.08), v(6.2, FLOOR + 0.07, 3.15), v(5.3, FLOOR + 0.06, 3.02), v(4.5, FLOOR + 0.06, 3.2));
    else pts.push(v(6.15, FLOOR + 0.06, 3.5), v(6.1, FLOOR + 0.06, 3.15), v(5.3, FLOOR + 0.06, 3.02), v(4.5, FLOOR + 0.06, 3.2));
    pts.push(v(4.62, FLOOR + 0.5, SZ - 0.05), v(4.6, -0.75, SZ), v(4.58, -0.2, SZ), v(4.15, 0.07, SZ));
    return [...pts, ...groundPath()];
  }
  function rebuildHose() {
    hoseDirty = false;
    hose.visible = pump.dropped;
    if (!pump.dropped) return;
    const pts = hosePoints();
    hose.geometry.dispose();
    hose.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35), Math.min(220, pts.length * 6), pump.running ? 0.046 : 0.034, 6, false);
    // 折れの場所：縁からタンクまでの道すじの上
    const g = groundPath();
    let total = 0; const seg = [];
    for (let i = 1; i < g.length; i++) { const d = Math.hypot(g[i].x - g[i - 1].x, g[i].z - g[i - 1].z); seg.push(d); total += d; }
    kinkAt = pump.kinks.map((k) => {
      let want = total * 0.82 * k.at; let i = 0;
      while (i < seg.length - 1 && want > seg[i]) { want -= seg[i]; i++; }
      const f = seg[i] > 0 ? Math.min(1, want / seg[i]) : 0;
      const a = g[i]; const b = g[i + 1];
      return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, ry: -Math.atan2(b.z - a.z, b.x - a.x) };
    });
    kinkObjs.forEach((o, i) => {
      o.visible = !!kinkAt[i] && !pump.kinks[i].fixed;
      if (o.visible) { o.position.set(kinkAt[i].x, 0, kinkAt[i].z); o.rotation.y = kinkAt[i].ry; }
    });
    // 電源コード：ポンプから縁の電工ドラムへ
    cable.visible = pump.lowered && lowerT < 0 && drumPlaced;
    if (cable.visible) {
      const p = pumpPose();
      cable.geometry.dispose();
      cable.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(p.x, p.y + 0.42, p.z + 0.05), v(p.x - 0.1, p.y + 0.7, p.z + 0.12), v(4.62, FLOOR + 0.9, SZ + 0.16), v(4.6, -0.75, SZ + 0.18), v(4.58, -0.2, SZ + 0.18), v(4.15, 0.06, SZ + 0.16), v(DRUM_AT.x + 0.2, 0.05, DRUM_AT.z + 0.3)], false, 'catmullrom', 0.35), 60, 0.012, 5, false);
    }
  }
  function syncObjects() {
    const p = pumpPose();
    pumpObj.visible = pumpPlaced;
    pumpObj.position.set(p.x, p.y, p.z); pumpObj.rotation.y = p.ry;
    blockObj.position.set(pump.block ? SX : BLOCK_AT.x, FLOOR + 0.05, pump.block ? SZ : BLOCK_AT.z);
    const port = portPos();
    bandObj.visible = pump.banded; bandObj.position.set(port.x, port.y + 0.02, port.z); bandObj.rotation.x = Math.PI / 2;
    if (ropeObj) {
      ropeObj.visible = pump.roped;
      const rx = pump.lowered && lowerT < 0 ? SX + 0.62 : ROPE_AT.x; const rz = pump.lowered && lowerT < 0 ? SZ + 0.3 : ROPE_AT.z;
      ropeObj.position.set(rx, FLOOR + (pump.lowered && lowerT < 0 ? 0.3 : 0), rz);
      ropeLine.visible = pump.roped;
      ropeLine.geometry.setFromPoints([v(p.x, p.y + 0.46, p.z), v(rx, ropeObj.position.y + 0.04, rz)]);
    }
    if (drumObj) drumObj.visible = drumPlaced;
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const kinkNear = () => kinkAt.findIndex((k, i) => pump.kinks[i] && !pump.kinks[i].fixed && dist(k, walker.pos) < KINK_REACH);
  // 押した所が、その点（3D）の近くか
  const hit = (tap, x, y, z, r = HIT) => { const p = scene.screenOf(x, y, z); return Math.hypot(tap.x - p.x, tap.y - p.y) < r; };
  const grabPoint = (by) => {
    const p = pumpPose(); const port = portPos();
    if (by === 'rope') return v(ROPE_AT.x, FLOOR + 0.3, ROPE_AT.z);
    if (by === 'cable') return v(p.x - 0.12, p.y + 0.62, p.z - 0.14);
    return v(port.x + 0.05, port.y + 0.32, port.z - 0.2);
  };

  const job = {
    root, pump,
    get pumpPlaced() { return pumpPlaced; },
    get kinkAt() { return kinkAt; },
    get lowering() { return lowerT >= 0; },
    grabScreen: (by) => { const g = grabPoint(by); return scene.screenOf(g.x, g.y, g.z); },
    targetScreen: (name) => { const p = pumpPose(); return name === 'pit' ? scene.screenOf(SX, FLOOR + 0.45, SZ) : scene.screenOf(p.x, p.y + 0.25, p.z); },
    done: () => pump.done,
    hoeWorking: () => true,
    spraying: () => pump.running && dist(walker.pos, { x: TANK_IN.x, z: TANK_IN.z }) < 9,
    camera: () => SUMP_VIEW,
    // 手順の帯に出す文
    label() {
      if (pump.step === 'drop' && !env.hasTool('hose')) return T.STEP_LABEL.j_work;
      if (pump.step === 'run' && !env.powered()) return T.PUMP_STEP.power;
      return T.PUMP_STEP[pump.step];
    },
    chip() {
      if (pump.laying) return T.PUMP.hose(Math.max(0, Math.floor(HOSE_LENGTH - pump.laid)));
      return pump.lowered ? T.PUMP.water(Math.round(pump.water * 100)) : '';
    },
    // ガイドの行き先
    guide() {
      const where = pumpPlace(pump.step, { powered: env.powered(), mateBusy: env.mateBusy() });
      if (!where) return null;
      if (where === 'kink') {
        const i = pump.kinks.findIndex((k) => !k.fixed);
        return kinkAt[i] ? { point: { x: kinkAt[i].x, z: kinkAt[i].z, level: 'ground' } } : null;
      }
      return { place: where };
    },
    // 歩いているときに、ボタンを出し直す合図（中身が変わったら出し直す）
    key: () => key,

    walkButtons(near) {
      const id = near ? near.id : '';
      const b = [];
      if (pump.laying) { if (id === 'notch') b.push({ event: 'j:end', label: T.BUTTON.fixEnd, kind: 'signal' }); return b; }
      if (id === 'edge' && !pump.dropped) b.push({ event: 'j:drop', label: T.BUTTON.dropHose, kind: 'signal' });
      else if (id === 'edge' && !pump.endFixed) b.push({ event: 'j:lay', label: T.BUTTON.layHose, kind: 'signal' });
      const k = kinkNear();
      if (k >= 0) b.push({ event: 'j:kink:' + k, label: T.BUTTON.fixKink, kind: 'signal' });
      if (id === 'sump') b.push({ event: 'j:sump', label: T.BUTTON.sump });
      if (pump.lowered && !pump.running && !pump.done && env.zone() === 'pit') b.push({ event: 'j:run', label: T.BUTTON.askRun, kind: 'signal' });
      return b;
    },
    viewButtons: () => [],
    // 釜場の画面で、手に持つ物の並び
    handItems() {
      const items = [];
      if (pump.lowered) return items;
      if (pump.dropped && !pump.connected) items.push('hose');
      if (!pump.banded && env.hasTool('band')) items.push('band');
      if (!pump.roped && env.hasTool('rope')) items.push('rope');
      if (!pump.block) items.push('block');
      return items.map((id) => ({ id, label: T.HAND_LABEL[id] }));
    },

    async act(event) {
      if (event === 'j:drop') {
        if (env.lack('hoseSet')) return;
        pump.drop(); env.consume('hose'); sound.play('thud'); hoseDirty = true;
      } else if (event === 'j:lay') {
        const r = pump.startLay();
        if (r.note) { env.note(r.note); return; }
        if (!r.ok) return;
        samples = []; last = { ...walker.pos }; env.player.setPose('carry'); sound.play('click'); hoseDirty = true;
      } else if (event === 'j:end') {
        if (!pump.fixEnd().ok) return;
        env.player.setPose(null); sound.play('ack'); hoseDirty = true;
      } else if (event.startsWith('j:kink:')) {
        if (pump.fixKink(Number(event.slice(7))).ok) { sound.play('click'); hoseDirty = true; }
      } else if (event === 'j:sump') {
        if (pump.running) { await env.wrong('pumpLive'); return; }
        if (!pumpPlaced && env.lack('pumpSet')) return;
        if (!env.gearReady()) return;
        if (!pumpPlaced) { pumpPlaced = true; env.consume('pump'); sound.play('thud'); }
        env.enterView();
      } else if (event.startsWith('j:lower:')) {
        const r = pump.lower(event.slice(8));
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (r.note) { env.note(r.note); return; }
        if (r.ok) { lowerT = 0; sound.play('click'); env.setHand(null); env.safe('ropeLower'); }
      } else if (event === 'j:run') {
        if (env.powered() && !env.mateHome()) { env.note('mateAway'); return; }
        const r = pump.run({ powered: env.powered() });
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (r.note) { env.note(r.note); return; }
        if (!r.ok) return;
        ui.bubble('player', T.SPEECH.askRun); sound.play('whistle'); env.player.setPose('raise');
        setTimeout(() => { env.player.setPose(null); ui.bubble('partner', T.SPEECH.askRunOk, 2200); sound.play('ack'); }, env.fast ? 100 : 900);
        hoseDirty = true;
      }
      syncObjects();
      env.refresh();
    },
    // 相番者が、電工ドラムを分電盤につなぎに行く（ドラムは縁に置く）
    onPower() { drumPlaced = true; hoseDirty = true; syncObjects(); },

    // 釜場の画面：持つ物を選び、ポンプや釜場を押す
    viewFrame(w) {
      if (!w.tapped || lowerT >= 0 || pump.lowered) return;
      const hand = env.hand();
      const p = pumpPose();
      const onPump = hit(w.tapped, p.x, p.y + 0.25, p.z);
      const onPit = hit(w.tapped, SX, FLOOR + 0.45, SZ);
      let r = null;
      if (hand === 'hose' && onPump) r = pump.connect();
      else if (hand === 'band' && onPump) { r = pump.band(); if (r.ok) env.consume('band'); }
      else if (hand === 'rope' && onPump) { r = pump.tie(); if (r.ok) env.consume('rope'); }
      else if (hand === 'block' && (onPit || hit(w.tapped, BLOCK_AT.x, FLOOR + 0.1, BLOCK_AT.z, 50))) r = pump.setBlock();
      else if (!hand && onPump) {
        // 手ぶらで押した：足りない道具があれば知らせる
        if (!pump.banded && !env.hasTool('band')) env.lack('bandSet');
        else if (!pump.roped && !env.hasTool('rope')) env.lack('ropeSet');
      }
      if (!r) return;
      if (r.note) { env.note(r.note); return; }
      if (r.ok) { sound.play(hand === 'block' ? 'thud' : 'click'); env.setHand(null); hoseDirty = true; syncObjects(); env.refresh(); }
    },
    viewMarks() {
      const out = [];
      if (pump.lowered || lowerT >= 0 || !pumpPlaced || env.hand() || !pump.roped) return out;
      // ロープを結んだあと、手ぶらのとき：下ろすために持つ所を選ぶ
      for (const by of ['rope', 'cable', 'hose']) {
        if (by === 'hose' && !pump.connected) continue;
        const g = grabPoint(by); const s = scene.screenOf(g.x, g.y, g.z);
        out.push({ id: 'grab' + by, x: s.x, y: s.y, text: T.PUMP.grab[by], kind: 'check', event: 'j:lower:' + by });
      }
      return out;
    },
    marks() {
      const out = [];
      kinkAt.forEach((k, i) => {
        if (!pump.kinks[i] || pump.kinks[i].fixed || dist(k, walker.pos) > 10) return;
        const s = scene.screenOf(k.x, 0.55, k.z);
        if (!s.behind) out.push({ id: 'kink' + i, x: s.x, y: s.y, text: T.PUMP.kink, kind: 'bad' });
      });
      return out;
    },

    // 毎コマ。walking：歩いているか（ホースを伸ばすのは、歩いている間だけ）
    frame(dt, walking) {
      const speed = env.fast ? 20 : 1;
      const was = pump.done;
      pump.tick(dt * speed);
      if (!was && pump.done) { pump.stop(); sound.play('ack'); hoseDirty = true; env.refresh(); }
      if (lowerT >= 0) {
        lowerT += dt * speed / 1.1;
        hoseDirty = true;
        if (lowerT >= 1) { lowerT = -1; sound.play('thud'); env.refresh(); }
        syncObjects();
      }
      if (pump.laying && walking && last) {
        const d = dist(last, walker.pos);
        if (d > 0.02) {
          const r = pump.lay(d);
          last = { ...walker.pos };
          if (r.short) { samples = []; env.player.setPose(null); env.note('hoseShort'); hoseDirty = true; env.refresh(); }
          else {
            const tail = samples.length ? samples[samples.length - 1] : EDGE;
            if (dist(tail, walker.pos) > SAMPLE) samples.push({ ...walker.pos });
            hoseTimer += dt;
            if (hoseTimer > 0.12) { hoseTimer = 0; hoseDirty = true; }
          }
        }
      }
      if (hoseDirty) rebuildHose();
      // 水：水位が下がる。引いたら見せない
      water.visible = pump.water > 0.02;
      water.position.y = FLOOR + 0.012 + 0.05 * pump.water;
      stream.visible = pump.running;
      if (stream.visible) stream.scale.x = stream.scale.z = 0.85 + 0.25 * Math.sin(performance.now() / 60);
      // 雨：視点のまわりに降らせる
      rainT += dt;
      const cam = scene.three.camera.position;
      for (let i = 0; i < RAIN; i++) {
        const s = rainSeed[i];
        const x = cam.x + s[0]; const z = cam.z + s[2];
        const y = cam.y + 5 - ((s[1] + rainT * 13) % 9);
        rainPos[i * 6] = x; rainPos[i * 6 + 1] = y; rainPos[i * 6 + 2] = z;
        rainPos[i * 6 + 3] = x + 0.03; rainPos[i * 6 + 4] = y - 0.42; rainPos[i * 6 + 5] = z;
      }
      rainGeo.attributes.position.needsUpdate = true;
      const k = [pump.step, pump.laying, kinkNear(), pump.running, Math.round(pump.water * 20)].join('|');
      if (k !== key) { key = k; env.refresh(); }
    },

    // 報告のときの言葉
    reportSpeech: () => [T.SPEECH.report3, T.SPEECH.reportOk3],
    // 結果：仕上がりの残りと、結果の画面に出す行
    finish: () => ({ leftover: pump.leftover(), lines: [T.RESULT.water(Math.round(pump.water * 100))] }),
  };
  syncObjects(); rebuildHose();
  if (scene.setRain) scene.setRain(true);
  if (sound.rain) sound.rain(true);
  return job;
}
