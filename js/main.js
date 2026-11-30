// 部品をつなぐ所。進行（flow）の結果を、画面の動きに直す。

import * as THREE from '../vendor/three.module.min.js';
import * as T from './text.js';
import { createFlow, BOARDS_TOTAL } from './flow.js';
import { PLACES, HOE, PIT, BLOCKS, groundY, surfaceY, inSwing, nearest } from './world.js';
import { createWalker } from './walk.js';
import { TOOLS, createInventory, judge, toolName } from './tools.js';
import { BAY, createSoil } from './soil.js';
import { gapFor, makeBoards, fits, createBoardFit, boardQuality, KAKARI_OK, KAKARI_MIN, BOARD_H } from './board.js';
import { finish1, score, formatTime, MISTAKE_SECONDS } from './score.js';
import { createScene, webglAvailable } from './scene.js';
import { buildSite } from './site.js';
import { makePerson, makeHoe } from './actors.js';
import { loadModels, personFromModel, hoeFromModel, toolIcons, stockStore } from './assets.js';
import { createWorkView, VIEW, CHECK_POINTS, boardY } from './workview.js';
import { createInput } from './input.js';
import { createUI } from './ui.js';
import { createSound } from './sound.js';

const canvas = document.getElementById('stage');
const uiRoot = document.getElementById('ui');

const WORK_TOOLS = ['kensaki', 'kaku', 'tsuruhashi', 'dobera', 'scale', 'kakeya', 'hammer', 'kusabi'];
const DIG_TOOLS = ['dobera', 'kensaki', 'kaku', 'tsuruhashi'];
const START = { x: -9, z: -6, yaw: -Math.PI / 4 };
const PARTNER_HOME = { x: 7.9, z: 2.9 };
const PARTNER_NEAR = { x: 10.42, z: -6.38 };     // 叩く前、すぐ横にいる（画面に入る所）
const PARTNER_FAR = { x: 12.6, z: -5.0 };        // 離れた位置
const AIM_UP = 0.15;                             // 指より上に道具を出す（画面の高さに対する割合）
const HAND_HIT = 0.1;                            // 手のそばとみなす幅（矢板の長さに対する割合）
const MEASURE_HOLD = 0.45;                       // スケールを当てて数字が出るまでの秒数

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mm = (m) => Math.round(m * 1000);
const mmDown = (m) => Math.floor(m * 1000 + 1e-6);   // かかり代は切り捨てで見せる（39.6mmを「40mm」と見せない）

async function boot() {
  if (!webglAvailable()) {
    canvas.remove();
    const msg = document.createElement('div');
    msg.className = 'fatal'; msg.textContent = T.NO_WEBGL;
    uiRoot.append(msg);
    return;
  }
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed')) || (1 + Math.floor(Math.random() * 9));
  const soil = createSoil(seed);
  const gap = gapFor(seed);
  const boards = makeBoards(gap, seed);
  const inventory = createInventory();
  const done = [];                 // はめ終わった矢板 {result}
  const checks = new Set();
  let fit = null;                  // いま扱っている矢板
  let boardLength = 0;
  const flow = createFlow({
    has: (id) => inventory.has(id),
    grooveBlocked: (row) => soil.grooveBlocked(row),
    fits: (id) => fits(boards.find((b) => b.id === id).length, gap),
    wedges: () => (fit ? fit.wedges() : 0),
    checked: () => checks.size === T.CHECKS.length,
  });
  const walker = createWalker(START);
  const scene = createScene(canvas);
  scene.add(buildSite());
  // 模型（作業員・バックホウ・道具）。読めなかった物は、箱で組んだ仮の形を使う
  const loading = document.createElement('div');
  loading.className = 'fatal'; loading.textContent = T.LOADING;
  uiRoot.append(loading);
  const models = await loadModels();
  const person = (model, box) => (models.worker ? personFromModel(models.worker, model) : makePerson(box));
  const player = person({}, { vest: 0xf2c21a });
  const foreman = person({ vest: 0x2fa35c, helmet: 0xf4f4f0, wear: 0x2f3a4a }, { vest: 0x1e8e4e, wear: 0x2f3a4a, armband: 0xc0392b });
  const partner = person({ vest: 0xf28c28 }, { vest: 0xf28c28 });
  const hoe = models.hoe ? hoeFromModel(models.hoe) : makeHoe();
  hoe.root.position.set(HOE.x, -PIT.depth, HOE.z);
  foreman.place(PLACES.office.x, 0, PLACES.office.z - 0.6, Math.PI);
  scene.add(player.root, foreman.root, partner.root, hoe.root);
  const view = createWorkView(soil, models.tools);
  scene.add(view.root);
  const storeBox = BLOCKS.find((b) => b.id === 'store');
  scene.add(stockStore(models.tools, { x0: storeBox.x0, x1: storeBox.x1, z0: storeBox.z0, z1: storeBox.z1 }));
  const icons = toolIcons(models.tools);
  const carried = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, BOARD_H), new THREE.MeshLambertMaterial({ color: 0xd0aa6c }));
  carried.castShadow = true; carried.visible = false;
  scene.add(carried);

  const input = createInput(canvas);
  const sound = createSound(window.AudioContext || window.webkitAudioContext || null);
  const ui = createUI(uiRoot, (event) => act(event), { screenPos });

  let mode = 'walk';               // 'walk'｜'work'
  let hand = null;                 // 作業の画面で手に持っている道具
  let elapsed = 0;                 // かかった時間（秒）。指示を受けてから報告まで
  let timing = false;
  let underFace = 0;               // 素掘りの面の前にいた時間
  let busy = false;                // 文を出して止めている・切り替えの途中
  let lastSafe = { ...walker.pos };
  let lastResult = null;
  let measuredMm = 0; let measureHold = 0; let measureShow = 0; let tapeY = null;
  let partnerNear = false; let handT = null;
  let scraping = false;
  let stepCount = 0;
  const mate = { x: PARTNER_HOME.x, z: PARTNER_HOME.z, tx: PARTNER_HOME.x, tz: PARTNER_HOME.z, facing: Math.PI, walked: 0, follow: false };

  function screenPos(who) {
    const rect = canvas.getBoundingClientRect();
    if (who === 'player') {
      if (mode === 'work') return { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.9 };
      const p = scene.screenOf(walker.pos.x, groundY(walker.pos.x, walker.pos.z) + 2.05, walker.pos.z);
      return p;
    }
    if (who === 'foreman') return scene.screenOf(foreman.root.position.x, 2.05, foreman.root.position.z);
    const p = scene.screenOf(mate.x, surfaceY(mate.x, mate.z) + 2.05, mate.z);
    if (p.behind || p.x < rect.left || p.x > rect.right) return { x: rect.right - 120, y: rect.top + rect.height * 0.5 };
    return p;
  }

  async function mistake(name) {
    busy = true;
    input.reset();
    sound.play('mistake');
    await ui.stop(T.MISTAKE[name], T.penaltyLine(MISTAKE_SECONDS));
    busy = false;
    refresh();
  }
  const note = (key) => ui.toast(T.NOTE[key]);

  function enterWork() {
    mode = 'work'; hand = hand && inventory.has(hand) ? hand : null;
    input.setMode('work'); scene.cut();
    player.root.visible = false;
    walker.set(PLACES.bay.x, PLACES.bay.z, 0);
    refresh();
  }
  function exitWork() {
    mode = 'walk'; input.setMode('walk'); scene.cut();
    player.root.visible = true;
    view.setTool(null, null, false, 0); view.setTape(null); tapeY = null; scraping = false;
    refresh();
  }

  function finish() {
    const left = soil.leftover();
    const qualities = done.map((d) => boardQuality(d.result));
    const leftover = finish1({ soil: left, boards: qualities });
    const j = judge('job1', inventory.list());
    const s = score({ leftover, seconds: elapsed, mistakes: flow.mistakes, extraTools: j.extra.length });
    const lines = [T.RESULT.time(formatTime(elapsed))];
    lines.push(flow.mistakes || j.extra.length ? T.RESULT.penalty(flow.mistakes, j.extra.length, s.penaltySeconds) : T.RESULT.noPenalty);
    if (j.extra.length) lines.push(T.RESULT.extra(j.extra.map(toolName)));
    lines.push(T.RESULT.steel(Math.round((0.7 * left.pile + 0.3 * left.base) * 100)));
    lines.push(T.RESULT.face(Math.round(left.face * 100)));
    done.forEach((d, i) => {
      const r = d.result; const bad = [];
      if (r.gapAbove > 0.0005) bad.push(T.RESULT.boardGap(mm(r.gapAbove)));
      if (Math.min(r.kakariL, r.kakariR) < KAKARI_OK - 1e-9) bad.push(T.RESULT.boardKakari(mmDown(Math.min(r.kakariL, r.kakariR))));
      if (r.voidLeft > 0.05) bad.push(T.RESULT.boardVoid);
      if (r.wedges < 2) bad.push(T.RESULT.boardWedge);
      lines.push(T.RESULT.board(i + 1, bad.length ? bad : [T.RESULT.boardGood]));
    });
    lines.push(T.RESULT.under(formatTime(underFace)));
    lastResult = { ...s, lines, extra: j.extra, soil: left, qualities };
    sound.play('result', s.rank);
    ui.showResult({ rank: s.rank, lines });
  }

  async function act(event) {
    if (event === 'start') { sound.unlock(); flow.send('start'); input.setMode('walk'); refresh(); return; }
    if (event === 'retry') { location.reload(); return; }
    sound.unlock();
    if (busy) return;
    if (event === 'help') { ui.showHelp(T.helpFor(flow.state, {})); return; }
    if (event === 'sound') { sound.setMuted(!sound.muted); ui.setSound(!sound.muted); return; }
    if (event === 'order') { ui.showOrder(); return; }
    if (event.startsWith('hand:')) { const id = event.slice(5); hand = id === 'none' ? null : id; sound.play('click'); refresh(); return; }
    if (event.startsWith('store:toggle:')) {
      inventory.toggle(event.slice(13)); sound.play('click');
      if (hand && !inventory.has(hand)) hand = null;
      ui.updateStore(inventory.list(), TOOLS);
      return;
    }
    if (event === 'store:done') { refresh(); return; }
    if (event.startsWith('pick:')) {
      const r = flow.send(event);
      if (!r.ok) { if (r.note) note(r.note); return; }
      boardLength = boards.find((b) => b.id === flow.board).length;
      sound.play('click'); ui.close(); refresh();
      return;
    }
    if (event === 'near:office') {
      if (flow.state === 's1_brief') {
        flow.send('brief'); timing = true; sound.play('ack');
        busy = true; await ui.showOrder(); busy = false;
        refresh();
        return;
      }
      const r = flow.send('report');
      if (r.note) { note(r.note); return; }
      if (r.mistake) { await mistake(r.mistake); return; }
      ui.bubble('player', T.SPEECH.report);
      busy = true; await wait(900); ui.bubble('foreman', T.SPEECH.reportOk); await wait(1100); busy = false;
      refresh(); finish();
      return;
    }
    if (event === 'near:store') {
      const r = flow.send('store');
      if (!r.ok) { note(r.note); return; }
      ui.showStore(TOOLS, inventory.list(), icons);
      return;
    }
    if (event === 'near:boards') {
      if (flow.state === 's4_pick') ui.showBoards(measuredMm, boards.map((b) => ({ id: b.id, mm: mm(b.length) })));
      else note('measureFirst');
      return;
    }
    if (event === 'carry:call') {
      if (!flow.send('carry:call').ok) return;
      ui.bubble('player', T.SPEECH.call); sound.play('whistle');
      mate.follow = true; player.setPose('carry'); partner.setPose('carry'); carried.visible = true;
      setTimeout(() => ui.bubble('partner', T.SPEECH.callOk), 600);
      refresh();
      return;
    }
    if (event === 'carry:alone') { const r = flow.send('carry:alone'); if (r.mistake) await mistake(r.mistake); return; }
    if (event === 'near:bay') { if (flow.state === 's1_brief') { note('needBrief'); return; } enterWork(); return; }
    if (event === 'leave') { exitWork(); return; }
    if (event === 'insert:begin') {
      const r = flow.send('insert:start');
      if (!r.ok) { if (r.note) note(r.note); return; }
      fit = createBoardFit({ gap, length: boardLength, bump: soil.rowBump(flow.row) });
      soil.lockRows((flow.row + 1) * 2);
      hand = null; view.showSpare(BOARDS_TOTAL - flow.boardsDone - 1);
      refresh();
      return;
    }
    if (event === 'confirm') {
      if (!fit) return;
      const r = fit.confirm();
      if (r.redo) { note('kakariRedo'); return; }
      if (!r.ok) return;
      flow.send('insert:done'); sound.play('click');
      partnerNear = true; handT = 0.28 + Math.random() * 0.44;
      mate.x = PARTNER_NEAR.x; mate.z = PARTNER_NEAR.z; mate.tx = mate.x; mate.tz = mate.z; mate.facing = 0;
      refresh();
      return;
    }
    if (event === 'stepBack') {
      ui.bubble('player', T.SPEECH.stepBack);
      mate.tx = PARTNER_FAR.x; mate.tz = PARTNER_FAR.z;
      setTimeout(() => { partnerNear = false; ui.bubble('partner', T.SPEECH.stepBackOk); refresh(); }, 800);
      return;
    }
    if (event === 'next') {
      const row = flow.row;
      const r = flow.send('next');
      if (r.mistake) { await mistake(r.mistake); return; }
      if (!r.ok) return;
      const res = fit.result();
      done.push({ result: res });
      view.fixBoard(row, boardLength, fit.offset, res.gapAbove);
      view.setHandMark(row, boardLength, 0, null);
      fit = null; hand = null; sound.play('ack');
      refresh();
      return;
    }
    if (event.startsWith('check:')) {
      const id = event.slice(6);
      checks.add(id);
      // 浮きとはらみは、叩いた音で確かめる（空洞があると軽い音がする）
      sound.play(id === 'uki' || id === 'harami' ? (checkBad(id) ? 'hollow' : 'thud') : 'click');
      if (flow.send('check:done').ok) ui.bubble('player', T.CHECK_OK);
      refresh();
    }
  }

  // 仕上がりの確認で、その項目に不具合があるか
  function checkBad(id) {
    const rs = done.map((d) => d.result);
    if (id === 'gap') return rs.some((r) => r.gapAbove > 0.0005);
    if (id === 'kakari') return rs.some((r) => Math.min(r.kakariL, r.kakariR) < KAKARI_OK - 1e-9);
    if (id === 'uki') return rs.some((r) => r.wedges < 2);
    return rs.some((r) => r.voidLeft > 0.05);
  }

  // 右上のボタンと、帯・持ち物・道具の並びを、今の場面に合わせる
  function refresh() {
    const s = flow.state;
    const live = s !== 'intro' && s !== 'result';
    ui.setStep(mode === 'work' && T.STEP_LABEL_WORK[s] ? T.STEP_LABEL_WORK[s] : T.STEP_LABEL[s]);
    ui.setTools(live, live && s !== 's1_brief');
    ui.setChip(live && ['s6_insert', 's7_hammer', 's8_back', 's9_check', 's10_report'].includes(s) ? T.boardCount(flow.boardsDone, BOARDS_TOTAL) : '');
    const buttons = [];
    if (live && mode === 'walk') {
      const near = nearest(walker.pos);
      if (near && near.id === 'office') buttons.push({ event: 'near:office', label: s === 's1_brief' ? T.BUTTON.office : T.BUTTON.report });
      else if (near && near.id === 'store') buttons.push({ event: 'near:store', label: T.BUTTON.store });
      else if (near && near.id === 'boards') {
        if (s === 's5_carry' && !flow.carrying) buttons.push({ event: 'carry:call', label: T.BUTTON.call, kind: 'signal' }, { event: 'carry:alone', label: T.BUTTON.alone });
        else if (s === 's2_prep' || s === 's4_pick') buttons.push({ event: 'near:boards', label: T.BUTTON.boards });
      } else if (near && near.id === 'bay' && !flow.carrying) buttons.push({ event: 'near:bay', label: T.BUTTON.bay });
    } else if (live && mode === 'work') {
      if (s === 's6_insert' && !fit) buttons.push({ event: 'insert:begin', label: T.BUTTON.bringBoard, kind: 'signal' });
      if (s === 's6_insert' && fit && fit.phase === 'slide') buttons.push({ event: 'confirm', label: T.BUTTON.confirm, kind: 'signal' });
      if (s === 's7_hammer' && partnerNear) buttons.push({ event: 'stepBack', label: T.BUTTON.stepBack, kind: 'signal' });
      if (s === 's8_back') buttons.push({ event: 'next', label: flow.boardsDone >= BOARDS_TOTAL - 1 ? T.BUTTON.lastNext : T.BUTTON.next, kind: 'signal' });
      buttons.push({ event: 'leave', label: T.BUTTON.leave });
    }
    ui.setButtons(buttons);
    ui.setInventory(live && mode === 'walk' ? inventory.list().map(toolName) : null);
    ui.setHand({ visible: live && mode === 'work', items: WORK_TOOLS.filter((id) => inventory.has(id)).map((id) => ({ id, label: T.HAND_LABEL[id] })), current: hand });
  }

  // 道具が無いときの知らせ（続けて出さない）
  let lackAt = -Infinity;
  function lack(action) {
    const need = flow.lacks(action);
    if (!need) return false;
    if (performance.now() - lackAt > 1500) { lackAt = performance.now(); ui.toast(T.needTool(toolName(need))); }
    return true;
  }

  // ---- 作業の画面：指の動きを、道具と矢板の動きに直す ----
  function handleWork(w, dt) {
    const rect = canvas.getBoundingClientRect();
    const s = flow.state;
    const { TIP_A, TIP_B, MID, WALL, HOLD_Z } = view.constants;
    const row = flow.row;
    scraping = false;
    let toolPoint = null;
    const aim = w.down ? scene.wallPoint(w.x, w.y - rect.height * AIM_UP, WALL) : null;
    const perPx = (() => { const a = scene.wallPoint(rect.left + rect.width / 2, rect.top + rect.height / 2, WALL); const b = scene.wallPoint(rect.left + rect.width / 2 + 100, rect.top + rect.height / 2, WALL); return a && b ? (b.x - a.x) / 100 : 0.003; })();
    const onBoard = (p, y, margin = 0.16) => p && Math.abs(p.y - y) < margin && p.x > TIP_A - 0.35 && p.x < TIP_B + 0.35;

    if (fit && s === 's6_insert') {
      // 矢板を持つ → 片側を差し込む → 回し入れる → 左右へずらす
      if (fit.phase === 'grip' && w.tapped) {
        const ext = view.showFit(fit, row, boardLength);
        const p = scene.wallPoint(w.tapped.x, w.tapped.y, HOLD_Z);
        if (p && Math.abs(p.y - ext.y) < 0.2 && p.x > ext.left - 0.06 && p.x < ext.right + 0.06) {
          const r = fit.grip(Math.min(1, Math.max(0, (p.x - ext.left) / boardLength)));
          if (r.mistake) { flow.send('mistake:' + r.mistake); mistake(r.mistake); } else sound.play('click');
        }
      } else if (fit.phase === 'tilt' && w.down) { fit.tilt(Math.max(0, -w.dx) / 130); }
      else if (fit.phase === 'swing' && w.down) { fit.swing(Math.max(0, w.dx) / 130); if (fit.phase === 'slide') { sound.play('click'); refresh(); } }
      else if (fit.phase === 'slide' && w.down) { fit.slide(w.dx * perPx); }
    } else if (fit && s === 's7_hammer') {
      const y = boardY(row, fit.result().gapAbove);
      const striker = hand === 'kakeya' || hand === 'hammer';
      if (striker && w.tapped) {
        const p = scene.wallPoint(w.tapped.x, w.tapped.y, WALL);
        if (onBoard(p, y)) {
          const left = MID + fit.offset - boardLength / 2;
          const t = (p.x - left) / boardLength;
          let wrong = null;
          if (hand === 'hammer') wrong = 'ironHammer';
          else if (partnerNear) wrong = 'hitPeople';
          else if (handT !== null && Math.abs(t - handT) < HAND_HIT) wrong = 'hitHand';
          view.strike();
          if (wrong) { flow.send('mistake:' + wrong); mistake(wrong); }
          else {
            fit.hit(); sound.play('thud');
            if (fit.phase === 'back') { flow.send('hammer:done'); handT = null; refresh(); }
          }
        }
      } else if (!striker && w.down) {
        const p = scene.wallPoint(w.x, w.y, WALL);
        if (onBoard(p, y, 0.22)) fit.lift(dt);
      } else if (!striker && w.tapped && fit.result().gapAbove <= 0.0201) { lack('hit'); }
      if (striker && w.down) toolPoint = scene.wallPoint(w.x, w.y, WALL);
    } else if (fit && s === 's8_back') {
      const y = boardY(row);
      if ((hand === 'kensaki' || hand === 'kaku') && aim && onBoard(aim, y + BOARD_H * 0.4, 0.2)) {
        fit.fill(dt); scraping = true; toolPoint = aim;
      } else if (hand === 'kusabi' && w.tapped) {
        const p = scene.wallPoint(w.tapped.x, w.tapped.y, WALL);
        if (onBoard(p, y, 0.2)) { const side = p.x < MID ? 'left' : 'right'; if (fit.wedge(side)) { sound.play('click'); view.setWedge(row, side, 0); } }
      } else if ((hand === 'kakeya' || hand === 'hammer') && w.tapped) {
        const p = scene.wallPoint(w.tapped.x, w.tapped.y, WALL);
        for (const side of ['left', 'right']) {
          const q = view.wedgePoint(row, side);
          if (p && Math.hypot(p.x - q.x, p.y - q.y) < 0.22 && fit.drive(side)) { view.strike(); sound.play('thud'); view.setWedge(row, side, fit.wedgeState(side)); }
        }
      } else if (w.tapped && !hand) {
        if (!lack('fill')) lack('wedge');
      }
      if ((hand === 'kakeya' || hand === 'hammer' || hand === 'kusabi') && w.down) toolPoint = scene.wallPoint(w.x, w.y, WALL);
    }

    // 土を落とす・掘る・ならす（矢板を扱っていないとき。裏込めの最中は、矢板の所を除く）
    if (!toolPoint && DIG_TOOLS.includes(hand) && aim && !(fit && s === 's6_insert')) {
      const r = soil.use(hand, aim.x, aim.y, dt);
      toolPoint = aim;
      if (r.moved > 0) { scraping = true; view.crumble(aim.x, aim.y, r.moved); }
    }
    // スケールで杭の間を測る
    if (hand === 'scale' && aim && aim.x > TIP_A - 0.25 && aim.x < TIP_B + 0.25 && aim.y > BAY.bottom - 0.1 && aim.y < BAY.top + 0.1) {
      toolPoint = aim; tapeY = aim.y; measureHold += dt;
      if (measureHold >= MEASURE_HOLD) {
        measuredMm = mm(gap); measureShow = 4;
        if (flow.send('measure').ok) { sound.play('click'); refresh(); }
      }
    } else { measureHold = 0; if (measureShow <= 0) tapeY = null; }
    if (w.tapped && !hand && s === 's2_prep') lack('dig');

    view.setTool(hand, toolPoint, scraping, dt);
    view.setTape(tapeY);
    if (fit) {
      view.showFit(fit, row, boardLength);
      view.setHandMark(row, boardLength, fit.offset, s === 's7_hammer' ? handT : null);
    }
  }

  // 作業の画面で出す札（数字と、確認の印）
  function workMarks() {
    const out = [];
    const { TIP_A, TIP_B, MID, WALL } = view.constants;
    const at = (id, x, y, text, kind, event) => { const p = scene.screenOf(x, y, WALL + 0.05); out.push({ id, x: p.x, y: p.y, text, kind, event }); };
    if (measureShow > 0 && tapeY !== null) at('measure', MID, tapeY + 0.1, T.MEASURE.label(measuredMm), 'label');
    if (fit && flow.state === 's6_insert' && fit.phase === 'slide') {
      const k = fit.kakari(); const y = boardY(flow.row) - 0.2;
      const kind = (v) => (v >= KAKARI_OK - 1e-9 ? 'good' : v < KAKARI_MIN ? 'bad' : 'label');
      at('kl', TIP_A + 0.12, y, T.KAKARI.left(Math.max(0, mmDown(k.left))), kind(k.left));
      at('kr', TIP_B - 0.12, y, T.KAKARI.right(Math.max(0, mmDown(k.right))), kind(k.right));
    }
    if (fit && flow.state === 's7_hammer') at('gap', MID, boardY(flow.row) - 0.2, T.LIFT.label(mm(fit.result().gapAbove)), 'label');
    if (fit && flow.state === 's8_back') {
      const v = fit.result().voidLeft;
      at('void', MID, boardY(flow.row) - 0.2, v <= 0 ? T.BACK.done : T.BACK.label(Math.round((1 - v) * 100)), v <= 0 ? 'good' : 'label');
    }
    if (flow.state === 's9_check' || flow.state === 's10_report') {
      for (const c of T.CHECKS) {
        const p = CHECK_POINTS[c.id];
        if (checks.has(c.id)) at('c' + c.id, p.x, p.y, checkBad(c.id) ? c.ng : c.ok, checkBad(c.id) ? 'bad' : 'checked');
        else at('c' + c.id, p.x, p.y, c.label, 'check', 'check:' + c.id);
      }
    }
    return out;
  }

  function resize() { scene.resize(canvas.clientWidth, canvas.clientHeight); }
  window.addEventListener('resize', () => { resize(); refresh(); });
  resize();

  // 遊んでいる間ずっとコマ数を見張り、足りない携帯では影をやめて軽くする
  const probe = { frames: 0, sec: 0, slow: 0, fps: 0, done: false };
  function measure(rawDt) {
    if (probe.done || flow.state === 'intro') return;
    probe.frames += 1; probe.sec += rawDt;
    if (probe.sec < 2) return;
    probe.fps = probe.frames / probe.sec;
    probe.slow = probe.fps < 24 ? probe.slow + 1 : 0;
    probe.frames = 0; probe.sec = 0;
    if (probe.slow >= 2) { probe.done = true; scene.setQuality('low'); }
  }

  if (params.has('debug')) {
    window.__game = {
      flow, walker, inventory, soil, view, ui, scene, input, sound, act, boards, gap, seed, probe, done, checks,
      models: { worker: !!models.worker, hoe: !!models.hoe, tools: models.tools.size },
      get fit() { return fit; }, get mode() { return mode; }, get hand() { return hand; }, get elapsed() { return elapsed; },
      get busy() { return busy || ui.paused; }, get result() { return lastResult; }, get draws() { return scene.drawCalls(); },
      get partnerNear() { return partnerNear; }, get handT() { return handT; }, get boardLength() { return boardLength; }, get measuredMm() { return measuredMm; },
      get ext() { return fit ? view.showFit(fit, flow.row, boardLength) : null; },
      teleport(x, z, yaw = walker.yaw) { walker.set(x, z, yaw); lastSafe = { x, z }; scene.cut(); },
    };
  }

  ui.showIntro(navigator.maxTouchPoints > 0);
  refresh();

  let last = performance.now();
  let nearId = '';
  function frame(now) {
    const rawDt = (now - last) / 1000;
    const dt = Math.min(rawDt, 0.1);
    last = now;
    const stopped = document.hidden || ui.portrait() || ui.paused;
    const s = flow.state;
    if (!stopped) {
      measure(rawDt);
      if (timing && s !== 'result') elapsed += dt;
      ui.setTimer(timing ? formatTime(elapsed) : null);
      hoe.update(dt, s !== 'intro');

      if (mode === 'walk' && !ui.panel && !busy && s !== 'intro' && s !== 'result') {
        const inp = input.readWalk(dt);
        walker.step(inp, dt, { carrying: flow.carrying });
        // 動いている重機の旋回範囲
        if (inSwing(walker.pos, { ...HOE, working: true })) {
          if (flow.send('swing').mistake) { walker.set(lastSafe.x, lastSafe.z); ui.bubble('partner', T.SPEECH.swing); mistake('swing'); }
        } else if (Math.hypot(walker.pos.x - HOE.x, walker.pos.z - HOE.z) > HOE.radius + 0.5) lastSafe = { ...walker.pos };
        // 矢板を運んで、作業場所に着いた
        if (flow.carrying && Math.hypot(walker.pos.x - PLACES.bay.x, walker.pos.z - PLACES.bay.z) < 1.6 && flow.send('arrive').ok) {
          mate.follow = false; mate.tx = PARTNER_FAR.x; mate.tz = PARTNER_FAR.z;
          carried.visible = false; player.setPose(null); partner.setPose(null);
          view.showSpare(BOARDS_TOTAL); sound.play('thud');
          refresh();
        }
        const near = nearest(walker.pos);
        const id = (near ? near.id : '') + '|' + s + '|' + flow.carrying;
        if (id !== nearId) { nearId = id; refresh(); }
      } else if (mode === 'work' && !busy) {
        handleWork(input.readWork(), dt);
        if (flow.boardsDone < BOARDS_TOTAL) underFace += dt;
        measureShow = Math.max(0, measureShow - dt);
      }

      // 自分
      const py = groundY(walker.pos.x, walker.pos.z);
      player.place(walker.pos.x, py, walker.pos.z, walker.facing);
      player.walk(walker.walked * 4.2, walker.moving && mode === 'walk' ? 1 : 0);
      if (Math.floor(walker.walked / 0.75) !== stepCount) { stepCount = Math.floor(walker.walked / 0.75); if (mode === 'walk') sound.play('step'); }
      // 相方：呼ばれたら後ろを付いて来る。ふだんは決まった所へ歩く
      if (mate.follow) { mate.tx = walker.pos.x - Math.sin(walker.facing) * 1.35; mate.tz = walker.pos.z + Math.cos(walker.facing) * 1.35; }
      const ddx = mate.tx - mate.x; const ddz = mate.tz - mate.z; const dist = Math.hypot(ddx, ddz);
      const stepLen = Math.min(dist, 2.4 * dt);
      if (dist > 0.03) { mate.x += ddx / dist * stepLen; mate.z += ddz / dist * stepLen; mate.walked += stepLen; mate.facing = Math.atan2(ddx, -ddz); }
      partner.place(mate.x, surfaceY(mate.x, mate.z), mate.z, mate.follow ? walker.facing : mate.facing);
      partner.walk(mate.walked * 4.2, dist > 0.05 ? 1 : 0);
      if (carried.visible) {
        carried.position.set((walker.pos.x + mate.x) / 2, (py + surfaceY(mate.x, mate.z)) / 2 + 0.78, (walker.pos.z + mate.z) / 2);
        carried.rotation.y = Math.atan2(-(mate.z - walker.pos.z), mate.x - walker.pos.x);
      }

      view.syncSoil();
      view.update(dt);
      if (mode === 'work') scene.work(VIEW, dt); else scene.follow({ x: walker.pos.x, y: py, z: walker.pos.z }, walker.yaw, dt);
      sound.spray(scraping && mode === 'work', 5);
      sound.engine(1.2, s !== 'intro' && s !== 'result' && Math.hypot(walker.pos.x - HOE.x, walker.pos.z - HOE.z) < 14);
    }
    if (stopped) sound.spray(false, 5);
    ui.setStick(mode === 'walk' && !stopped ? input.stick : { active: false });
    ui.setMarks(mode === 'work' && !ui.paused ? workMarks() : []);
    ui.update();
    scene.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
