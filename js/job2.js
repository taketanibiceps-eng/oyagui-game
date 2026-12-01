// 作業②（掘削重機の手元：床付けのレベル確認）を、画面の動きにつなぐ所。決まりは level.js が持つ。
// env：main.js から渡す道具（場面・画面・音・歩き・持ち物など）

import * as THREE from '../vendor/three.module.min.js';
import * as T from './text.js';
import { PIT, HOE, BLOCKS, BM_STAKE } from './world.js';
import { createLevel, readout, TOL } from './level.js';

const FLOOR = -PIT.depth;
const BEAM = FLOOR + 1.27;            // 回転レーザーの光の高さ
const SENSOR = 0.08;                  // 受光器の模型の下の端から、受光する所までの高さ
const POINT_REACH = 1.3;              // 測る地点に届く距離
const LASER_AHEAD = 0.9;              // 回転レーザーは、自分のこれだけ前に据える
const SIGNAL_RANGE = 16;              // 合図が届く距離
// 受光器を合わせる画面の視点。side：+1＝杭の東寄りから、-1＝西寄りから（据えた回転レーザーが手前に来ないほうを選ぶ）
export const staffView = (side = 1) => ({ pos: [BM_STAKE.x + 0.95 * side, FLOOR + 1.42, BM_STAKE.z + 1.55], look: [BM_STAKE.x + 0.12 * side, FLOOR + 1.22, BM_STAKE.z] });

export function createLevelJob(env) {
  const { scene, ui, sound, walker, models } = env;
  const level = createLevel(env.seed);
  const root = new THREE.Group();
  const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const tool = (id) => { const m = models.tools.get(id); if (!m) return null; const o = m.clone(true); o.position.set(0, 0, 0); return o; };
  const soilMat = lambert(0xa98f6e); const dugMat = lambert(0x5a4a3a);

  // ---- 基準の杭（頭が、床付けの高さ） ----
  const stake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.06), lambert(0xd8c08c));
  stake.position.set(BM_STAKE.x, FLOOR + 0.025, BM_STAKE.z); root.add(stake);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.012, 0.064), lambert(0xd8281e));
  cap.position.set(BM_STAKE.x, FLOOR + 0.052, BM_STAKE.z); root.add(cap);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.5, 0.012), lambert(0xe9e9e4));
  ribbon.position.set(BM_STAKE.x - 0.22, FLOOR + 0.25, BM_STAKE.z - 0.12); root.add(ribbon);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.01), lambert(0xd8281e));
  tag.position.set(BM_STAKE.x - 0.14, FLOOR + 0.44, BM_STAKE.z - 0.12); root.add(tag);

  // ---- 測る地点：旗と、まだ高い土 ----
  const mounds = level.points.map((p) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), lambert(0xf0f0ec));
    pole.position.set(p.x + 0.42, FLOOR + 0.35, p.z + 0.25); root.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.006), lambert(0xf2c21a));
    flag.position.set(p.x + 0.52, FLOOR + 0.63, p.z + 0.25); root.add(flag);
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), soilMat);
    mound.position.set(p.x, FLOOR, p.z); mound.receiveShadow = true; root.add(mound);
    const dip = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), dugMat);
    dip.rotation.x = -Math.PI / 2; dip.position.set(p.x, FLOOR + 0.006, p.z); dip.visible = false; root.add(dip);
    return { mound, dip };
  });
  function syncMounds() {
    level.points.forEach((p, i) => {
      const m = mounds[i];
      m.mound.visible = p.high > 2;
      m.mound.scale.y = Math.max(0.02, p.high / 1000 * 3.2 / 0.55);        // 高さは、見やすいように3倍ほどに見せる
      m.dip.visible = p.high < -TOL;
    });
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

  let staffAt = null;            // 標尺を立てている所：null｜'bm'｜地点の番号（0〜3）
  let beepT = 0;
  let key = '';
  let wasLeveled = false; let wasHoe = level.hoe; let wasDigging = false;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const inPit = () => env.zone() === 'pit';
  const pointNear = () => level.points.findIndex((p) => dist(p, walker.pos) < POINT_REACH);
  const resolved = (p) => p.judged === 'ok' || p.judged === 'over';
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

  const job = {
    root, level,
    get staffAt() { return staffAt; },
    done: () => level.done,
    hoeWorking: () => level.working,
    spraying: () => false,
    camera: () => staffView(level.laser && level.laser.x > BM_STAKE.x ? -1 : 1),
    key: () => key,
    label() {
      if (level.step === 'laser' && !env.hasTool('laser')) return T.STEP_LABEL.j_work;
      return T.GRADE_STEP[level.step];
    },
    chip: () => (level.calibrated ? level.points.filter(resolved).length + '／' + level.points.length + ' 地点' : ''),

    walkButtons(near) {
      const b = [];
      const id = near ? near.id : '';
      if (staffAt !== null && staffAt !== 'bm') {
        const p = level.points[staffAt];
        if (p.judged === null) b.push({ event: 'j:judge:dig', label: T.BUTTON.jDig }, { event: 'j:judge:hand', label: T.BUTTON.jHand }, { event: 'j:judge:ok', label: T.BUTTON.jOk }, { event: 'j:judge:over', label: T.BUTTON.jOver });
        else if (p.judged === 'hand') b.push({ event: 'j:shave', label: T.BUTTON.shave, kind: 'signal' }, { event: 'j:staffOff', label: T.BUTTON.staffOff });
        else b.push({ event: 'j:staffOff', label: T.BUTTON.staffOff });
        return b;
      }
      if (inPit() && !level.laser) b.push({ event: 'j:laser', label: T.BUTTON.setLaser, kind: 'signal' });
      if (id === 'bm' && level.laser && !level.calibrated) b.push({ event: 'j:calib', label: T.BUTTON.calib, kind: 'signal' });
      const i = pointNear();
      if (i >= 0 && !level.working && level.points[i].judged !== 'ok' && level.points[i].judged !== 'over' && level.points[i].judged !== 'dig') b.push({ event: 'j:staff:' + i, label: T.BUTTON.staff, kind: 'signal' });
      if (inPit() && level.leveled && level.hoe === 'dig' && !level.digging && !level.done && dist(walker.pos, HOE) < SIGNAL_RANGE) b.push({ event: 'j:stop', label: T.BUTTON.sigStop, kind: 'signal' });
      if (!level.working && level.points.some((p) => p.judged === 'dig')) b.push({ event: 'j:go', label: T.BUTTON.sigGo, kind: 'signal' });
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
        const r = level.placeLaser(x, z, { nearHoe: dist({ x, z }, HOE) < HOE.radius + 1.5, soft: soft || out });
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
        staffAt = null; env.player.setPose(null);
      } else if (event.startsWith('j:judge:')) {
        if (staffAt === null || staffAt === 'bm') return;
        const choice = event.slice(8);
        const r = level.judge(staffAt, choice);
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (r.note) { env.note(r.note); return; }
        sound.play('click');
        if (choice !== 'hand') { staffAt = null; env.player.setPose(null); }
      } else if (event === 'j:shave') {
        if (staffAt === null || staffAt === 'bm') return;
        if (env.lack('shave')) return;
        const r = level.shave(staffAt);
        if (r.note) { env.note(r.note); return; }
        if (r.ok) { sound.play('dig'); syncMounds(); if (level.points[staffAt].judged === 'ok') { sound.play('ack'); staffAt = null; env.player.setPose(null); } }
      } else if (event === 'j:stop') {
        if (!level.signalStop().ok) return;
        ui.bubble('player', T.SPEECH.stop); sound.play('whistle'); env.player.setPose('raise');
        setTimeout(() => env.player.setPose(staffAt === null ? null : 'work'), 900);
      } else if (event === 'j:go') {
        const r = level.go({ inside: dist(walker.pos, HOE) < HOE.radius });
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (r.note) { env.note(r.note); return; }
        if (!r.ok) return;
        ui.bubble('player', T.SPEECH.go); sound.play('whistle'); env.player.setPose('raise');
        setTimeout(() => { env.player.setPose(null); ui.bubble('hoe', T.SPEECH.goOk); sound.play('ack'); }, env.fast ? 100 : 800);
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
      level.points.forEach((p, i) => {
        if (!near(p.x, p.z, 11)) return;
        const s = scene.screenOf(p.x + 0.45, FLOOR + 0.95, p.z + 0.25);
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
      if (wasDigging && !level.digging) { syncMounds(); sound.play('thud'); env.refresh(); }
      wasDigging = level.digging;
      // 光：据えたら回る。水平になるまでは、ゆっくり
      if (level.laser) {
        beamLine.visible = true; beamLine.position.set(level.laser.x, BEAM, level.laser.z);
        beamLine.rotation.y += dt * (level.leveled ? 38 : 5);
        beamDisc.visible = level.leveled; beamDisc.position.set(level.laser.x, BEAM, level.laser.z);
      }
      // 標尺：地点から離れたら、上げる
      if (staffAt !== null && staffAt !== 'bm' && dist(level.points[staffAt], walker.pos) > POINT_REACH + 0.4) { staffAt = null; env.player.setPose(null); syncStaff(); env.refresh(); }
      const k = [level.step, pointNear(), staffAt, inPit(), level.points.map((p) => p.judged || '-').join('')].join('|');
      if (k !== key) { key = k; env.refresh(); }
    },

    reportSpeech: () => (level.overs ? [T.SPEECH.report2Over(level.overs), T.SPEECH.reportOk2Over] : [T.SPEECH.report2, T.SPEECH.reportOk2]),
    finish: () => ({
      leftover: level.leftover(),
      lines: level.points.map((p) => (p.judged === 'over' ? T.RESULT.pointOver(p.id, Math.round(p.high)) : T.RESULT.point(p.id, Math.round(p.high)))),
    }),
  };
  syncMounds();
  if (env.hoe) env.hoe.root.rotation.y = Math.PI;      // 重機は、測る地点（西）のほうを向いて掘っている
  return job;
}
