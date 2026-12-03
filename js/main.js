// 部品をつなぐ所。進行（flow）の結果を、画面の動きに直す。

import * as THREE from '../vendor/three.module.min.js';
import * as T from './text.js';
import { createFlow, BOARDS_TOTAL, UNSAFE, UNSAFE_LIMIT } from './flow.js';
import { PLACES, HOE, PIT, RAMP, BLOCKS, REACH, TOOL_SPOT, groundY, surfaceY, zoneOf, inSwing, nearest, crossesBar } from './world.js';
import { createWalker } from './walk.js';
import { TOOLS, GEAR, CARRY_MAX, createInventory, judge, judgeGear, toolName } from './tools.js';
import { BAY, createSoil, rectOf, pileId } from './soil.js';
import { gapFor, fits, createBoardFit, createBattens, boardQuality, KAKARI_OK, KAKARI_MIN, BOARD_H } from './board.js';
import { createCut, STANCES } from './cut.js';
import { finish1, score, formatTime, MISTAKE_SECONDS, EXTRA_SECONDS } from './score.js';
import { createScene, webglAvailable } from './scene.js';
import { buildSite } from './site.js';
import { createCrossing } from './crossing.js';
import { makePerson, makeHoe } from './actors.js';
import { loadModels, personFromModel, hoeFromModel, toolIcons, stockStore } from './assets.js';
import { createWorkView, VIEW, CHECK_POINTS, boardY, sideCam } from './workview.js';
import { createCutView, CUT_VIEW, STANCE_VIEW } from './cutview.js';
import { createInput } from './input.js';
import { createUI } from './ui.js';
import { createSound } from './sound.js';
import { createLevelJob } from './job2.js';
import { createPumpJob } from './job3.js';
import { debugAllowed } from './debugflag.js';
import { tapTarget, tapEvent } from './tap.js';
import { nextHand } from './choice.js';
import { shoulderCarry } from './carry.js';
import { goalFor } from './guide.js';
import { routeTo, pathLength } from './route.js';
import { createGuideView } from './guideview.js';
import { createSafety, toolsAward, gearAward } from './safety.js';

const canvas = document.getElementById('stage');
const uiRoot = document.getElementById('ui');

const WORK_TOOLS = ['kensaki', 'kaku', 'tsuruhashi', 'dobera', 'scale', 'kakeya', 'hammer', 'kusabi', 'tsukibo', 'sangi', 'kanazuchi'];
const SHOVELS = ['kensaki', 'kaku', 'tsuruhashi'];   // 画面を押した回数だけ掘る道具
// 朝の円陣（ツールボックスミーティング）の立ち位置。自分は南側で、現場指示者と向かい合う
const START = { x: -10.5, z: -4.7, yaw: 0 };
const CIRCLE = {
  foreman: { x: -10.5, z: -7.7, facing: Math.PI },
  partner: { x: -9.0, z: -5.6, facing: -Math.PI / 2 },
  crew1: { x: -12.0, z: -6.2, facing: Math.PI / 2 },
  crew2: { x: -9.3, z: -7.4, facing: -Math.PI * 0.75 },
};
const PARTNER_PATH = [{ x: -8.0, z: -4.6 }, { x: -8.0, z: 6.7 }, { x: 9.8, z: 6.7 }, { x: 9.8, z: 10.7 }];   // 円陣のあと、安全通路を通って作業台のそばへ
const PARTNER_HOME = { x: 9.8, z: 10.7 };        // 相番者は、作業台のそばで待っている
const PANEL_SPOT = { x: 6.9, z: 10.5 };          // 分電盤の前
const PARTNER_HOLD = { x: 10.42, z: -6.38 };     // 矢板を持っている位置（画面に入る所）
const PARTNER_SIDE = { x: 12.4, z: -5.2 };       // 作業場所のわきで待つ位置
const AIM_UP = 0.15;                             // 指より上に道具を出す（画面の高さに対する割合）
const HANDS_HOLD = [0.3, 0.7];                   // 相番者が矢板を持っている所
const HANDS_CLEAR = [0.05, 0.95];                // 手を逃がしたあと（端のほう）
const HAND_HIT = 0.09;                           // 手のそばとみなす幅（矢板の長さに対する割合）
const MEASURE_HOLD = 0.45;                       // スケールを当てて数字が出るまでの秒数
const FILL_STROKE = 0.6;                         // 裏込め：スコップ1回ぶん
const DEPTHS = ['deep', 'ok', 'shallow'];
const VAN_LENGTH = 4.7;                          // バンの全長（m）
const VAN_DOOR_OPEN = -1.5;                      // バックドアを上へ開ききったときの rotation.x
const GLANCE_SECONDS = 1.0;                      // 左右を確かめるとき、視点を振っている時間
const DUMP_HALF = 2.7;                           // ダンプの長さの半分
const DUMP_SPEED = 6;                            // 走ってくるダンプの速さ（m/秒）
const BOSS_RUN = 7;                             // 元請けが走ってくる距離（m）
// 相番者が、円陣のあとで行く持ち場。作業③は、掘削の西の縁（ホースと電工ドラムの所）
const MATE_HOME = { job1: PARTNER_HOME, job2: PARTNER_HOME, job3: { x: 2.3, z: 4.9 } };
const PARTNER_ROUTE = {
  job1: PARTNER_PATH, job2: PARTNER_PATH,
  job3: [{ x: -8.0, z: -4.6 }, { x: -8.0, z: 6.7 }, { x: -2.0, z: 6.7 }, { x: -2.0, z: 5.0 }, MATE_HOME.job3],
};
// 相番者が、持ち場から分電盤へ行く道（帰りは逆にたどる）。安全通路の口を通る
const PANEL_ROUTE = {
  job1: [PANEL_SPOT], job2: [PANEL_SPOT],
  job3: [{ x: -2.0, z: 5.0 }, { x: -2.0, z: 6.7 }, { x: 6.5, z: 6.7 }, { x: 6.5, z: 8.2 }, PANEL_SPOT],
};
// 円陣のあと、ほかの作業員が行く持ち場（安全通路を通って行く）。pose：着いてからの腕の形
const CREW_WORK = [
  { id: 'crew1', path: [{ x: -8.0, z: -4.6 }, { x: -8.0, z: 6.7 }, { x: 6.5, z: 6.7 }, { x: 6.5, z: 8.2 }, { x: 3.5, z: 10.6 }, { x: -4.0, z: 10.9 }], facing: Math.PI, pose: 'work' },   // H形鋼の置き場で、資材の片付け
  { id: 'crew2', path: [{ x: -11.5, z: -3.95 }], facing: -Math.PI / 2, pose: 'raise' },                                                                                               // 車両通路のわきで、ダンプの誘導
];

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
  const debug = debugAllowed(location.search, location.hostname);   // 確認用の入口は、手元のパソコンで開いたときだけ
  const unsafeLimit = debug && params.has('nolimit') ? Infinity : UNSAFE_LIMIT;   // 確認用：退場にしない
  const fast = debug && params.has('fast');                // 確認用：円陣の会話を速く進める
  const soil = createSoil(seed);
  const gap = gapFor(seed);
  const inventory = createInventory();          // いま持って歩いている道具（倉庫の物）
  const stash = { bench: [], bay: [] };         // 作業場所に置いてある道具
  const worn = [];                              // 身に着けている装備と腰道具（車の物）
  const done = [];                 // はめ終わった矢板 {result}
  const checks = new Set();
  let fit = null;                  // いま扱っている矢板
  let cut = createCut();           // 矢板を切る作業
  let cutLength = 0;               // 切り終えた矢板の長さ
  let boardLength = 0;
  let powered = false;             // 電工ドラムが分電盤につながっているか
  let mode = 'walk';               // 'tbm'（朝の円陣）｜'walk'｜'work'（杭の間）｜'cut'（作業台）｜'jobview'（作業②・③の、決まった視点の画面）
  let job = 'job1';                // 選んだ作業
  let J = null;                    // 作業②・③のつなぎ役（job2.js / job3.js）。作業①のときは null
  const spent = [];                // 倉庫から持って行って、現場に据えた・使い切った道具（持ち物からは外す）
  const walker = createWalker(START);
  // 縦桟木（左右に当てたか）、1次分の最下段への釘止め、1次分の緩んだくさび
  const batten = createBattens(BOARDS_TOTAL);      // 縦桟木（3枚とも入れ終わってから止める）
  const battens = batten.placed;
  const lap = batten.lap;
  const old = { side: seed % 2 ? 'left' : 'right', hits: 0 };

  // 相番者（相方）。path：歩いて行く先の並び。task：頼まれて分電盤へ行っている間の段取り
  const mate = { x: CIRCLE.partner.x, z: CIRCLE.partner.z, tx: CIRCLE.partner.x, tz: CIRCLE.partner.z, facing: CIRCLE.partner.facing, walked: 0, follow: false, task: null, timer: 0, path: [] };
  const mateClose = () => !mate.follow && !mate.task && mate.path.length === 0 && zoneOf(walker.pos.x, walker.pos.z) === 'ground' && surfaceY(mate.x, mate.z) === 0 && Math.hypot(walker.pos.x - mate.x, walker.pos.z - mate.z) < REACH;
  // いまいる作業場所（そこに置いてある道具が使える）
  function placeNow() {
    if (J) return null;
    if (mode === 'cut') return 'bench';
    if (mode === 'work') return 'bay';
    const near = nearest(walker.pos);
    if (near && (near.id === 'bench' || near.id === 'bay')) return near.id;
    return mateClose() ? 'bench' : null;
  }
  // その道具が手元にあるか（身に着けている、持っている、または、いまいる作業場所に置いてある）
  const hasTool = (id) => { const p = placeNow(); return worn.includes(id) || inventory.has(id) || (!!p && stash[p].includes(id)); };
  const allTaken = () => [...new Set([...inventory.list(), ...stash.bench, ...stash.bay, ...spent])];
  const consume = (id) => { if (inventory.has(id)) { inventory.remove(id); spent.push(id); } };
  const heavy = () => inventory.list().length > CARRY_MAX;

  const flow = createFlow({
    has: hasTool,
    grooveBlocked: (row) => soil.grooveBlocked(row),
    faceBlocked: (row) => soil.faceBlocked(row),
    fits: () => fits(cutLength, gap),
    wedges: () => (fit ? fit.wedges() : 0),
    nailed: () => batten.done(),
    checked: () => checks.size === T.CHECKS.length,
    jobDone: () => !!J && J.done(),
  });
  soil.setLimit(2);                               // はじめは、矢板1枚分（2段）だけ掘ってよい
  const scene = createScene(canvas);
  // 模型（作業員・バックホウ・道具）。読めなかった物は、箱で組んだ仮の形を使う
  const loading = document.createElement('div');
  loading.className = 'fatal'; loading.textContent = T.LOADING;
  uiRoot.append(loading);
  const models = await loadModels();
  const site = buildSite(models.props);
  scene.add(site);
  // 走ってくるダンプ（車両通路を、確かめずに渡ったときに出る）。模型の前は -x
  const runner = site.userData.dump ? site.userData.dump.clone(true) : (() => {
    const g = new THREE.Group();
    const part = (w, h, d, color, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color })); m.position.set(x, y, 0); g.add(m); };
    part(3.4, 1.2, 2.0, 0x4a7a3a, 0.9, 1.4); part(1.6, 1.8, 2.0, 0xe8e8e4, -1.8, 1.3);
    return g;
  })();
  runner.visible = false; scene.add(runner);
  const person = (model, box) => (models.worker ? personFromModel(models.worker, model) : makePerson(box));
  const player = person({}, { vest: 0xf2c21a });
  const foreman = person({ vest: 0x2fa35c, helmet: 0xf4f4f0, wear: 0x2f3a4a }, { vest: 0x1e8e4e, wear: 0x2f3a4a, armband: 0xc0392b });
  const partner = person({ vest: 0xf28c28 }, { vest: 0xf28c28 });
  const crew = [person({ vest: 0xe4e81c, wear: 0x4a4f3c }, { vest: 0xe4e81c }), person({ vest: 0xe4e81c, wear: 0x5a4636 }, { vest: 0xe4e81c })];
  const hoe = models.hoe ? hoeFromModel(models.hoe) : makeHoe();
  hoe.root.position.set(HOE.x, -PIT.depth, HOE.z);
  foreman.place(CIRCLE.foreman.x, 0, CIRCLE.foreman.z, CIRCLE.foreman.facing);
  crew[0].place(CIRCLE.crew1.x, 0, CIRCLE.crew1.z, CIRCLE.crew1.facing);
  crew[1].place(CIRCLE.crew2.x, 0, CIRCLE.crew2.z, CIRCLE.crew2.facing);
  // 元請け（不安全行動が3回になると、赤い顔で走ってくる）
  const boss = person({ vest: 0x2456a6, wear: 0x2456a6, helmet: 0xffffff, skin: 0xd02a1e }, { vest: 0x2456a6, wear: 0x2456a6, helmet: 0xffffff });
  boss.root.visible = false; boss.root.scale.setScalar(1.06);
  scene.add(player.root, foreman.root, partner.root, crew[0].root, crew[1].root, hoe.root, boss.root);
  // 立ち位置を選ぶときに出す、半透明の人（体を逃がした左・丸のこの真後ろ・体を逃がした右）
  const ghosts = STANCES.map((where) => {
    const p = person({}, { vest: 0xf2c21a });
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 });
    p.root.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
    p.setPose('work');
    p.root.visible = false;
    scene.add(p.root);
    return { where, person: p, mat };
  });
  // バン（装備と腰道具を積んである）。バックドアは、装備を出すときに上へ開ける
  const vanBox = BLOCKS.find((b) => b.id === 'car');
  const van = models.props.has('Van') ? models.props.get('Van').clone(true) : null;
  const vanDoor = van ? van.getObjectByName('Van_BackDoor') : null;
  const vanState = { open: 0, target: 0 };
  if (van) {
    van.position.set((vanBox.x0 + vanBox.x1) / 2, 0, vanBox.z1 - VAN_LENGTH / 2);
    van.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(van);
  }
  // ホースバンド（模型が無いので、その場で作る）
  if (!models.tools.has('band')) {
    const band = new THREE.Group(); const steel = new THREE.MeshLambertMaterial({ color: 0xc4c8cc });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 18), steel); ring.rotation.x = Math.PI / 2; ring.position.y = 0.012; band.add(ring);
    const screw = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.018, 0.016), steel); screw.position.set(0.05, 0.014, 0); band.add(screw);
    models.tools.set('band', band); models.iconTools.set('band', band);
  }
  scene.three.renderer.localClippingEnabled = true;      // くさびの、フランジの裏へ入った分を描かないため
  const view = createWorkView(soil, models.tools);
  const cutView = createCutView(models.tools);
  scene.add(view.root, cutView.root);
  view.setOldWedge(old.side, 0);
  const storeBox = BLOCKS.find((b) => b.id === 'store');
  scene.add(stockStore(models.tools, { x0: storeBox.x0, x1: storeBox.x1, z0: storeBox.z0, z1: storeBox.z1 }));
  const icons = toolIcons(models.iconTools);
  const carried = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, BOARD_H), new THREE.MeshLambertMaterial({ color: 0xd0aa6c }));
  carried.castShadow = true; carried.visible = false;
  scene.add(carried);

  const input = createInput(canvas);
  const sound = createSound(window.AudioContext || window.webkitAudioContext || null);
  const ui = createUI(uiRoot, (event) => act(event), { screenPos });

  let hand = null;                 // 作業の画面で手に持っている道具
  let elapsed = 0;                 // かかった時間（秒）。指示を受けてから報告まで
  let timing = false;
  let underFace = 0;               // 素掘りの面の前にいた時間
  let busy = false;                // 文を出して止めている・切り替えの途中
  let tbmAsk = false;              // 円陣で、丸のこの資格を聞かれている所
  let gearWarned = false;          // 装備が足りないまま作業を始めようとして、止められたか
  let gearDone = false;            // 車で、装備の画面を一度閉じたか（ガイドが、車の次へ進む）
  const safety = createSafety();   // 安全スコア（安全な行いで増える）
  const toolAwarded = [];          // 「道具よし」の点を付けた道具
  const guideView = createGuideView();
  scene.add(guideView.root);
  let guide = null;                // 今のガイド：{ key, text, at, path }
  let guideFrom = null; let guideKey = ''; let guideWait = 0;
  let lastSafe = { ...walker.pos };     // 旋回範囲の外にいた、最後の場所
  let lastOff = { ...walker.pos };      // のり面の外にいた、最後の場所
  let lastResult = null;
  let measuredMm = 0; let measureHold = 0; let measureShow = 0; let tapeY = null;
  let hands = null;                // 矢板を持っている相番者の手の位置（叩く場面）
  let handsClear = false;          // 「手を逃がして」と声をかけたか
  let bossAt = null;               // 元請けが走ってくる途中の位置
  const crossing = createCrossing();   // 車両通路を渡るときの決まり（一旦停止・左右の確認）
  let crossKey = '';
  let glance = null;               // 左右を見ている途中：{ side：+1＝右・-1＝左, t, hold }
  let dumpRun = null;              // ダンプが走ってくる途中
  const glanceYaw = () => (!glance ? 0 : glance.hold ? glance.side * 1.05 * Math.min(1, glance.t / 0.25) : glance.side * 1.2 * Math.sin(Math.PI * Math.min(1, glance.t / GLANCE_SECONDS)));
  let lastCutStep = '';            // 切る手順の、いま出している段
  let viewSide = null;             // 溝をのぞく視点（'A'｜'B'）。null＝正面
  let scraping = false;
  let stepCount = 0;
  let cutDrag = null;              // 切る場面で、いま指で動かしている物（'mark'｜'board'）
  let feedAmount = 0; let feedTime = 0;    // 丸のこを送った量と時間（少しずつまとめて、速さを見る）
  let cutMoved = false;            // 今の押しで、線か板を動かしたか（動かしたら、離しても「押した」ことにしない）

  function screenPos(who) {
    const rect = canvas.getBoundingClientRect();
    if (who === 'player') {
      if (mode === 'work' || mode === 'cut') return { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.9 };
      return scene.screenOf(walker.pos.x, groundY(walker.pos.x, walker.pos.z) + 2.05, walker.pos.z);
    }
    if (who === 'foreman') return scene.screenOf(foreman.root.position.x, 2.05, foreman.root.position.z);
    if (who === 'boss') return scene.screenOf(boss.root.position.x, boss.root.position.y + 2.2, boss.root.position.z);
    if (who === 'hoe') return scene.screenOf(hoe.root.position.x, hoe.root.position.y + 2.9, hoe.root.position.z);
    const p = scene.screenOf(mate.x, surfaceY(mate.x, mate.z) + 2.05, mate.z);
    if (p.behind || p.x < rect.left || p.x > rect.right) return { x: rect.right - 120, y: rect.top + rect.height * 0.5 };
    return p;
  }

  async function mistake(name) {
    const unsafe = UNSAFE.includes(name);
    if (unsafe && flow.unsafe >= unsafeLimit) return eject();
    busy = true;
    input.reset();
    sound.play('mistake');
    await ui.stop(T.MISTAKE[name], T.penaltyLine(MISTAKE_SECONDS) + (unsafe ? '　' + T.unsafeLine(flow.unsafe, UNSAFE_LIMIT) : ''));
    busy = false;
    refresh();
  }
  // 立ち位置が悪いまま切った：丸のこがキックバックして、けがをする（労災事故で終わり）
  async function kickback() {
    busy = true;
    input.reset();
    sound.play('mistake'); sound.play('thud');
    ui.flash();
    refresh();
    await wait(fast ? 150 : 1300);          // 丸のこが跳ね返るのを見せる
    busy = false;
    badEnd('kickback');
  }
  // 車両通路の手前で止まって、右・左を確かめる（視点もそちらへ振る）
  function lookSide(side) {
    const r = crossing.check(side);
    if (r.note) { note(r.note); return; }
    if (!r.ok) return;
    glance = { side: side === 'right' ? 1 : -1, t: 0 };
    ui.bubble('player', side === 'right' ? T.SPEECH.lookRight : T.SPEECH.lookLeft);
    sound.play(r.clear ? 'ack' : 'click');
    player.setPose('raise'); setTimeout(() => player.setPose(null), 700);
    refresh();
  }
  // 一旦停止も左右の確認もせずに車両通路へ入った：ダンプが走ってきて接触する（労災事故で終わり）
  async function dumpHit() {
    if (busy || dumpRun) return;
    busy = true;
    input.reset();
    const run = crossing.dumpRun(walker.pos, BLOCKS.find((b) => b.id === 'dump'), DUMP_HALF);
    runner.rotation.y = run.from === 'east' ? 0 : Math.PI;
    runner.position.set(run.startX, 0, run.z);
    runner.visible = true;
    sound.play('horn');
    // 来るほうへ、視点を振る
    const fx = Math.sin(walker.yaw); const fz = -Math.cos(walker.yaw);
    const side = (fx * 0 - fz * (run.startX - walker.pos.x)) >= 0 ? 1 : -1;
    glance = { side, t: 0, hold: true };
    await new Promise((res) => { dumpRun = { ...run, done: res }; });
    sound.play('thud'); ui.flash();
    await wait(fast ? 80 : 650);
    busy = false;
    badEnd('hit');
  }
  // 不安全行動が3回：元請けが鬼の形相で飛んできて、退場を言い渡す
  async function eject() {
    if (bossAt) return;
    busy = true;
    input.reset();
    if (mode !== 'walk') exitWork();
    // 走ってくる向き：自分と同じ高さの地面が続いている向きを選び、そちらを向く（掘削の底では、壁の向こうから来ないように）
    const px = walker.pos.x; const pz = walker.pos.z; const py0 = surfaceY(px, pz);
    // yaw の向きを見たときの、元請けの出る所（斜め前の遠く）と止まる所（斜め前の近く）
    const route = (yaw) => {
      const fx = Math.sin(yaw); const fz = -Math.cos(yaw);                   // 画面の奥の向き。右は (-fz, fx)
      return { sx: px + fx * BOSS_RUN - fz * 2.6, sz: pz + fz * BOSS_RUN + fx * 2.6, tx: px + fx * 1.7 - fz * 0.9, tz: pz + fz * 1.7 + fx * 0.9 };
    };
    const clear = (yaw) => {
      const r = route(yaw);
      for (let i = 0; i <= 10; i++) {
        const x = r.sx + (r.tx - r.sx) * i / 10; const z = r.sz + (r.tz - r.sz) * i / 10;
        if (Math.abs(surfaceY(x, z) - py0) > 0.3) return false;
        if (BLOCKS.some((b) => x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3)) return false;
      }
      return true;
    };
    const yaw = [0, Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4, -Math.PI / 4, Math.PI * 0.75, -Math.PI * 0.75].map((t) => walker.yaw + t).find(clear);
    if (yaw !== undefined) { walker.set(px, pz, yaw); scene.cut(); }
    const r = route(walker.yaw);
    bossAt = { x: r.sx, z: r.sz, tx: r.tx, tz: r.tz, y: surfaceY(r.sx, r.sz), walked: 0, facing: 0, done: null };
    boss.root.visible = true; boss.setPose('raise');
    sound.play('mistake'); sound.play('whistle');
    await new Promise((res) => { bossAt.done = res; setTimeout(() => ui.bubble('boss', T.SPEECH.boss, fast ? 400 : 1600), fast ? 0 : 250); });
    await wait(fast ? 60 : 700);
    busy = false;
    badEnd('ejected');
  }
  // 安全な行いができた：安全スコアを足して、演出を出す（1回きりの物の2回目は、何もしない）
  function plus(id) {
    const n = safety.add(id);
    if (n <= 0) return;
    ui.setSafety(safety.score);
    ui.plus(n, T.SAFE_WORD[id]);
    sound.play('plus');
  }
  // 次に行く所（歩いているときだけ）。行き先と、そこですることの一言
  function guideGoal() {
    const g = goalFor({
      job, state: flow.state, worn, held: J ? [...inventory.list(), ...spent] : inventory.list(), stash,
      gearDone, powered, mateBusy: !!mate.task, carrying: flow.carrying, jplace: J ? J.guide() : null,
    });
    if (!g) return null;
    const at = g.point || (g.place === 'mate' ? { x: mate.x, z: mate.z, level: 'ground' } : PLACES[g.place]);
    return { key: g.key + ':' + (g.place || 'point'), at, text: g.key === 'job' ? J.label() : T.GUIDE[g.key] };
  }
  // ガイドを今の場面に合わせる。道順は、動いたとき・行き先が変わったとき・少し時間がたったときに引き直す
  function updateGuide(dt, on) {
    const g = on ? guideGoal() : null;
    if (!g) { guide = null; guideKey = ''; guideView.set(null, null); ui.setGuide(null); guideView.update(dt); return; }
    guideWait -= dt;
    const moved = !guideFrom || Math.hypot(walker.pos.x - guideFrom.x, walker.pos.z - guideFrom.z) > 0.5;
    if (!guide || g.key !== guideKey || moved || guideWait <= 0) {
      const working = !J || J.hoeWorking();
      const avoid = working ? [{ x: hoe.root.position.x, z: hoe.root.position.z, r: HOE.radius + 0.4 }] : [];
      guide = { ...g, path: routeTo(walker.pos, g.at, { avoid }) };
      guideKey = g.key; guideFrom = { ...walker.pos }; guideWait = 0.5;
    } else { guide.at = g.at; guide.text = g.text; }
    if (guide.path) guide.path[0] = { x: walker.pos.x, z: walker.pos.z };
    const left = guide.path ? pathLength(guide.path) : Math.hypot(walker.pos.x - g.at.x, walker.pos.z - g.at.z);
    guideView.set(g.at, guide.path);
    ui.setGuide(g.text, left);
    guideView.update(dt);
  }
  // 手順の間違い：数えて、止めて理由を見せる
  const wrong = (name) => { flow.send('mistake:' + name); return mistake(name); };
  const note = (key) => ui.toast(T.NOTE[key]);
  // 悪い結末（労災事故・現場退場）：そこで終わり
  function badEnd(kind) {
    if (!flow.send('bad:' + kind).ok) return;
    input.reset();
    if (kind !== 'kickback') { mode = 'walk'; player.root.visible = true; }
    lastResult = { bad: kind, rank: null, mistakes: flow.mistakes };
    sound.play('mistake'); sound.play('result', 'E');
    refresh();
    ui.showBad(kind === 'kickback' ? { ...T.BAD.kickback, lines: [T.KICK_LINE[cut.stance], ...T.BAD.kickback.lines] } : T.BAD[kind]);
  }

  // ---- 朝の円陣（ツールボックスミーティング）：有資格者の確認 → 自己申告 → 作業指示 ----
  const beat = (ms) => wait(fast ? 40 : ms);
  const say = async (who, text, ms) => { ui.bubble(who, text, fast ? 200 : ms); await beat(ms + 300); };
  async function tbm() {
    busy = true;
    await beat(500);
    if (job !== 'job1') {
      // 作業②・③：聞かれて答える所は無い。話を聞いて、そのまま作業指示へ
      for (const [who, text] of T.TBM_TALK[job]) {
        const p = who === 'partner' ? partner : who === 'player' ? player : null;
        if (p) p.setPose('raise');
        await say(who, text, 1400 + text.length * 60);
        if (p) p.setPose(null);
      }
      await giveOrder();
      return;
    }
    await say('foreman', T.TBM.open, 2400);
    await say('foreman', T.TBM.askPower, 2200);
    partner.setPose('raise');
    await say('partner', T.TBM.yes, 1600);
    partner.setPose(null);
    await say('foreman', T.TBM.givePower, 2000);
    ui.bubble('foreman', T.TBM.askSaw, fast ? 200 : 3000);
    await beat(900);
    busy = false; tbmAsk = true;
    refresh();
  }
  async function afterDeclare() {
    flow.send('declare');
    busy = true; refresh();
    player.setPose('raise');
    await say('player', T.TBM.yes, 1500);
    player.setPose(null);
    await say('foreman', T.TBM.giveSaw, 2000);
    await giveOrder();
  }
  // 作業指示を受けて、歩き始める。円陣は解散して、それぞれの持ち場へ行く
  async function giveOrder() {
    flow.send('brief'); timing = true; sound.play('ack');
    await ui.showOrder(T.ORDERS[job]);
    busy = false; mode = 'walk'; input.setMode('walk');
    mate.path = PARTNER_ROUTE[job].map((p) => ({ ...p }));       // 相番者は、持ち場へ歩いて行く
    for (const n of npcs) { n.path = n.work.path.map((p) => ({ ...p })); Object.assign(n.block, { x0: 999, x1: 999, z0: 999, z1: 999 }); }
    refresh();
  }

  // 安全長靴と切創手袋を着けていないと、作業を始められない（1回は間違いとして止める）
  function gearReady() {
    if (worn.includes('nagagutsu') && worn.includes('tebukuro')) return true;
    if (gearWarned) return true;
    gearWarned = true;
    wrong('noGear');
    return false;
  }
  function enterWork() {
    if (!gearReady()) return;
    mode = 'work'; viewSide = null; hand = hand && hasTool(hand) ? hand : null;
    input.setMode('work'); scene.cut();
    player.root.visible = false;
    walker.set(PLACES.bay.x, PLACES.bay.z, 0);
    refresh();
  }
  function enterCut() {
    if (!gearReady()) return;
    mode = 'cut'; cutDrag = null;
    input.setMode('work'); scene.cut();
    player.root.visible = false;
    walker.set(PLACES.bench.x, PLACES.bench.z, 0);
    refresh();
  }
  // 作業②・③の、決まった視点の画面（釜場でポンプを据える・基準の杭で受光器を合わせる）へ入る
  function enterView() {
    mode = 'jobview'; hand = null;
    input.setMode('work'); scene.cut();
    player.root.visible = false;
    refresh();
  }
  function exitWork() {
    if (mode === 'jobview' && J && J.onLeave) J.onLeave();
    mode = 'walk'; viewSide = null; input.setMode('walk'); scene.cut();
    player.root.visible = true;
    view.setTool(null, null, false, 0); view.setTape(null); tapeY = null; scraping = false;
    refresh();
  }

  // 作業②・③の結果
  function finishJob() {
    const f = J.finish();
    const j = judge(job, allTaken());
    const g = judgeGear(worn, job);
    const s = score({ leftover: f.leftover, seconds: elapsed, mistakes: flow.mistakes, extraTools: j.extra.length + g.wrong.length, job });
    const lines = [T.RESULT.time(formatTime(elapsed)), T.RESULT.safety(safety.score)];
    lines.push(flow.mistakes || j.extra.length ? T.RESULT.penalty(flow.mistakes, j.extra.length, flow.mistakes * MISTAKE_SECONDS + j.extra.length * EXTRA_SECONDS) : T.RESULT.noPenalty);
    if (j.extra.length) lines.push(T.RESULT.extra(j.extra.map(toolName)));
    if (g.wrong.length) lines.push(T.RESULT.gear(g.wrong.map(toolName), g.penaltySeconds));
    lines.push(...f.lines);
    lastResult = { ...s, lines, extra: j.extra, wrongGear: g.wrong, safety: safety.score };
    sound.play('result', s.rank);
    ui.showResult({ rank: s.rank, lines });
  }
  function finish() {
    if (J) { finishJob(); return; }
    const left = soil.leftover();
    const qualities = done.map((d) => boardQuality(d.result));
    const leftover = finish1({ soil: left, boards: qualities });
    const j = judge('job1', allTaken());
    const g = judgeGear(worn);
    const s = score({ leftover, seconds: elapsed, mistakes: flow.mistakes, extraTools: j.extra.length + g.wrong.length });
    const lines = [T.RESULT.time(formatTime(elapsed)), T.RESULT.safety(safety.score)];
    lines.push(flow.mistakes || j.extra.length ? T.RESULT.penalty(flow.mistakes, j.extra.length, flow.mistakes * MISTAKE_SECONDS + j.extra.length * EXTRA_SECONDS) : T.RESULT.noPenalty);
    if (j.extra.length) lines.push(T.RESULT.extra(j.extra.map(toolName)));
    if (g.wrong.length) lines.push(T.RESULT.gear(g.wrong.map(toolName), g.penaltySeconds));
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
    lastResult = { ...s, lines, extra: j.extra, wrongGear: g.wrong, soil: left, qualities, safety: safety.score };
    sound.play('result', s.rank);
    ui.showResult({ rank: s.rank, lines });
  }

  // 道具が無いときの知らせ（続けて出さない）。足りなければ true
  let lackAt = -Infinity;
  function lack(action) {
    const need = flow.lacks(action);
    if (!need) return false;
    if (performance.now() - lackAt > 1500) { lackAt = performance.now(); ui.toast(T.needTool(toolName(need))); }
    return true;
  }
  // 作業場所で、道具を「置く・持つ」板に出す並び
  const stashItems = (place) => TOOLS.filter((t) => inventory.has(t.id) || stash[place].includes(t.id));
  // 道具置き場に置いてある道具を、シートの上に並べて見せる
  const LONG = ['dobera', 'kensaki', 'kaku', 'joren', 'tsuruhashi', 'bar', 'kakeya', 'hammer', 'tsukibo', 'sangi', 'kusabi'];   // 柄の長い物は寝かせる
  const stashGroups = { bench: new THREE.Group(), bay: new THREE.Group() };
  scene.add(stashGroups.bench, stashGroups.bay);
  function syncStash(place) {
    const group = stashGroups[place]; const r = TOOL_SPOT[place];
    while (group.children.length) group.remove(group.children[0]);
    stash[place].forEach((id, i) => {
      const model = models.tools.get(id);
      if (!model) return;
      const o = model.clone(true);
      const col = i % 5; const rowN = Math.floor(i / 5);
      if (LONG.includes(id)) { o.rotation.x = Math.PI / 2; o.position.set(r.x0 + 0.2 + col * 0.3, r.y + 0.06, r.z0 + 0.1 + rowN * 0.05); }
      else o.position.set(r.x0 + 0.25 + col * 0.3, r.y + 0.03, r.z0 + 0.3 + rowN * 0.4);
      group.add(o);
    });
  }
  // 縦桟木を、いま扱っている矢板の段まで伸ばして見せる
  function syncBattens() { for (const side of ['left', 'right']) if (battens[side]) view.setBatten(side, BOARDS_TOTAL - 1); }

  // 円陣のあと、持ち場へ歩いて行く作業員
  const npcs = CREW_WORK.map((work, i) => {
    const c = CIRCLE[work.id];
    return { person: crew[i], work, x: c.x, z: c.z, facing: c.facing, walked: 0, path: [], arrived: false, blocked: false, t: i * 2.3, block: BLOCKS.find((b) => b.id === work.id) };
  });
  function stepNpc(n, dt) {
    if (n.path.length) {
      const to = n.path[0]; const dx = to.x - n.x; const dz = to.z - n.z; const d = Math.hypot(dx, dz);
      const st = Math.min(d, (fast ? 9 : 2.2) * dt);
      if (d > 0.03) { n.x += dx / d * st; n.z += dz / d * st; n.walked += st; n.facing = Math.atan2(dx, -dz); }
      if (d <= 0.05) { n.path.shift(); if (!n.path.length) { n.arrived = true; n.facing = n.work.facing; } }
      n.person.walk(n.walked * 4.2, n.path.length ? 1 : 0);
    } else if (n.arrived) {
      // 着いたら、その場の仕事をする（誘導は、ときどき手を上げる）。通れない物としても置く（自分が重なっていない間に）
      n.t += dt;
      const pose = n.work.pose === 'raise' ? (n.t % 6 < 1.8 ? 'raise' : null) : n.work.pose;
      if (n.person.pose !== pose) n.person.setPose(pose);
      if (!n.blocked && Math.hypot(walker.pos.x - n.x, walker.pos.z - n.z) > 1.3) { n.blocked = true; Object.assign(n.block, { x0: n.x - 0.3, x1: n.x + 0.3, z0: n.z - 0.3, z1: n.z + 0.3 }); }
    }
    n.person.place(n.x, 0, n.z, n.facing);
  }
  // 作業②・③のつなぎ役に渡す道具
  const env = {
    scene, ui, sound, walker, flow, models, seed, fast, player, partner, hoe,
    hasTool, consume, lack: (action) => lack(action), wrong: (name) => wrong(name), note: (key) => note(key), refresh: () => refresh(),
    gearReady: () => gearReady(), enterView: () => enterView(), exitView: () => exitWork(),
    zone: () => zoneOf(walker.pos.x, walker.pos.z), powered: () => powered, hand: () => hand, setHand: (id) => { hand = id; },
    mateHome: () => !mate.task && mate.path.length === 0,
    mateBusy: () => !!mate.task, safe: (id) => plus(id),
  };

  async function act(event) {
    if (event === 'start' || event.startsWith('start:')) {
      sound.unlock(); flow.send(event); job = flow.job;
      J = job === 'job3' ? createPumpJob(env) : job === 'job2' ? createLevelJob(env) : null;
      if (J) scene.add(J.root);
      mode = 'tbm'; input.setMode('off');
      refresh();
      tbm();
      return;
    }
    if (event === 'retry') { location.reload(); return; }
    sound.unlock();
    if (busy) return;
    if (event === 'tbm:declare') { if (!tbmAsk) return; tbmAsk = false; plus('declare'); await afterDeclare(); return; }
    if (event === 'tbm:silent') { if (!tbmAsk) return; tbmAsk = false; await wrong('noDeclare'); await afterDeclare(); return; }
    if (event === 'help') { ui.showHelp(T.helpFor(flow.state, { job })); return; }
    if (event === 'sound') { sound.setMuted(!sound.muted); ui.setSound(!sound.muted); return; }
    if (event === 'order') { ui.showOrder(T.ORDERS[job]); return; }
    if (event === 'bag') { ui.showBag([...worn, ...inventory.list()].map((id) => ({ id, name: toolName(id) })), icons); return; }
    if (event.startsWith('hand:')) { hand = nextHand(hand, event.slice(5)); sound.play('click'); refresh(); return; }
    if (event.startsWith('store:toggle:')) {
      inventory.toggle(event.slice(13)); sound.play('click');
      if (hand && !hasTool(hand)) hand = null;
      ui.updateStore(inventory.list(), TOOLS);
      return;
    }
    if (event === 'store:done' || event === 'stash:done' || event === 'gear:done') {
      if (event === 'gear:done') {
        vanState.target = 0; sound.play('thud');       // バックドアを閉める
        gearDone = true;
        if (gearAward(worn, job)) plus('gear');        // 要る物を全部、違う物なしで着けた
      }
      if (event === 'store:done') {
        // 要る道具だけを選んで倉庫を出た（新しく持った「要る道具」があるとき）
        const fresh = toolsAward(job, inventory.list(), toolAwarded);
        if (fresh.length) { toolAwarded.push(...fresh); plus('tools'); }
      }
      refresh();
      return;
    }
    // 車：装備と腰道具を身に着ける
    if (event === 'near:car') {
      // バックドアを上へ開けてから、積んである装備を見せる
      if (vanDoor && vanState.target === 0) { vanState.target = 1; sound.play('click'); busy = true; await wait(fast ? 80 : 750); busy = false; }
      ui.showStore(GEAR, worn, icons, { prefix: 'gear', title: T.GEARS.title, hint: T.GEARS.hint, done: T.GEARS.done, held: T.GEARS.worn });
      return;
    }
    if (event.startsWith('gear:toggle:')) {
      const id = event.slice(12);
      if (worn.includes(id)) worn.splice(worn.indexOf(id), 1); else worn.push(id);
      sound.play('click');
      if (hand && !hasTool(hand)) hand = null;
      ui.updateStore(worn, GEAR);
      return;
    }
    // 道具置き場に、持っている道具を全部置く（置いた道具は、その作業場所で使える）
    if (event === 'stash:put') {
      const place = placeNow();
      if (!place) return;
      for (const id of inventory.list()) { inventory.remove(id); stash[place].push(id); }
      sound.play('thud'); syncStash(place);
      refresh();
      return;
    }
    // 道具置き場の道具を持つ（選んで持ち直す）
    if (event === 'stash') {
      const place = placeNow();
      if (!place) return;
      ui.showStore(stashItems(place), inventory.list(), icons, { prefix: 'stash', title: T.STORE.stashTitle, hint: T.STORE.stashHint, done: T.STORE.stashDone, max: CARRY_MAX });
      return;
    }
    if (event.startsWith('stash:toggle:')) {
      const place = placeNow(); const id = event.slice(13);
      if (!place) return;
      if (inventory.has(id)) { inventory.remove(id); stash[place].push(id); }
      else { stash[place].splice(stash[place].indexOf(id), 1); inventory.add(id); }
      sound.play('click'); syncStash(place);
      ui.updateStore(inventory.list(), TOOLS);
      return;
    }
    if (event === 'near:office') {
      const r = flow.send('report');
      if (r.note) { note(r.note); return; }
      if (r.mistake) { await mistake(r.mistake); return; }
      const [mine, reply] = J ? J.reportSpeech() : [T.SPEECH.report, T.SPEECH.reportOk];
      ui.bubble('player', mine);
      busy = true; await wait(900); ui.bubble('foreman', reply); await wait(1100); busy = false;
      refresh(); finish();
      return;
    }
    if (event === 'near:store') {
      const r = flow.send('store');
      if (!r.ok) { note(r.note); return; }
      ui.showStore(TOOLS, inventory.list(), icons, { max: CARRY_MAX });
      return;
    }
    // 分電盤：資格がないので、自分ではつながない
    if (event === 'near:panel') {
      if (powered) { note('alreadyPowered'); return; }
      await wrong('noLicense');
      return;
    }
    // 相番者（低圧電気取扱の特別教育を持っている）に、分電盤への接続を頼む
    if (event === 'askPower') {
      if (powered || mate.task) { note('alreadyPowered'); return; }
      if (!hasTool('drum')) {
        if (hasTool('drumBad')) { await wrong('damagedCord'); return; }
        lack('drum'); return;
      }
      if (job === 'job1' && lack('cord')) return;
      ui.bubble('player', T.SPEECH.askPower); sound.play('whistle');
      plus('askPower');
      mate.task = 'go'; mate.path = PANEL_ROUTE[job].map((p) => ({ ...p }));
      if (J) { consume('drum'); J.onPower(); }             // 作業③：ドラムは、縁の水のかからない所に置く
      refresh();
      return;
    }
    if (event === 'near:bench') {
      if (flow.state === 's2_prep') { note('measureFirst'); return; }
      if (flow.state === 's4_cut') enterCut();
      return;
    }
    // 切った矢板を持つ（1人で運ぶ。相番者も付いて来る）
    if (event === 'carry:take') {
      if (!flow.send('carry:take').ok) return;
      ui.bubble('player', T.SPEECH.take); sound.play('whistle');
      mate.follow = true; mate.path = []; player.setPose('shoulder'); carried.visible = true;
      setTimeout(() => ui.bubble('partner', T.SPEECH.takeOk), 600);
      refresh();
      return;
    }
    if (event.startsWith('look:')) { lookSide(event.slice(5)); return; }
    if (event.startsWith('j:')) { if (J) await J.act(event); return; }
    if (event === 'near:bay') { enterWork(); return; }
    if (event === 'leave') { exitWork(); return; }
    if (event === 'view:front') { viewSide = null; refresh(); return; }

    // ---- 矢板を切る ----
    if (event === 'cut:goggles') { if (!lack('goggles')) { cut.wear(); sound.play('click'); refresh(); } return; }
    if (event === 'cut:plug') { cut.plug(); sound.play('click'); refresh(); return; }
    if (event === 'cut:depth') {
      const next = DEPTHS[(DEPTHS.indexOf(cut.depth) + 1) % DEPTHS.length];
      const r = cut.setDepth(next);
      if (r.mistake) { await wrong(r.mistake); return; }
      sound.play('click'); refresh();
      return;
    }
    if (event === 'cut:cover') { cut.checkCover(); sound.play('click'); refresh(); return; }
    if (event === 'cut:clamp') { if (!lack('clamp')) { cut.clamp(); sound.play('click'); refresh(); } return; }
    if (event === 'cut:start') {
      if (lack('saw')) return;
      const r = cut.begin({ powered });
      if (r.note) { note(r.note); return; }
      if (r.mistake) { await wrong(r.mistake); return; }
      if (r.ok) plus('sawCheck');
      sound.play('click'); refresh();
      return;
    }
    if (event === 'cut:put') {
      const r = cut.put();
      if (r.mistake) { await wrong(r.mistake); return; }
      if (!r.ok) return;
      cutLength = r.length;
      const f = flow.send('cut:done');
      if (!f.ok) { if (f.note) note(f.note); cut = createCut(); refresh(); return; }   // 長さが合わない：切り直し
      boardLength = cutLength; sound.play('ack');
      exitWork();
      return;
    }

    // ---- 矢板をはめる ----
    if (event === 'insert:begin') {
      const r = flow.send('insert:start');
      if (!r.ok) { if (r.note) note(r.note); return; }
      fit = createBoardFit({ gap, length: boardLength, bump: soil.rowBump(flow.row), lean: (seed + flow.row) % 2 ? 1 : -1 });
      soil.lockRows((flow.row + 1) * 2);
      hand = null; viewSide = null; view.showSpare(BOARDS_TOTAL - flow.boardsDone - 1);
      syncBattens();
      refresh();
      return;
    }
    if (event === 'confirm') {
      if (!fit) return;
      const r = fit.confirm();
      if (r.redo) { note('kakariRedo'); return; }
      if (!r.ok) return;
      flow.send('insert:done'); sound.play('click');
      // 相番者が矢板を持つ（手が矢板の上にある）
      hands = HANDS_HOLD; handsClear = false;
      mate.x = PARTNER_HOLD.x; mate.z = PARTNER_HOLD.z; mate.tx = mate.x; mate.tz = mate.z; mate.facing = 0; partner.setPose('work');
      refresh();
      return;
    }
    if (event === 'handsOff') {
      if (handsClear) return;
      ui.bubble('player', T.SPEECH.handsOff);
      plus('handsOff');
      setTimeout(() => { handsClear = true; hands = HANDS_CLEAR; ui.bubble('partner', T.SPEECH.handsOffOk); refresh(); }, 700);
      return;
    }
    // 叩き終わり（これでよし）
    if (event === 'seat') {
      if (!fit) return;
      if (!fit.seat()) { if (fit.phase === 'lift') note('gapLeft'); return; }   // まだ隙間がある
      flow.send('hammer:done'); hands = null; sound.play('click');
      mate.tx = PARTNER_SIDE.x; mate.tz = PARTNER_SIDE.z; partner.setPose(null);
      refresh();
      return;
    }
    if (event === 'next') {
      const row = flow.row;
      const r = flow.send('next');
      if (r.mistake) { await mistake(r.mistake); return; }
      if (!r.ok) return;
      const res = fit.result();
      done.push({ result: res });
      view.fixBoard(row, boardLength, fit.offset, res.gapAbove, res.tilt);
      view.setHands(row, boardLength, 0, null);
      fit = null; hand = null; sound.play('ack');
      soil.setLimit((flow.boardsDone + 1) * 2);          // 次の1枚分を掘ってよい
      refresh();
      return;
    }
    if (event === 'batten:done') {
      const r = flow.send('batten:done');
      if (r.mistake) { await mistake(r.mistake); return; }
      if (r.ok) { hand = null; sound.play('ack'); refresh(); }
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

  // 矢板をはめる途中の、今やる操作（手順の帯に出す）
  function phaseLabel() {
    const s = flow.state;
    if (s === 's6_insert') {
      if (fit) return T.PHASE_LABEL[fit.phase];
      return soil.faceBlocked(flow.row) || soil.grooveBlocked(flow.row) ? T.STEP_LABEL_WORK.s6_insert : T.PHASE_LABEL.wait;
    }
    if (s === 's7_hammer' && fit) return Math.max(fit.gaps().left, fit.gaps().right) > 0.031 ? T.PHASE_LABEL.lift : T.PHASE_LABEL.strike;
    return null;
  }
  let lastPhase = '';
  // 矢板を切る途中の、今やる手順
  function cutLabel() {
    if (cut.phase === 'setup') return T.CUT_STEP[cut.step];
    if (cut.phase === 'cutting') return T.CUT_STEP.cutting;
    return cut.phase === 'spin' && !cut.stopped ? T.CUT_STEP.spin : null;
  }

  // 右上のボタンと、帯・持ち物・道具の並びを、今の場面に合わせる
  function refresh() {
    const s = flow.state;
    const live = s !== 'intro' && s !== 'result';
    ui.setStep(J && s === 'j_work' ? J.label() : mode === 'work' ? (phaseLabel() || T.STEP_LABEL_WORK[s] || T.STEP_LABEL[s]) : mode === 'cut' ? (cutLabel() || T.STEP_LABEL[s]) : T.STEP_LABEL[s]);
    ui.setTools(live, live && s !== 's1_brief');
    ui.setLives(live || flow.bad ? flow.lives : null, UNSAFE_LIMIT);
    ui.setSafety(safety.score);
    ui.setChip(J ? (s === 'j_work' ? J.chip() : '') : live && ['s6_insert', 's7_hammer', 's8_back', 's8_batten', 's9_check', 's10_report'].includes(s) ? T.boardCount(flow.boardsDone, BOARDS_TOTAL) : '');
    const buttons = [];
    let panel = null;
    if (live && mode === 'tbm') {
      if (tbmAsk) buttons.push({ event: 'tbm:declare', label: T.BUTTON.declare, kind: 'signal' }, { event: 'tbm:silent', label: T.BUTTON.silent });
    } else if (live && mode === 'walk') {
      const near = nearest(walker.pos);
      const place = placeNow();
      // 車両通路の手前で止まっている：左右を確かめるボタン
      if (crossing.canCheck) {
        if (!crossing.right) buttons.push({ event: 'look:right', label: T.BUTTON.lookRight, kind: 'signal' });
        if (!crossing.left) buttons.push({ event: 'look:left', label: T.BUTTON.lookLeft, kind: 'signal' });
      }
      if (J) {
        // 作業②・③：その場でできることは、つなぎ役が決める
        if (job === 'job3' && mateClose() && !powered) buttons.push({ event: 'askPower', label: T.BUTTON.askPower, kind: 'signal' });
        buttons.push(...J.walkButtons(near));
        if (near && near.id === 'office') buttons.push({ event: 'near:office', label: T.BUTTON.report });
        else if (near && near.id === 'car') buttons.push({ event: 'near:car', label: T.BUTTON.car });
        else if (near && near.id === 'store') buttons.push({ event: 'near:store', label: T.BUTTON.store });
      } else if (mateClose() && !powered) buttons.push({ event: 'askPower', label: T.BUTTON.askPower, kind: 'signal' });
      else if (near && near.id === 'office') buttons.push({ event: 'near:office', label: T.BUTTON.report });
      else if (near && near.id === 'car') buttons.push({ event: 'near:car', label: T.BUTTON.car });
      else if (near && near.id === 'store') buttons.push({ event: 'near:store', label: T.BUTTON.store });
      else if (near && near.id === 'panel') buttons.push({ event: 'near:panel', label: T.BUTTON.panel });
      else if (near && near.id === 'bench') {
        if (s === 's5_carry' && !flow.carrying) buttons.push({ event: 'carry:take', label: T.BUTTON.take, kind: 'signal' });
        else if (s === 's2_prep' || s === 's4_cut') buttons.push({ event: 'near:bench', label: T.BUTTON.bench });
      } else if (near && near.id === 'bay' && !flow.carrying) buttons.push({ event: 'near:bay', label: T.BUTTON.bay });
      if (place && !flow.carrying && inventory.list().length > 0) buttons.push({ event: 'stash:put', label: T.BUTTON.stashPut });
      if (place && !flow.carrying && stash[place].length > 0) buttons.push({ event: 'stash', label: T.BUTTON.stash });
    } else if (live && mode === 'work') {
      if (viewSide) buttons.push({ event: 'view:front', label: T.BUTTON.front, kind: 'signal' });
      if (s === 's6_insert' && !fit) buttons.push({ event: 'insert:begin', label: T.BUTTON.bringBoard, kind: 'signal' });
      if (s === 's6_insert' && fit && fit.phase === 'slide') buttons.push({ event: 'confirm', label: T.BUTTON.confirm, kind: 'signal' });
      if (s === 's7_hammer' && !handsClear) buttons.push({ event: 'handsOff', label: T.BUTTON.handsOff, kind: 'signal' });
      if (s === 's7_hammer') buttons.push({ event: 'seat', label: T.BUTTON.seat });
      if (s === 's8_back') buttons.push({ event: 'next', label: flow.boardsDone >= BOARDS_TOTAL - 1 ? T.BUTTON.lastNext : T.BUTTON.next, kind: 'signal' });
      if (s === 's8_batten') buttons.push({ event: 'batten:done', label: T.BUTTON.battenDone, kind: 'signal' });
      buttons.push({ event: 'leave', label: T.BUTTON.leave });
    } else if (live && mode === 'jobview') {
      buttons.push(...J.viewButtons(), { event: 'leave', label: T.BUTTON.leave });
    } else if (live && mode === 'cut') {
      if (cut.phase === 'setup') {
        buttons.push({ event: 'cut:start', label: T.BUTTON.cutStart, kind: 'signal' }, { event: 'leave', label: T.BUTTON.leave });
        // 左に並べる点検の項目（押すと切り替わる）
        panel = [
          { event: 'cut:goggles', label: T.CUT.goggles(cut.goggles), on: cut.goggles },
          { event: 'cut:plug', label: T.CUT.plug(cut.plugged), on: false },
          { event: 'cut:depth', label: T.CUT.depth[cut.depth], on: false },
          { event: 'cut:cover', label: T.CUT.cover(cut.coverChecked), on: cut.coverChecked },
          { event: 'cut:clamp', label: T.CUT.clamp(cut.clamped), on: cut.clamped },
        ];
      } else if (cut.phase === 'spin') buttons.push({ event: 'cut:put', label: T.BUTTON.cutPut, kind: 'signal' });
    }
    ui.setButtons(buttons);
    ui.setPanel(panel);
    ui.setInventory(live && mode === 'walk' ? inventory.list().map(toolName) : null, CARRY_MAX);
    const viewItems = live && mode === 'jobview' ? J.handItems() : [];
    if (mode === 'jobview' && hand && !viewItems.some((it) => it.id === hand)) hand = null;
    ui.setHand({ visible: live && (mode === 'work' || viewItems.length > 0), items: mode === 'jobview' ? viewItems : WORK_TOOLS.filter((id) => hasTool(id)).map((id) => ({ id, label: T.HAND_LABEL[id] })), current: hand, icons });
  }

  // 指の位置（画面の y）→ 道具の先の位置。ふだんは画面の高さの15%だけ上。画面の下の端に近いほど、上げ幅を減らす
  function fingerToAim(y, rect) {
    const off = rect.height * AIM_UP;
    return y - off * Math.min(1, Math.max(0, (rect.bottom - y) / off));
  }
  // その逆（確認の台本で使う）：道具の先を当てたい位置 → 指を置く位置
  function aimToFinger(y, rect) {
    const off = rect.height * AIM_UP;
    return y <= rect.bottom - 2 * off ? y + off : (y + rect.bottom) / 2;
  }

  // ---- 作業の画面（杭の間）：指の動きを、道具と矢板の動きに直す ----
  function handleWork(w, dt) {
    const rect = canvas.getBoundingClientRect();
    const s = flow.state;
    const { TIP_A, TIP_B, MID, WALL, HOLD_Z } = view.constants;
    const aimY = (y) => fingerToAim(y, rect);
    const row = flow.row;
    scraping = false;
    let toolPoint = null;

    // 溝をのぞく視点：どべらで、フランジの裏（溝）の土を欠き取る
    if (viewSide) {
      const cam = sideCam(viewSide);
      const p = w.down && scene.settled() ? scene.sidePoint(w.x, aimY(w.y), cam.tip) : null;
      if (hand === 'dobera' && p && p.z > WALL - 0.45 && p.z < WALL + 0.3 && p.y > BAY.bottom - 0.05 && p.y < BAY.top + 0.05) {
        const r = soil.use('dobera', cam.x, p.y, dt);
        toolPoint = { x: cam.tip, y: p.y, z: WALL - 0.12 };
        if (r.moved > 0) { scraping = true; view.crumble(cam.tip, p.y, r.moved); }
        else if (r.over && w.pressed) wrong('overDig');
      } else if (w.tapped && hand !== 'dobera') lack('scrape');
      view.setTool(hand, toolPoint, scraping, dt);
      view.setTape(null);
      return;
    }

    let strokeUsed = false;      // この押しを、矢板のほうで使った
    const shovel = SHOVELS.includes(hand);
    const aim = w.down ? scene.wallPoint(w.x, aimY(w.y), WALL) : null;
    const pressed = w.pressed ? scene.wallPoint(w.pressed.x, w.pressed.y, WALL) : null;
    const tapped = w.tapped ? scene.wallPoint(w.tapped.x, w.tapped.y, WALL) : null;
    const perPx = (() => { const a = scene.wallPoint(rect.left + rect.width / 2, rect.top + rect.height / 2, WALL); const b = scene.wallPoint(rect.left + rect.width / 2 + 100, rect.top + rect.height / 2, WALL); return a && b ? (b.x - a.x) / 100 : 0.003; })();
    const onBoard = (p, y, margin = 0.16) => p && Math.abs(p.y - y) < margin && p.x > TIP_A - 0.35 && p.x < TIP_B + 0.35;

    if (fit && s === 's6_insert') {
      // 矢板を持つ → 片側を差し込む → もう片側を斜めから回し入れる → 振り戻して左右に掛ける（やり返し）
      if (fit.phase === 'grip' && w.tapped) {
        const ext = view.showFit(fit, row, boardLength);
        const p = scene.wallPoint(w.tapped.x, w.tapped.y, HOLD_Z);
        if (p && Math.abs(p.y - ext.y) < 0.2 && p.x > ext.left - 0.06 && p.x < ext.right + 0.06) {
          const r = fit.grip(Math.min(1, Math.max(0, (p.x - ext.left) / boardLength)));
          if (r.mistake) wrong(r.mistake); else sound.play('click');
        }
      } else if (fit.phase === 'tilt' && w.down) { fit.tilt(Math.max(0, -w.dx) / 130); if (fit.phase === 'swing') sound.play('click'); }
      else if (fit.phase === 'swing' && w.down) { fit.swing(Math.max(0, w.dx, -w.dy) / 130); if (fit.phase === 'slide') sound.play('thud'); }
      else if (fit.phase === 'slide' && w.down) { fit.slide(w.dx * perPx); }
      strokeUsed = true;
    } else if (fit && s === 's7_hammer') {
      const y = boardY(row, fit.result().gapAbove);
      const striker = hand === 'kakeya' || hand === 'hammer';
      if (striker && tapped) {
        if (onBoard(tapped, y)) {
          const left = MID + fit.offset - boardLength / 2;
          const t = Math.min(1, Math.max(0, (tapped.x - left) / boardLength));
          let bad = null;
          if (hand === 'hammer') bad = 'ironHammer';
          else if (!handsClear || hands.some((h) => Math.abs(t - h) < HAND_HIT)) bad = 'hitHand';   // 相番者の手がある
          view.strike(tapped.x, tapped.y);
          if (bad) wrong(bad);
          else { fit.hit(t); sound.play('thud'); }
        }
      } else if (!striker && w.down) {
        const p = scene.wallPoint(w.x, w.y, WALL);
        if (onBoard(p, y, 0.22)) { fit.lift(dt); strokeUsed = true; }
      } else if (!striker && w.tapped && fit.result().gapAbove <= 0.0241) lack('hit');
      if (striker && w.down) toolPoint = scene.wallPoint(w.x, w.y, WALL);
    } else if (fit && s === 's8_back') {
      const y = boardY(row);
      const side = (p) => (p.x < MID ? 'left' : 'right');
      if ((hand === 'kensaki' || hand === 'kaku') && pressed && onBoard(pressed, y + BOARD_H * 0.3, 0.24)) {
        // 裏込め：スコップを入れた回数だけ、裏へ土が入る
        fit.fill(FILL_STROKE); view.dig(hand, pressed); sound.play('dig'); strokeUsed = true;
      } else if (hand === 'tsukibo' && pressed && onBoard(pressed, y + BOARD_H * 0.3, 0.26)) {
        // 突き棒で突き固める
        fit.tamp(); view.dig('tsukibo', pressed); sound.play('thud'); strokeUsed = true;
      } else if (hand === 'kusabi' && tapped) {
        // くさびは、裏込めを突き固めてから
        if (onBoard(tapped, y, 0.2)) {
          if (fit.result().voidLeft > 0) wrong('orderFill');
          else if (fit.wedge(side(tapped))) { sound.play('click'); view.setWedge(row, side(tapped), 0); }
        }
      } else if ((hand === 'kakeya' || hand === 'hammer') && tapped) {
        // 1次分の緩んだくさびを打ち直す／今の矢板のくさびを打ち込む
        const q0 = view.oldWedgePoint(old.side);
        if (old.hits < 2 && Math.hypot(tapped.x - q0.x, tapped.y - q0.y) < 0.18) { old.hits += 1; view.setOldWedge(old.side, old.hits); view.strike(); sound.play('thud'); }
        else for (const sd of ['left', 'right']) {
          const q = view.wedgePoint(row, sd);
          if (Math.hypot(tapped.x - q.x, tapped.y - q.y) < 0.22 && fit.drive(sd)) { view.strike(); sound.play('thud'); view.setWedge(row, sd, fit.wedgeState(sd)); }
        }
      } else if ((hand === 'sangi' || hand === 'kanazuchi') && tapped) {
        // 縦桟木は、3枚とも入れ終わってから。先に止めると、下の矢板が入れにくくなる
        if (tapped.y > BAY.bottom - 0.1 && tapped.y < BAY.top + BOARD_H * 2) wrong('earlyBatten');
      } else if (w.tapped && !hand) {
        if (!lack('fill') && !lack('tamp')) lack('wedge');
      }
      if (['kakeya', 'hammer', 'kusabi', 'sangi', 'kanazuchi'].includes(hand) && w.down) toolPoint = scene.wallPoint(w.x, w.y, WALL);
    } else if (s === 's8_batten') {
      // 3枚とも入れ終わった：縦桟木を杭の近くに当て、矢板1枚ずつと、1次分の最下段の矢板に釘で止める
      const side = (p) => (p.x < MID ? 'left' : 'right');
      if ((hand === 'kakeya' || hand === 'hammer') && tapped) {
        // 1次分の緩んだくさびを打ち直す
        const q0 = view.oldWedgePoint(old.side);
        if (old.hits < 2 && Math.hypot(tapped.x - q0.x, tapped.y - q0.y) < 0.18) { old.hits += 1; view.setOldWedge(old.side, old.hits); view.strike(); sound.play('thud'); }
      } else if (hand === 'sangi' && tapped) {
        if (tapped.y > BAY.bottom - 0.1 && tapped.y < BAY.top + BOARD_H * 2 && batten.place(side(tapped))) { syncBattens(); sound.play('click'); }
      } else if (hand === 'kanazuchi' && tapped) {
        const sd = side(tapped);
        if (lack('nails')) { /* 釘が無い */ } else if (!battens[sd]) note('battenFirst');
        else if (tapped.y > BAY.top + 0.02 && tapped.y < BAY.top + BOARD_H * 1.7) {
          if (old.hits < 2) wrong('looseOld');
          else if (batten.lapNail(sd)) { view.addNail(sd, view.lapY); view.strike(tapped.x, tapped.y); sound.play('thud'); }
        } else {
          const at = Math.floor((BAY.top - tapped.y) / BOARD_H);       // 押した所の矢板（0＝いちばん上）
          if (batten.nail(sd, at)) { view.addNail(sd, boardY(at)); view.strike(tapped.x, tapped.y); sound.play('thud'); }
        }
      } else if (w.tapped && !hand) {
        if (!lack('batten')) lack('nail');
      }
      if (['kakeya', 'hammer', 'sangi', 'kanazuchi'].includes(hand) && w.down) toolPoint = scene.wallPoint(w.x, w.y, WALL);
    }

    // スコップ・つるはし：画面を押した回数だけ掘る。まだ掘ってはいけない段を掘ろうとしたら間違い
    if (shovel && pressed && !strokeUsed) {
      const r = soil.stroke(hand, pressed.x, pressed.y);
      view.dig(hand, pressed);
      if (r.moved > 0) { view.crumble(pressed.x, pressed.y, r.moved); sound.play('dig'); }
      else if (r.over) wrong('overDig');
    }
    // どべら：当てたままなぞって、そぎ落とす。溝の所を押したら、杭のわきから溝をのぞく視点に変える
    if (hand === 'dobera' && !(fit && s === 's6_insert')) {
      if (pressed && pressed.y < BAY.top + 0.05 && pressed.y > BAY.bottom - 0.05) {
        for (const pile of ['A', 'B']) {
          const g = rectOf(pileId(pile, 'groove', 0));
          if (pressed.x > g.x0 - 0.03 && pressed.x < g.x1 + 0.1) { viewSide = pile; refresh(); view.setTool(null, null, false, dt); return; }
        }
      }
      if (aim) {
        const r = soil.use(hand, aim.x, aim.y, dt);
        toolPoint = aim;
        if (r.moved > 0) { scraping = true; view.crumble(aim.x, aim.y, r.moved); }
        else if (r.over && w.pressed) wrong('overDig');
      }
    }
    // スケールで杭の間を測る
    if (hand === 'scale' && aim && aim.x > TIP_A - 0.25 && aim.x < TIP_B + 0.25 && aim.y > BAY.bottom - 0.1 && aim.y < BAY.top + 0.1) {
      toolPoint = aim; tapeY = aim.y; measureHold += dt;
      if (measureHold >= MEASURE_HOLD) {
        measuredMm = mm(gap); measureShow = 4;
        if (flow.send('measure').ok) { sound.play('click'); refresh(); }
      }
    } else { measureHold = 0; if (measureShow <= 0) tapeY = null; }
    if (w.tapped && !hand && (s === 's2_prep' || (s === 's6_insert' && !fit))) lack('dig');

    view.setTool(hand, toolPoint, scraping, dt);
    view.setTape(tapeY);
    if (fit) {
      view.showFit(fit, row, boardLength);
      view.setHands(row, boardLength, fit.offset, s === 's7_hammer' ? hands : null);
    }
  }

  // ---- 矢板を切る画面：指の動きを、板・墨・丸のこの動きに直す ----
  // 立ち位置を選ぶ所か（クランプで止めたあと、切り始めるまで）
  const stanceOpen = () => mode === 'cut' && cut.phase === 'setup' && cut.clamped;
  // 押した所にいる半透明の人の立ち位置。いなければ null
  function stanceAt(x, y) {
    let best = null;
    for (const where of STANCES) {
      const p = cutView.stancePoint(cut, where);
      const head = scene.screenOf(p.x, 1.8, p.z); const foot = scene.screenOf(p.x, 0, p.z);
      const dx = Math.abs(x - (head.x + foot.x) / 2);
      if (y > head.y - 8 && y < foot.y + 8 && dx < 40 && (!best || dx < best.dx)) best = { where, dx };
    }
    return best ? best.where : null;
  }
  function handleCut(w, dt) {
    const rect = canvas.getBoundingClientRect();
    const at = (x, y) => scene.floorPoint(x, y, cutView.boardY);
    if (cut.phase === 'setup') {
      // 斜線を入れるまでは、板の上をなぞると「スケールで端から測って線を引く」。入れたあとは「板を動かす」
      const u = (p) => cutView.toU(p.x) - cut.pos;          // 板の左端からの長さ
      if (w.pressed) {
        const p = at(w.pressed.x, w.pressed.y);
        cutDrag = null; cutMoved = false;
        if (p && cutView.onBoard(cut, p.x, p.z)) cutDrag = cut.hatched ? 'board' : 'mark';
      }
      if (w.down && cutDrag && (w.dx || w.dy)) {
        const a = at(w.x - w.dx, w.y); const b = at(w.x, w.y);
        if (a && b) {
          if (cutDrag === 'board') { cut.slide(b.x - a.x); cutMoved = true; }
          else if (cut.clamped) note('markLocked');
          else if (!lack('measure')) { cut.setMark(u(b)); cutMoved = true; }
        }
      }
      // 立ち位置：半透明の人を押して選ぶ
      const stand = w.tapped && stanceOpen() ? stanceAt(w.tapped.x, w.tapped.y) : null;
      if (stand) { cut.stand(stand); sound.play('click'); }
      if (w.tapped && !stand && !cutMoved) {
        const p = at(w.tapped.x, w.tapped.y);
        if (p && cutView.onBoard(cut, p.x, p.z)) {
          if (cut.mark === null) { if (!lack('measure')) { cut.setMark(u(p)); sound.play('click'); } }
          else if (cut.hatched && u(p) > cut.mark && !cut.clamped) { cut.unhatch(); sound.play('click'); }   // もう一度押すと、斜線を消す
          else { const r = cut.hatch(u(p)); if (r.note) note(r.note); else if (r.ok) sound.play('click'); }
        }
      }
      if (!w.down) cutDrag = null;
    } else if (cut.phase === 'cutting') {
      // 丸のこを送る：指を動かした分だけ進む。速すぎると「無理に押している」
      // 送る速さは、0.05秒ぶんをまとめて見る（画面の書き換えが指の動きより細かい端末でも、同じ速さに測れるように）
      feedAmount += w.down ? Math.hypot(w.dx, w.dy) / rect.height : 0; feedTime += dt;
      if (feedTime >= 0.05) {
        const r = cut.feed(feedAmount, feedTime);
        feedAmount = 0; feedTime = 0;
        if (r && r.mistake) wrong(r.mistake);
        if (r && r.kickback) kickback();
        if (cut.phase === 'spin') refresh();
      }
    }
    const before = cut.stopped;
    cut.tick(dt);
    const stepNow = cut.phase + ':' + cut.step + ':' + cut.stance;
    if ((!before && cut.stopped) || stepNow !== lastCutStep) { lastCutStep = stepNow; refresh(); }
  }

  // 作業の画面で出す札（数字、矢印、確認の印）
  function workMarks() {
    const out = [];
    const { TIP_A, TIP_B, MID, WALL } = view.constants;
    const at = (id, x, y, text, kind, event) => { const p = scene.screenOf(x, y, WALL + 0.05); out.push({ id, x: p.x, y: p.y, text, kind, event }); };
    if (viewSide) return out;
    if (measureShow > 0 && tapeY !== null) at('measure', MID, tapeY + 0.1, T.MEASURE.label(measuredMm), 'label');
    if (fit && flow.state === 's6_insert') {
      // なぞる向きの矢印
      const y = boardY(flow.row);
      if (fit.phase === 'grip') { const e = view.showFit(fit, flow.row, boardLength); at('arrow', MID, e.y - 0.22, T.ARROW.grip, 'hint'); }
      else if (fit.phase === 'tilt') at('arrow', MID - 0.2, y - 0.3, T.ARROW.tilt, 'hint');
      else if (fit.phase === 'swing') at('arrow', MID + 0.25, y - 0.42, T.ARROW.swing, 'hint');
      else if (fit.phase === 'slide') at('arrow', MID, y - 0.42, T.ARROW.slide, 'hint');
    }
    if (fit && flow.state === 's6_insert' && fit.phase === 'slide') {
      const k = fit.kakari(); const y = boardY(flow.row) - 0.2;
      const kind = (v) => (v >= KAKARI_OK - 1e-9 ? 'good' : v < KAKARI_MIN ? 'bad' : 'label');
      at('kl', TIP_A + 0.12, y, T.KAKARI.left(Math.max(0, mmDown(k.left))), kind(k.left));
      at('kr', TIP_B - 0.12, y, T.KAKARI.right(Math.max(0, mmDown(k.right))), kind(k.right));
    }
    if (fit && flow.state === 's7_hammer') {
      if (Math.max(fit.gaps().left, fit.gaps().right) > 0.031) at('arrow', MID, boardY(flow.row) - 0.26, T.ARROW.lift, 'hint');
    }
    if (fit && flow.state === 's8_back') {
      const b = fit.back(); const full = fit.result().voidLeft <= 0;
      at('void', MID, boardY(flow.row) - 0.2, full ? T.BACK.done : T.BACK.label(Math.round(b.filled * 100), Math.round(b.packed * 100)), full ? 'good' : 'label');
      // くさび：置く所 → 叩いた回数 → 締まった、を左右それぞれに出す
      if (full) for (const sd of ['left', 'right']) {
        const n = fit.wedgeState(sd); const x = sd === 'left' ? TIP_A + 0.2 : TIP_B - 0.2;
        at('wedge' + sd, x, boardY(flow.row) + 0.17, n < 0 ? T.WEDGE.put : n < 2 ? T.WEDGE.hit(n) : T.WEDGE.done, n < 0 ? 'hint' : n < 2 ? 'label' : 'good');
      }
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
  // 矢板を切る画面で出す札
  function cutMarks() {
    const out = [];
    const put = (id, p, text, kind) => { const q = scene.screenOf(p.x, p.y, p.z); out.push({ id, x: q.x, y: q.y, text, kind }); };
    if (!stanceOpen() && cut.phase !== 'kick') put('cgap', cutView.gapPoint(), T.CUT.gap(measuredMm), 'label');
    if (cut.phase === 'setup' && !stanceOpen()) put('cmark', cutView.markPoint(cut), cut.mark === null ? T.CUT.noMark : T.CUT.mark(mm(cut.mark)), 'label');
    if (stanceOpen()) for (const where of STANCES) { const p = cutView.stancePoint(cut, where); put('st' + where, { x: p.x, y: where === 'behind' ? 2.28 : 1.95, z: p.z }, T.CUT.stand[where], cut.stance === where ? 'checked' : 'label'); }
    if (cut.phase === 'spin') put('cspin', cutView.sawPoint(cut), cut.stopped ? T.CUT.stopped : T.CUT.spinning, cut.stopped ? 'good' : 'bad');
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

  if (debug) {
    window.__game = {
      flow, walker, inventory, stash, worn, soil, view, cutView, ui, scene, input, sound, act, gap, seed, probe, done, checks, mate, battens, lap, old, safety, guideView,
      get guide() { return guide; },
      models: { worker: !!models.worker, hoe: !!models.hoe, tools: models.tools.size },
      get fit() { return fit; }, get cut() { return cut; }, get powered() { return powered; }, get mode() { return mode; }, get hand() { return hand; }, get elapsed() { return elapsed; },
      get busy() { return busy || ui.paused; }, get result() { return lastResult; }, get draws() { return scene.drawCalls(); }, get tbmAsk() { return tbmAsk; },
      get hands() { return hands; }, get handsClear() { return handsClear; }, get viewSide() { return viewSide; }, get stanceShown() { return ghosts[0].person.root.visible; },
      stancePoint: (where) => { const p = cutView.stancePoint(cut, where); return scene.screenOf(p.x, 1.0, p.z); },
      batten, player, carried, vanState, npcs, spent,
      get job() { return job; }, get J() { return J; }, hoeRoot: hoe.root,
      get boss() { return bossAt ? { x: bossAt.x, z: bossAt.z, visible: boss.root.visible } : null; },
      get boardLength() { return boardLength; }, get measuredMm() { return measuredMm; },
      get ext() { return fit ? view.showFit(fit, flow.row, boardLength) : null; },
      fingerY: (y) => aimToFinger(y, canvas.getBoundingClientRect()),
      teleport(x, z, yaw = walker.yaw) { walker.set(x, z, yaw); lastSafe = { x, z }; lastOff = { x, z }; crossing.sync({ x, z }); scene.cut(); },
      crossing, runner,
    };
  }

  ui.showIntro(navigator.maxTouchPoints > 0, Object.entries(T.JOB_NAME));
  refresh();

  let last = performance.now();
  let nearId = '';
  function frame(now) {
    const rawDt = (now - last) / 1000;
    const dt = Math.min(rawDt, 0.1);
    last = now;
    const stopped = document.hidden || ui.portrait() || ui.paused;
    const s = flow.state;
    const live = s !== 'intro' && s !== 'result';
    if (!stopped) {
      measure(rawDt);
      if (timing && s !== 'result') elapsed += dt;
      ui.setTimer(timing ? formatTime(elapsed) : null);
      hoe.update(dt, s !== 'intro' && (!J || J.hoeWorking()), J && J.hoeMode ? J.hoeMode() : undefined);
      if (J && live) J.frame(dt, mode === 'walk' && walker.moving);
      for (const n of npcs) stepNpc(n, dt);
      if (glance) { glance.t += dt; if (!glance.hold && glance.t >= GLANCE_SECONDS) glance = null; }
      if (dumpRun) {
        const d = dumpRun; const step = DUMP_SPEED * dt * (fast ? 5 : 1); const x = runner.position.x;
        const nx = Math.abs(d.endX - x) <= step ? d.endX : x + Math.sign(d.endX - x) * step;
        runner.position.set(nx, Math.min(0, surfaceY(nx, d.z)), d.z);
        if (nx === d.endX) { dumpRun = null; d.done(); }
      }

      const tap = input.readTap();
      if (mode === 'walk' && !ui.panel && !busy && live) {
        // 車・倉庫そのものを押した：そばにいれば、装備・道具を選ぶ画面を開く
        if (tap) {
          const ray = scene.ray(tap.x, tap.y);
          const r = tapEvent(tapTarget(ray.o, ray.d), walker.pos);
          if (r && r.event) act(r.event); else if (r) note(r.note);
        }
        const inp = input.readWalk(dt);
        const stepFrom = { x: walker.pos.x, z: walker.pos.z };
        walker.step(inp, dt, { carrying: flow.carrying, heavy: heavy() });
        // 安全通路のバーをまたいだ：不安全行動。またぐ前の所へ戻して、止める
        if (crossesBar(stepFrom, walker.pos)) { walker.set(stepFrom.x, stepFrom.z); wrong('overBar'); }
        // 車両通路：手前で止まって左右を確かめずに入ると、ダンプと接触する
        const cross = crossing.update(walker.pos, walker.moving, dt);
        if (cross.hit && flow.state !== 'result') dumpHit();
        else if (cross.safe) plus('cross');          // 一旦停止して、左右を確かめてから渡り始めた
        const ck = (crossing.canCheck ? 'c' : '-') + (crossing.right ? 'r' : '-') + (crossing.left ? 'l' : '-');
        if (ck !== crossKey) { crossKey = ck; refresh(); }
        const zone = zoneOf(walker.pos.x, walker.pos.z);
        // 動いている重機の旋回範囲
        const hoeAt = { x: hoe.root.position.x, z: hoe.root.position.z };
        if (inSwing(walker.pos, { ...hoeAt, radius: HOE.radius, working: !J || J.hoeWorking() })) {
          if (flow.send('swing').mistake) { walker.set(lastSafe.x, lastSafe.z); crossing.sync(walker.pos); ui.bubble('partner', T.SPEECH.swing); mistake('swing'); }
        } else if (Math.hypot(walker.pos.x - hoeAt.x, walker.pos.z - hoeAt.z) > HOE.radius + 0.5 && (!J || !J.unsafeSpot || !J.unsafeSpot(walker.pos))) lastSafe = { ...walker.pos };
        // のり面（重機のスロープ）を歩いた：不安全行動。2回目は現場退場
        if (zone === 'ramp') {
          walker.set(lastOff.x, lastOff.z);
          crossing.sync(walker.pos);          // 戻された先が車両通路でも、入り直したことにしない
          if (flow.mistakeLog.includes('slope')) badEnd('expelled'); else wrong('slope');
        } else if (walker.pos.x < RAMP.x0 - 0.6 || walker.pos.x > RAMP.x1 + 0.6 || walker.pos.z < RAMP.z0 - 0.6 || walker.pos.z > RAMP.z1 + 0.6) lastOff = { ...walker.pos };
        // 道具を5つ以上持ったまま階段を使う：手すりを持てず、踏み外して転落（労災事故）
        if (zone === 'stair' && heavy() && flow.state !== 'result') badEnd('fall');
        // 矢板を運んで、作業場所に着いた
        if (flow.carrying && Math.hypot(walker.pos.x - PLACES.bay.x, walker.pos.z - PLACES.bay.z) < 1.6 && flow.send('arrive').ok) {
          mate.follow = false; mate.tx = PARTNER_SIDE.x; mate.tz = PARTNER_SIDE.z;
          carried.visible = false; player.setPose(null);
          view.showSpare(BOARDS_TOTAL); sound.play('thud');
          refresh();
        }
        const near = nearest(walker.pos);
        const id = (near ? near.id : '') + '|' + s + '|' + flow.carrying + '|' + mateClose() + '|' + powered + '|' + inventory.list().length + '|' + (J ? J.key() : '');
        if (id !== nearId) { nearId = id; refresh(); }
      } else if (mode === 'work' && !busy && live) {
        handleWork(input.readWork(), dt);
        if (flow.boardsDone < BOARDS_TOTAL) underFace += dt;
        measureShow = Math.max(0, measureShow - dt);
        const ph = phaseLabel() || '';
        if (ph !== lastPhase) { lastPhase = ph; refresh(); }
      } else if (mode === 'cut' && !busy && live) {
        handleCut(input.readWork(), dt);
      } else if (mode === 'jobview' && !busy && live) {
        J.viewFrame(input.readWork(), dt);
      }

      // 自分
      const py = groundY(walker.pos.x, walker.pos.z);
      player.place(walker.pos.x, py, walker.pos.z, walker.facing);
      player.walk(walker.walked * 4.2, walker.moving && mode === 'walk' ? 1 : 0);
      if (Math.floor(walker.walked / 0.75) !== stepCount) { stepCount = Math.floor(walker.walked / 0.75); if (mode === 'walk') sound.play('step'); }
      // 相番者：矢板を運ぶときは後ろを付いて来る。頼まれたら分電盤へ行ってつなぐ。ふだんは決まった所へ歩く
      if (mate.follow) { mate.tx = walker.pos.x - Math.sin(walker.facing) * 1.6; mate.tz = walker.pos.z + Math.cos(walker.facing) * 1.6; }
      else if (mate.path.length) { mate.tx = mate.path[0].x; mate.tz = mate.path[0].z; }
      const ddx = mate.tx - mate.x; const ddz = mate.tz - mate.z; const dist = Math.hypot(ddx, ddz);
      const stepLen = Math.min(dist, (fast && !mate.follow ? 9 : 2.4) * dt);
      if (dist > 0.03) { mate.x += ddx / dist * stepLen; mate.z += ddz / dist * stepLen; mate.walked += stepLen; mate.facing = Math.atan2(ddx, -ddz); }
      if (mate.path.length && !mate.follow && dist <= 0.05) {
        // 道すじの次の点へ。行き着いたら：分電盤ならつなぐ、持ち場なら待つ
        mate.path.shift();
        if (!mate.path.length) {
          if (mate.task === 'go') { mate.task = 'plug'; mate.timer = 1.4; mate.facing = Math.PI; partner.setPose('work'); }
          else { mate.task = null; mate.facing = job === 'job3' ? Math.PI / 2 : Math.PI; refresh(); }
        }
      } else if (mate.task === 'plug') {
        mate.timer -= dt;
        if (mate.timer <= 0) {
          powered = true; mate.task = 'back'; partner.setPose(null);
          mate.path = [...PANEL_ROUTE[job].slice(0, -1).reverse(), MATE_HOME[job]].map((p) => ({ ...p }));
          ui.bubble('partner', T.SPEECH.askPowerOk); sound.play('ack'); refresh();
        }
      }
      partner.place(mate.x, surfaceY(mate.x, mate.z), mate.z, mate.follow ? walker.facing : mate.facing);
      partner.walk(mate.walked * 4.2, dist > 0.05 ? 1 : 0);
      if (bossAt) {
        // 元請け：まっすぐ走ってくる
        const bx = bossAt.tx - bossAt.x; const bz = bossAt.tz - bossAt.z; const bd = Math.hypot(bx, bz);
        const st = Math.min(bd, (fast ? 40 : 7.5) * dt);
        if (bd > 0.03) { bossAt.x += bx / bd * st; bossAt.z += bz / bd * st; bossAt.walked += st; bossAt.facing = Math.atan2(bx, -bz); }
        else if (bossAt.done) { const res = bossAt.done; bossAt.done = null; boss.setPose(null); res(); }
        bossAt.y += (surfaceY(bossAt.x, bossAt.z) - bossAt.y) * Math.min(1, dt * 12);
        boss.place(bossAt.x, bossAt.y, bossAt.z, bossAt.facing);
        boss.walk(bossAt.walked * 3.2, bd > 0.03 ? 1 : 0);
      }
      if (carried.visible) {
        // 矢板は、右肩に担いで、右手で押さえる。長手を歩く向きにそろえる。左手は空けておく（carry.js）
        const c = shoulderCarry(player.shoulder(), walker.facing);
        carried.position.set(c.x, c.y, c.z);
        carried.rotation.set(0, c.yaw, c.tilt);
      }

      // 立ち位置を選ぶ引いた視点では、手前に立っている相番者が画面をふさぐので、その間だけ見せない
      partner.root.visible = !(stanceOpen() || (mode === 'cut' && cut.phase === 'kick'));
      // 立ち位置の半透明の人：選んだ人は、黄色く濃くする
      for (const g of ghosts) {
        const hit = mode === 'cut' && cut.phase === 'kick' && cut.stance === g.where;      // キックバックで丸のこが当たる人
        g.person.root.visible = stanceOpen() || hit;
        if (!g.person.root.visible) continue;
        const p = cutView.stancePoint(cut, g.where);
        g.person.place(p.x, 0, p.z, 0);
        const on = cut.stance === g.where;
        g.mat.opacity = hit ? 0.6 : on ? 0.72 : 0.4; g.mat.color.setHex(hit ? 0xd8281e : on ? 0xf6c21c : 0xffffff);
      }
      if (vanDoor) { vanState.open += (vanState.target - vanState.open) * Math.min(1, dt * 5); vanDoor.rotation.x = VAN_DOOR_OPEN * vanState.open; }
      updateGuide(dt, live && mode === 'walk' && !busy && !ui.panel);
      view.syncSoil();
      view.update(dt);
      cutView.sync(cut, { powered }, dt);
      if (mode === 'work' && viewSide) { const c = sideCam(viewSide); scene.lookFrom(c.pos, c.look, dt); }
      else if (mode === 'work') scene.work(VIEW, dt, 0, ui.handWidth());
      else if (mode === 'cut') scene.work(stanceOpen() || cut.phase === 'kick' ? STANCE_VIEW : CUT_VIEW, dt, ui.panelWidth(), 0);
      else if (mode === 'jobview') { const c = J.camera(); scene.lookFrom(c.pos, c.look, dt); }
      else scene.follow({ x: walker.pos.x, y: py, z: walker.pos.z }, walker.yaw + glanceYaw(), dt);
      const sawing = mode === 'cut' && (cut.phase === 'cutting' || (cut.phase === 'spin' && !cut.stopped));
      sound.spray(sawing || (scraping && mode === 'work'), sawing ? 1 : 5);
      sound.water(!!J && live && J.spraying());
      sound.engine(1.2, live && !(J && J.hoeOff && J.hoeOff()) && Math.hypot(walker.pos.x - hoe.root.position.x, walker.pos.z - hoe.root.position.z) < 14);
    }
    if (stopped) { sound.spray(false, 5); sound.water(false); }
    ui.setPads(mode === 'walk' && live && !stopped && !ui.panel, input.stick, input.looking());
    ui.setMarks(ui.paused ? [] : mode === 'work' ? workMarks() : mode === 'cut' ? cutMarks() : mode === 'jobview' ? J.viewMarks() : J && live && mode === 'walk' ? J.marks() : []);
    ui.update();
    scene.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
