// 作業②（掘削重機の手元：床付けの掘削）を、画面の動きにつなぐ所。決まりは level.js が持つ。
// env：main.js から渡す道具（場面・画面・音・歩き・持ち物など）

import * as THREE from '../vendor/three.module.min.js';
import * as T from './text.js';
import { PIT, HOE, BLOCKS, BM_STAKE } from './world.js';
import { soilTexture } from './textures.js';
import { createLevel, readout, hoeStand, POINTS, LANE, BENCH, TOL, ZONE_LENGTH, MOVE_SECONDS } from './level.js';
import { levelPlace } from './guide.js';
import { NODES } from './route.js';

const FLOOR = -PIT.depth;
const BEAM = FLOOR + 1.27;            // 回転レーザーの光の高さ
const SENSOR = 0.08;                  // 受光器の模型の下の端から、受光する所までの高さ
const POINT_REACH = 1.3;              // 測る所に届く距離
const LASER_AHEAD = 0.9;              // 回転レーザーは、自分のこれだけ前に据える
const SIGNAL_RANGE = 16;              // 合図が届く距離
const BENCH_M = BENCH / 1000;         // 掘る前の土の高さ（m）
const HALF = ZONE_LENGTH / 2;
// 受光器を合わせる画面の視点。side：+1＝杭の東寄りから、-1＝西寄りから（据えた回転レーザーが手前に来ないほうを選ぶ）
export const staffView = (side = 1) => ({ pos: [BM_STAKE.x + 0.95 * side, FLOOR + 1.42, BM_STAKE.z + 1.55], look: [BM_STAKE.x + 0.12 * side, FLOOR + 1.22, BM_STAKE.z] });

export function createLevelJob(env) {
  const { scene, ui, sound, walker, models } = env;
  const level = createLevel(env.seed);
  const root = new THREE.Group();
  const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const tool = (id) => { const m = models.tools.get(id); if (!m) return null; const o = m.clone(true); o.position.set(0, 0, 0); return o; };
  const benchMat = new THREE.MeshLambertMaterial({ map: soilTexture(1), color: 0xa58d70 });      // 掘る前の土
  const freshMat = lambert(0x7d6a55);                                                           // 掘ったばかりの面
  const overMat = lambert(0x4f4136);                                                            // 掘りすぎた所

  // ---- 基準の杭（頭が、床付けの高さ） ----
  const stake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.06), lambert(0xd8c08c));
  stake.position.set(BM_STAKE.x, FLOOR + 0.025, BM_STAKE.z); root.add(stake);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.012, 0.064), lambert(0xd8281e));
  cap.position.set(BM_STAKE.x, FLOOR + 0.052, BM_STAKE.z); root.add(cap);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.5, 0.012), lambert(0xe9e9e4));
  ribbon.position.set(BM_STAKE.x - 0.22, FLOOR + 0.25, BM_STAKE.z - 0.12); root.add(ribbon);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.01), lambert(0xd8281e));
  tag.position.set(BM_STAKE.x - 0.14, FLOOR + 0.44, BM_STAKE.z - 0.12); root.add(tag);

  // ---- 掘る帯：掘る前の土（床付けまで30cm）と、区画ごとの土 ----
  const laneW = LANE.z1 - LANE.z0; const laneZ = (LANE.z0 + LANE.z1) / 2;
  const slab = (x0, x1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 1, laneW).translate(0, 0.5, 0), benchMat);
    m.position.set((x0 + x1) / 2, FLOOR, laneZ); m.scale.y = BENCH_M; m.castShadow = true; m.receiveShadow = true; root.add(m);
    return m;
  };
  const eastOf = (k) => (k === 0 ? PIT.x1 - 0.02 : POINTS[k].x + HALF);
  slab(LANE.west, POINTS[POINTS.length - 1].x - HALF);                   // 最後の区画より西：今日は掘らない（重機が立つ）
  const zones = level.points.map((p, k) => {
    const x0 = p.x - HALF; const x1 = eastOf(k);
    const soil = slab(x0, x1);
    const fresh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, laneW), freshMat);
    fresh.rotation.x = -Math.PI / 2; fresh.position.set((x0 + x1) / 2, FLOOR + 0.004, laneZ); fresh.visible = false; fresh.receiveShadow = true; root.add(fresh);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), lambert(0xf0f0ec)); root.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.006), lambert(0xf2c21a)); root.add(flag);
    return { soil, fresh, pole, flag };
  });
  // 重機がすくって、北のわきへ置いた土
  const spoil = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), benchMat);
  spoil.position.set(hoeStand(0).x + 0.6, FLOOR, LANE.z0 - 1.5); spoil.scale.set(1.3, 0.5, 0.9); spoil.castShadow = true; root.add(spoil);
  function syncZones() {
    level.points.forEach((p, k) => {
      const z = zones[k];
      const h = Math.max(0, p.high) / 1000;
      z.soil.visible = p.high > 3; z.soil.scale.y = Math.max(0.003, h);
      z.fresh.visible = p.high < BENCH - 1; z.fresh.material = p.high < -TOL ? overMat : freshMat;
      z.fresh.position.y = FLOOR + h + 0.004;
      z.pole.visible = z.flag.visible = k <= level.zone && !(k === level.zone && level.moving);
      z.pole.position.set(p.x + 0.42, FLOOR + h + 0.35, p.z + 0.25);
      z.flag.position.set(p.x + 0.52, FLOOR + h + 0.63, p.z + 0.25);
    });
  }

  // ---- 通れない所：掘る前の土（30cmの段）と、重機 ----
  const benchBlock = { id: 'bench', level: 'pit', x0: LANE.west, x1: POINTS[0].x - HALF, z0: LANE.z0, z1: LANE.z1 };
  BLOCKS.push(benchBlock);
  const hoeBlock = BLOCKS.find((b) => b.id === 'hoe');
  const hoeAt = () => (env.hoe ? { x: env.hoe.root.position.x, z: env.hoe.root.position.z } : hoeStand(level.zone));
  function syncBlocks() {
    benchBlock.x1 = POINTS[level.zone].x - HALF;
    const h = hoeAt();
    if (hoeBlock) { hoeBlock.x0 = h.x - 1.2; hoeBlock.x1 = h.x + 1.2; hoeBlock.z0 = h.z - 1.2; hoeBlock.z1 = h.z + 1.2; }
  }

  // ---- 回転レーザー、光の面、標尺と受光器 ----
  const laser = tool('laser') || new THREE.Mesh(new THREE.BoxGeometry(0.17, 1.3, 0.17).translate(0, 0.65, 0), lambert(0xf2c21a));
  laser.visible = false; root.add(laser);
  const beamDisc = new THREE.Mesh(new THREE.CircleGeometry(13, 40), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false }));
  beamDisc.rotation.x = -Math.PI / 2; beamDisc.visible = false; root.add(beamDisc);
  const beamLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(13, 0, 0)]), new THREE.LineBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.55 }));
  beamLine.visible = false; root.add(beamLine);
  const staff = new THREE.Group(); staff.visible = false; root.add(staff);
  { const s = tool('staff') || new THREE.Mesh(new THREE.BoxGeometry(0.05, 2, 0.025).translate(0, 1, 0), lambert(0xe9e9e4)); staff.add(s); }
  const receiver = tool('receiver') || new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.15, 0.03).translate(0, 0.075, 0), lambert(0x6a7078));
  receiver.position.z = 0.05; staff.add(receiver);

  let staffAt = null;            // 標尺を立てている所：null｜'bm'｜区画の番号（0〜2）
  let beepT = 0;
  let key = '';
  let wasLeveled = false; let wasHoe = level.hoe; let wasDigging = false; let wasDone = false;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const inPit = () => env.zone() === 'pit';
  const cur = () => level.points[level.zone];
  const settled = (p) => p.judged === 'ok' || (p.judged === 'over' && p.left);
  const nearCur = () => dist(cur(), walker.pos) < POINT_REACH;
  // 標尺の足もとの高さ、受光器の、光からのずれ（mm）
  const offsetNow = () => (staffAt === 'bm' ? level.slide : staffAt !== null ? level.points[staffAt].high : 0);
  function syncStaff() {
    staff.visible = staffAt !== null;
    if (!staff.visible) return;
    const at = staffAt === 'bm' ? BM_STAKE : level.points[staffAt];
    const foot = FLOOR + (staffAt === 'bm' ? 0.058 : Math.max(0, level.points[staffAt].high) / 1000);
    staff.position.set(at.x, foot, at.z);
    staff.rotation.y = staffAt === 'bm' ? 0 : Math.atan2(walker.pos.x - at.x, walker.pos.z - at.z);    // 正面を自分へ向ける
    receiver.position.y = (BEAM + offsetNow() / 1000 - SENSOR) - foot;
  }
  const lcd = () => { const r = readout(offsetNow()); return T.GRADE.lcd(r.arrow, r.mm); };
  const lowerStaff = () => { staffAt = null; env.player.setPose(null); };
  // 重機の旋回範囲の中か。next：重機がこれから後退して立つ所も見る
  const inside = (pos, next) => dist(pos, hoeAt()) < HOE.radius || (next && level.zone + 1 < POINTS.length && dist(pos, hoeStand(level.zone + 1)) < HOE.radius);

  const job = {
    root, level,
    get staffAt() { return staffAt; },
    done: () => level.done,
    hoeAt,
    hoeWorking: () => level.working,
    hoeMode: () => (level.parking ? 'park' : level.moving ? 'travel' : 'front'),
    hoeOff: () => level.done,
    // 重機が動いてくる所（そこを「安全だった場所」として覚えない）
    unsafeSpot: (pos) => dist(pos, hoeStand(level.zone)) < HOE.radius + 0.5,
    spraying: () => false,
    camera: () => staffView(level.laser && level.laser.x > BM_STAKE.x ? -1 : 1),
    key: () => key,
    label() {
      if (level.step === 'laser' && !env.hasTool('laser')) return T.STEP_LABEL.j_work;
      return T.GRADE_STEP[level.step];
    },
    chip: () => (level.calibrated ? level.points.filter(settled).length + '／' + level.points.length + ' 区画' : ''),
    // ガイドの行き先。回転レーザーを据える所は、自分で選ぶ（掘削の底へ下りる所までを出す）
    guide() {
      const where = levelPlace(level.step);
      if (!where) return null;
      if (where === 'laser') return inPit() ? null : { point: { x: NODES.stairFoot.x, z: NODES.stairFoot.z, level: 'pit' } };
      if (where === 'point') { const p = cur(); return { point: { x: p.x, z: p.z, level: 'pit' } }; }
      return { place: where };
    },

    walkButtons(near) {
      const b = [];
      const id = near ? near.id : '';
      if (staffAt !== null && staffAt !== 'bm') {
        const p = level.points[staffAt];
        if (p.judged === null) b.push({ event: 'j:judge:dig', label: T.BUTTON.jDig }, { event: 'j:judge:hand', label: T.BUTTON.jHand }, { event: 'j:judge:ok', label: T.BUTTON.jOk }, { event: 'j:judge:over', label: T.BUTTON.jOver });
        else if (p.judged === 'hand') b.push({ event: 'j:shave', label: T.BUTTON.shave, kind: 'signal' }, { event: 'j:staffOff', label: T.BUTTON.staffOff });
        else if (p.judged === 'over' && !p.left) b.push({ event: 'j:over:leave', label: T.BUTTON.leaveOver }, { event: 'j:over:backfill', label: T.BUTTON.backfill });
        else b.push({ event: 'j:staffOff', label: T.BUTTON.staffOff });
        return b;
      }
      if (inPit() && !level.laser) b.push({ event: 'j:laser', label: T.BUTTON.setLaser, kind: 'signal' });
      if (id === 'bm' && level.laser && !level.calibrated) b.push({ event: 'j:calib', label: T.BUTTON.calib, kind: 'signal' });
      const p = cur();
      if (nearCur() && !level.working && !settled(p) && p.judged !== 'dig') b.push({ event: 'j:staff:' + level.zone, label: T.BUTTON.staff, kind: 'signal' });
      if (inPit() && level.leveled && level.hoe === 'dig' && !level.digging && !level.done && dist(walker.pos, hoeAt()) < SIGNAL_RANGE) b.push({ event: 'j:stop', label: T.BUTTON.sigStop, kind: 'signal' });
      if (!level.working && level.step === 'go') b.push({ event: 'j:go', label: T.BUTTON.sigGo, kind: 'signal' });
      return b;
    },
    viewButtons: () => [{ event: 'j:lock', label: T.BUTTON.lock, kind: 'signal' }],
    handItems: () => [],

    async act(event) {
      if (event === 'j:laser') {
        if (env.lack('laser')) return;
        const x = walker.pos.x + Math.sin(walker.facing) * LASER_AHEAD; const z = walker.pos.z - Math.cos(walker.facing) * LASER_AHEAD;
        const sump = BLOCKS.find((k) => k.id === 'sump');
        const soft = (x < sump.x1 + 1.0 && z > sump.z0 - 1.0) || z > PIT.z1 - 1.0 || x < PIT.x0 + 1.0;      // 釜場と排水溝のそば
        const out = x < PIT.x0 + 0.5 || x > PIT.x1 - 0.5 || z < PIT.z0 + 0.5 || z > PIT.z1 - 0.5 || BLOCKS.some((k) => k.level === 'pit' && x > k.x0 - 0.3 && x < k.x1 + 0.3 && z > k.z0 - 0.3 && z < k.z1 + 0.3);
        // 今の旋回範囲の近くと、重機が後退してくる所には据えない
        const nearHoe = dist({ x, z }, hoeAt()) < HOE.radius + 1.5 || POINTS.some((_, k) => dist({ x, z }, hoeStand(k)) < HOE.radius + 0.8);
        const r = level.placeLaser(x, z, { nearHoe, soft: soft || out });
        if (r.note) { env.note(r.note); return; }
        if (!r.ok) return;
        env.consume('laser'); sound.play('thud');
        laser.visible = true; laser.position.set(x, FLOOR, z);
      } else if (event === 'j:calib') {
        if (env.lack('staff') || env.lack('receiver')) return;
        if (!level.leveled) { env.note('leveling'); return; }
        if (!env.gearReady()) return;
        staffAt = 'bm'; syncStaff();
        env.enterView();
      } else if (event === 'j:lock') {
        const r = level.lock();
        if (r.note) { env.note(r.note); return; }
        if (!r.ok) return;
        sound.play('ack'); staffAt = null; syncStaff();
        env.exitView();
      } else if (event.startsWith('j:staff:')) {
        if (env.lack('staff') || env.lack('receiver')) return;
        const i = Number(event.slice(8));
        const r = level.read(i);
        if (r.swing) { env.note('hoeWorking'); return; }
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (r.note) { env.note(r.note); return; }
        staffAt = i; sound.play('click'); env.player.setPose('work');
      } else if (event === 'j:staffOff') {
        lowerStaff();
      } else if (event.startsWith('j:judge:')) {
        if (staffAt === null || staffAt === 'bm') return;
        const choice = event.slice(8);
        const r = level.judge(staffAt, choice);
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (r.note) { env.note(r.note); return; }
        sound.play('click');
        if (choice === 'dig' || choice === 'ok') lowerStaff();
      } else if (event === 'j:shave') {
        if (staffAt === null || staffAt === 'bm') return;
        if (env.lack('shave')) return;
        const r = level.shave(staffAt);
        if (r.note) { env.note(r.note); return; }
        if (r.ok) { sound.play('dig'); syncZones(); if (level.points[staffAt].judged === 'ok') { sound.play('ack'); lowerStaff(); } }
      } else if (event.startsWith('j:over:')) {
        if (staffAt === null || staffAt === 'bm') return;
        const r = level.treat(staffAt, event.slice(7));
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (r.ok) { sound.play('ack'); lowerStaff(); }
      } else if (event === 'j:stop') {
        if (!level.signalStop().ok) return;
        env.safe('sigStop');
        ui.bubble('player', T.SPEECH.stop); sound.play('whistle'); env.player.setPose('raise');
        setTimeout(() => env.player.setPose(staffAt === null ? null : 'work'), 900);
      } else if (event === 'j:go') {
        const again = cur().judged === 'dig';
        const cm = level.moreCm(level.zone);
        const r = level.go({ inside: inside(walker.pos, !again) });
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (r.note) { env.note(r.note); return; }
        if (!r.ok) return;
        env.safe('sigGo');
        ui.bubble('player', r.again ? T.SPEECH.more(cm) : T.SPEECH.next); sound.play('whistle'); env.player.setPose('raise');
        setTimeout(() => { env.player.setPose(null); ui.bubble('hoe', r.again ? T.SPEECH.moreOk : T.SPEECH.nextOk); sound.play('ack'); }, env.fast ? 100 : 800);
      }
      syncStaff();
      env.refresh();
    },
    onPower() {},
    onLeave() { staffAt = null; syncStaff(); },

    // 受光器を合わせる画面：上下になぞって、受光器を標尺の上でずらす
    viewFrame(w, dt) {
      if (w.down && w.dy) level.slideBy(-w.dy * 0.55);
      syncStaff();
      // 受光器の音：光に近いほど、速く鳴る
      beepT -= dt;
      if (beepT <= 0) {
        const off = Math.abs(level.slide);
        beepT = off < 2 ? 0.1 : Math.min(0.8, 0.16 + off / 220);
        if (off < 150) sound.play(sound.beep ? 'beep' : 'click');
      }
    },
    viewMarks() {
      const out = [];
      const s = scene.screenOf(BM_STAKE.x, BEAM + level.slide / 1000, BM_STAKE.z + 0.05);
      out.push({ id: 'lcd', x: s.x + 96, y: s.y, text: lcd(), kind: 'lcd' });
      const f = scene.screenOf(BM_STAKE.x, FLOOR + 0.22, BM_STAKE.z + 0.1);
      out.push({ id: 'bm', x: f.x, y: f.y, text: T.GRADE.bm, kind: 'label' });
      const h = scene.screenOf(BM_STAKE.x, FLOOR + 1.62, BM_STAKE.z);
      out.push({ id: 'slide', x: h.x - 130, y: h.y, text: T.GRADE.slide, kind: 'hint' });
      return out;
    },
    marks() {
      const out = [];
      const near = (x, z, max) => dist({ x, z }, walker.pos) < max;
      if (level.laser && near(level.laser.x, level.laser.z, 9)) {
        const s = scene.screenOf(level.laser.x, FLOOR + 1.62, level.laser.z);
        if (!s.behind) out.push({ id: 'laser', x: s.x, y: s.y, text: level.leveled ? T.GRADE.leveled : T.GRADE.leveling, kind: level.leveled ? 'good' : 'label' });
      }
      if (!level.calibrated && near(BM_STAKE.x, BM_STAKE.z, 7)) {
        const s = scene.screenOf(BM_STAKE.x, FLOOR + 0.75, BM_STAKE.z);
        if (!s.behind) out.push({ id: 'bm', x: s.x, y: s.y, text: T.GRADE.bm, kind: 'label' });
      }
      // 掘る前の土：重機の西のへりに札
      if (!level.done && near(LANE.west, LANE.z1, 6)) {
        const s = scene.screenOf(LANE.west + 0.6, FLOOR + BENCH_M + 0.45, LANE.z1 - 0.3);
        if (!s.behind) out.push({ id: 'bench', x: s.x, y: s.y, text: T.GRADE.bench, kind: 'label' });
      }
      level.points.forEach((p, i) => {
        if (i > level.zone || !near(p.x, p.z, 11)) return;
        const s = scene.screenOf(p.x + 0.45, FLOOR + Math.max(0, p.high) / 1000 + 0.95, p.z + 0.25);
        if (s.behind) return;
        const text = T.GRADE.point(p.id) + (p.judged ? ' ' + T.GRADE.judged[p.judged] : '');
        out.push({ id: 'pt' + i, x: s.x, y: s.y, text, kind: p.judged === 'ok' ? 'good' : p.judged === 'over' ? 'bad' : 'label' });
      });
      if (staffAt !== null && staffAt !== 'bm') {
        const p = level.points[staffAt];
        const s = scene.screenOf(p.x, BEAM + 0.42, p.z);
        out.push({ id: 'lcd', x: s.x, y: s.y, text: lcd(), kind: 'lcd' });
      }
      return out;
    },

    frame(dt) {
      const speed = env.fast ? 20 : 1;
      level.tick(dt * speed);
      if (level.leveled && !wasLeveled) { wasLeveled = true; sound.play('ack'); env.refresh(); }
      if (level.hoe !== wasHoe) {
        if (level.hoe === 'stopped') { ui.bubble('hoe', T.SPEECH.stopOk); sound.play('ack'); }
        wasHoe = level.hoe; env.refresh();
      }
      if (level.digging || wasDigging) syncZones();
      if (wasDigging && !level.digging) { syncZones(); sound.play('thud'); env.refresh(); }
      wasDigging = level.digging;
      if (level.done && !wasDone) { wasDone = true; ui.bubble('hoe', T.SPEECH.finished); }
      // 重機：掘る前の土の上に立ち、1区画ぶんずつ後退する
      if (env.hoe) {
        const h = env.hoe.root.position; const to = level.hoeX;
        const step = ZONE_LENGTH / MOVE_SECONDS * dt * speed;
        h.x = Math.abs(to - h.x) <= step ? to : h.x + Math.sign(to - h.x) * step;
        // 土を置く山は、重機の北のわき
        spoil.position.x = h.x + 0.6;
        spoil.scale.y = 0.5 + 0.25 * level.zone;
      }
      syncBlocks();
      // 光：据えたら回る。水平になるまでは、ゆっくり
      if (level.laser) {
        beamLine.visible = true; beamLine.position.set(level.laser.x, BEAM, level.laser.z);
        beamLine.rotation.y += dt * (level.leveled ? 38 : 5);
        beamDisc.visible = level.leveled; beamDisc.position.set(level.laser.x, BEAM, level.laser.z);
      }
      // 標尺：測る所から離れたら、上げる
      if (staffAt !== null && staffAt !== 'bm' && dist(level.points[staffAt], walker.pos) > POINT_REACH + 0.4) { lowerStaff(); syncStaff(); env.refresh(); }
      const k = [level.step, level.zone, nearCur(), staffAt, inPit(), level.points.map((p) => (p.judged || '-') + (p.left ? 'L' : '')).join('')].join('|');
      if (k !== key) { key = k; env.refresh(); }
    },

    reportSpeech: () => (level.overs ? [T.SPEECH.report2Over(level.overs), T.SPEECH.reportOk2Over] : [T.SPEECH.report2, T.SPEECH.reportOk2]),
    finish: () => ({
      leftover: level.leftover(),
      lines: level.points.map((p) => (p.judged === 'over' ? T.RESULT.pointOver(p.id, Math.round(p.high)) : T.RESULT.point(p.id, Math.round(p.high)))),
    }),
  };
  syncZones();
  // 重機は、掘る前の土の上に立ち、東（これから仕上げる側）を向いて掘っている
  if (env.hoe) { const s = hoeStand(0); env.hoe.root.position.set(s.x, FLOOR + BENCH_M, s.z); env.hoe.root.rotation.y = 0; }
  syncBlocks();
  return job;
}
