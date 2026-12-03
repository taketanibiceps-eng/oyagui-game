// 操作画面（3Dの上に重ねる DOM）。帯、ボタン、持ち物、吹き出し、止めて出す文、倉庫、結果。
// 説明文は自動では出さない。出すのは「説明」を押したときだけ。

import { BUTTON, TITLE, INTRO, CONTROLS, ROTATE, MISTAKE_TITLE, ORDER, STORE, BAG, RESULT, GUIDE_LEAD, guideLeft, LIFE_NAME, SAFETY_NAME, safetyPlus } from './text.js';
import { PAD } from './input.js';
import { splitButtons } from './choice.js';

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

const ARM_DELAY_MS = 400;    // ボタンが出てから受け付けるまでの間

// 模型の無い物の絵（作業③で釜場に敷くブロック）
const EXTRA_PICS = {
  block: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64"><g stroke="#3d4248" stroke-width="2.5" stroke-linejoin="round"><path d="M10 26 L58 16 L88 24 L40 36 Z" fill="#c9cdd1"/><path d="M10 26 L40 36 V56 L10 46 Z" fill="#a4a9af"/><path d="M40 36 L88 24 V44 L40 56 Z" fill="#8d9399"/><path d="M26 27 L40 24 L50 27 L36 30 Z M52 22 L66 19 L76 22 L62 25 Z" fill="#5d6268"/></g></svg>'),
};

// ライフの印（ハート）
const HEART = '<svg viewBox="0 0 24 22" width="19" height="17" aria-hidden="true"><path d="M12 20.5 C4.5 14.6 1.5 11 1.5 7 A5.2 5.2 0 0 1 12 4.6 A5.2 5.2 0 0 1 22.5 7 C22.5 11 19.5 14.6 12 20.5 Z" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';

// 退場の画面に出す、元請けの顔（鬼の形相）
const ANGRY_FACE = '<svg viewBox="0 0 120 104" width="92" height="80" aria-hidden="true">' + '<circle cx="60" cy="62" r="38" fill="#d8281e" stroke="#1a1a1a" stroke-width="3"/>' + '<path d="M20 52 A40 40 0 0 1 100 52 L108 57 L12 57 Z" fill="#ffffff" stroke="#1a1a1a" stroke-width="3" stroke-linejoin="round"/>' + '<path d="M30 62 L54 73 M90 62 L66 73" stroke="#1a1a1a" stroke-width="6" stroke-linecap="round"/>' + '<circle cx="46" cy="76" r="5" fill="#ffffff"/><circle cx="74" cy="76" r="5" fill="#ffffff"/>' + '<circle cx="47" cy="76" r="2.2" fill="#1a1a1a"/><circle cx="73" cy="76" r="2.2" fill="#1a1a1a"/>' + '<path d="M42 92 Q60 82 78 92 L75 98 Q60 91 45 98 Z" fill="#ffffff" stroke="#1a1a1a" stroke-width="2.5" stroke-linejoin="round"/>' + '<path d="M52 90 V95 M60 88.5 V93.5 M68 90 V95" stroke="#1a1a1a" stroke-width="1.6"/>' + '<path d="M104 22 l8 -6 M108 30 l10 0 M100 14 l2 -9" stroke="#d8281e" stroke-width="4" stroke-linecap="round"/>' + '<path d="M16 22 l-8 -6 M12 30 l-10 0 M20 14 l-2 -9" stroke="#d8281e" stroke-width="4" stroke-linecap="round"/>' + '</svg>';

export function createUI(root, onAction, { screenPos } = {}) {
  root.textContent = '';
  const band = el('div', 'band');
  const tools = el('div', 'tools');
  const helpBtn = el('button', 'tool-btn', BUTTON.help);
  const soundBtn = el('button', 'tool-btn', BUTTON.soundOn);
  const orderBtn = el('button', 'tool-btn', BUTTON.order);
  for (const [b, ev] of [[helpBtn, 'help'], [soundBtn, 'sound'], [orderBtn, 'order']]) {
    b.type = 'button';
    b.addEventListener('click', (e) => { e.preventDefault(); if (!paused && !panel) onAction(ev); });
  }
  tools.append(helpBtn, soundBtn, orderBtn);
  const timer = el('div', 'timer');
  const chip = el('div', 'chip');
  const status = el('div', 'status');       // ライフ（不安全行動で減る）と、安全スコア（安全な行いで増える）
  const livesBox = el('span', 'lives'); const safeBox = el('span', 'safe');
  status.append(livesBox, safeBox);
  const guide = el('div', 'guide');         // 次に行く所（歩いているとき）
  const pluses = el('div', 'pluses');       // 安全スコアが増えたときの演出
  const toast = el('div', 'toast');
  const bar = el('div', 'bar');
  const ask = el('div', 'ask');             // 画面の真ん中に出す選択（挙手・左右の確認）
  const hand = el('div', 'hand');
  const side = el('div', 'side');           // 左に並べる点検の項目（矢板を切る場面）
  const inventory = el('button', 'inventory');
  inventory.type = 'button';
  inventory.addEventListener('click', (e) => { e.preventDefault(); if (!paused && !panel) onAction('bag'); });
  const stick = el('div', 'stick'); const knob = el('div', 'stick-knob'); stick.append(knob);
  const lookpad = el('div', 'lookpad', '◀　▶');
  const marks = el('div', 'marks');
  const bubbles = el('div', 'bubbles');
  const overlay = el('div', 'overlay');
  const rotate = el('div', 'rotate', ROTATE);
  root.append(marks, bubbles, band, tools, timer, chip, status, guide, toast, bar, ask, hand, side, inventory, stick, lookpad, pluses, overlay, rotate);
  for (const n of [band, tools, timer, chip, status, guide, toast, hand, side, inventory, stick, lookpad, overlay]) n.hidden = true;
  let lastSide = '';

  let armedAt = 0;
  let lastButtons = '';
  let lastHand = '';
  let paused = false;        // 文を出して止めている（時計も止まる）
  let panel = null;          // 'store'｜'boards'：開いている間も時計は進む
  let toastTimer = 0;
  const liveBubbles = new Set();
  const markNodes = new Map();
  let storeButtons = null; let storeHeld = null; let storeLabel = STORE.held; let storeMax = 0;
  let lastLives = null; let lastSafety = null; let lastGuide = '';

  function button(label, kind, handler) {
    const b = el('button', 'btn btn-' + kind, label);
    b.type = 'button';
    b.addEventListener('click', (e) => { e.preventDefault(); handler(); });
    return b;
  }
  function card(...children) {
    overlay.textContent = '';
    const c = el('div', 'card');
    c.append(...children);
    overlay.append(c);
    overlay.hidden = false;
    return c;
  }
  function closeOverlay() { overlay.hidden = true; overlay.textContent = ''; paused = false; panel = null; storeButtons = null; }
  // 持ち物の目盛り（パラメーター）。count 個ぶんを塗る。max 以上で赤
  function gauge(count, max) {
    const g = el('span', 'gauge' + (count >= max ? ' is-full' : ''));
    for (let i = 0; i < max; i++) g.append(el('span', 'gauge-cell' + (i < count ? ' is-on' : '')));
    return g;
  }
  function list(className, lines) { const ul = el('ul', className); for (const line of lines) ul.append(el('li', '', line)); return ul; }

  const ui = {
    get paused() { return paused; },
    get panel() { return panel; },
    get armed() { return performance.now() >= armedAt; },
    portrait: () => window.innerHeight > window.innerWidth,
    close: closeOverlay,

    // はじめの画面。jobs：[[id, 名前], …]。作業を1つ選んで始める
    showIntro(touch, jobs = [['job1', BUTTON.start]]) {
      paused = true;
      const row = el('div', 'job-row');
      for (const [id, name] of jobs) { const b = button(name, 'primary', () => { closeOverlay(); onAction('start:' + id); }); b.dataset.job = id; row.append(b); }
      card(el('h1', 'title', TITLE), list('how', [...INTRO, touch ? CONTROLS.touch : CONTROLS.mouse]), row);
    },

    setStep(label) { if (band.textContent !== label) band.textContent = label; band.hidden = !label; },
    setTools(visible, orderVisible) { tools.hidden = !visible; orderBtn.hidden = !orderVisible; },
    setSound(on) { soundBtn.textContent = on ? BUTTON.soundOn : BUTTON.soundOff; },
    setTimer(text) { timer.hidden = text === null; if (text !== null && timer.textContent !== text) timer.textContent = text; },
    setChip(text) { chip.hidden = !text; if (text && chip.textContent !== text) chip.textContent = text; },

    // ライフ（ハート）。n：残り、max：はじめの数。null で隠す。減ったときは、減ったハートを揺らして消す
    setLives(n, max = 3) {
      status.hidden = n === null;
      if (n === null || n === lastLives) { if (n === null) lastLives = null; return; }
      const lost = lastLives !== null && n < lastLives;
      lastLives = n;
      livesBox.textContent = '';
      livesBox.title = LIFE_NAME; livesBox.setAttribute('aria-label', LIFE_NAME + ' ' + n + '／' + max);
      livesBox.dataset.lives = String(n);
      for (let i = 0; i < max; i++) {
        const h = el('span', 'life' + (i < n ? '' : ' is-lost') + (lost && i === n ? ' is-losing' : ''));
        h.innerHTML = HEART;
        livesBox.append(h);
      }
      if (lost) { status.classList.remove('is-hit'); void status.offsetWidth; status.classList.add('is-hit'); }
    },
    // 安全スコア。増えたときは、数字をはずませる
    setSafety(score) {
      if (score === lastSafety) return;
      const up = lastSafety !== null && score > lastSafety;
      lastSafety = score;
      safeBox.textContent = '';
      safeBox.append(el('span', 'safe-name', SAFETY_NAME[0]), el('span', 'safe-name safe-long', SAFETY_NAME[1]), el('span', 'safe-num', String(score)));
      safeBox.dataset.score = String(score);
      if (up) { safeBox.classList.remove('is-up'); void safeBox.offsetWidth; safeBox.classList.add('is-up'); }
    },
    // 安全な行いができた：「＋10 装備よし」を、画面の上のほうに浮かべる
    pluses: [],
    plus(points, word) {
      ui.pluses.push({ points, word });
      const p = el('div', 'plus');
      p.append(el('b', '', safetyPlus(points)), el('span', '', word));
      pluses.append(p);
      setTimeout(() => p.remove(), 2000);
    },
    // 次に行く所。text：することの一言、meters：そこまでの道のり。null で隠す
    setGuide(text, meters = 0) {
      guide.hidden = !text;
      if (!text) { lastGuide = ''; return; }
      const left = guideLeft(Math.round(meters));
      const key = text + '|' + left;
      if (key === lastGuide) return;
      lastGuide = key;
      guide.textContent = '';
      guide.append(el('span', 'guide-lead', GUIDE_LEAD), el('span', 'guide-text', text), el('span', 'guide-left', left));
    },

    // 右上のボタン。同じ並びなら作り直さない。挙手・左右の確認だけは、画面の真ん中に出す（choice.js）
    setButtons(items) {
      const key = items.map((b) => b.event + '=' + b.label).join('|');
      if (key === lastButtons) return;
      lastButtons = key;
      armedAt = performance.now() + ARM_DELAY_MS;
      bar.textContent = ''; ask.textContent = '';
      const press = (event) => () => { if (!paused && !panel && performance.now() >= armedAt) onAction(event); };
      const { bar: side, center } = splitButtons(items);
      for (const { event, label, kind } of side) bar.append(button(label, kind || 'act', press(event)));
      for (const { event, label, kind, slot } of center) {
        const b = button(label, kind || 'act', press(event));
        b.style.gridColumn = String(slot);
        ask.append(b);
      }
    },

    // 歩いているときの持ち物（名前の並び）。null で隠す
    // 歩いているときの持ち物。max：一度に運べる数。目盛りは、いっぱい（max 以上）で赤くなる
    setInventory(names, max = 5) {
      inventory.hidden = names === null;
      if (names === null) return;
      const key = names.join('|') + '>' + max;
      if (inventory.dataset.key === key) return;
      inventory.dataset.key = key;
      inventory.textContent = '';
      inventory.classList.toggle('is-full', names.length >= max);
      inventory.append(gauge(names.length, max), el('span', 'inv-text', BAG.count(names.length, max) + (names.length ? '：' + names.join('・') : '')));
    },

    // 作業の画面で、手に持つ道具を選ぶ並び。items：[{id, label}]、current：今の道具
    // icons：道具の絵（id → 画像）。絵のある道具は、字ではなく絵で見せる（絵が作れなかったときは、字のまま）
    // 「手ぶら」のボタンは置かない。持っている道具をもう一度押すと、手が空く（choice.js の nextHand）。並べる物が無ければ出さない
    setHand({ visible, items = [], current = null, icons = new Map() }) {
      hand.hidden = !visible || items.length === 0;
      if (hand.hidden) return;
      const pics = icons.size > 0;
      hand.classList.toggle('is-pics', pics);
      const n = items.length;
      const one = Math.floor((window.innerHeight - hand.offsetTop - 16 - (n - 1) * 3) / n);
      const two = one < (pics ? 38 : 26);   // 1列だと小さくなりすぎるときは、2列にする
      hand.classList.toggle('is-two', two);
      const rows = two ? Math.ceil(n / 2) : n;
      const room = window.innerHeight - hand.offsetTop - 16 - (rows - 1) * 3;
      const h = Math.max(pics ? 28 : 22, Math.min(pics ? 48 : 32, Math.floor(room / rows)));
      if (hand.dataset.h !== String(h)) { hand.dataset.h = String(h); hand.style.setProperty('--hand-h', h + 'px'); }
      const key = items.map((i) => i.id).join('|') + '>' + current;
      if (key === lastHand) return;
      lastHand = key;
      hand.textContent = '';
      for (const it of items) {
        const pic = icons.get(it.id) || (pics ? EXTRA_PICS[it.id] : null);
        const b = el('button', 'hand-btn' + (current === it.id ? ' is-on' : '') + (pic ? ' has-pic' : ''));
        b.type = 'button';
        b.dataset.tool = it.id;
        b.title = it.label; b.setAttribute('aria-label', it.label);
        if (pic) { const img = el('img', 'hand-pic'); img.src = pic; img.alt = ''; img.draggable = false; b.append(img); }
        b.append(el('span', 'hand-name', it.label));      // 絵があるときは見せない（読み上げと確認用に残す）
        // なぞっている指とは別の指でも持ち替えられるよう、pointerdown で受ける
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!paused) onAction('hand:' + it.id); });
        hand.append(b);
      }
    },

    // 手に持つ道具の並びが、画面の右をどれだけ使っているか（px）
    handWidth: () => (hand.hidden ? 0 : hand.offsetWidth + 14),
    // 左に並べる点検の項目。items：[{event, label, on}]、null で隠す
    setPanel(items) {
      side.hidden = !items;
      if (!items) { lastSide = ''; return; }
      const key = items.map((i) => i.label + (i.on ? '*' : '')).join('|');
      if (key === lastSide) return;
      lastSide = key;
      side.textContent = '';
      for (const it of items) {
        const b = el('button', 'side-btn' + (it.on ? ' is-on' : ''), it.label);
        b.type = 'button'; b.dataset.event = it.event;
        b.addEventListener('click', (e) => { e.preventDefault(); if (!paused) onAction(it.event); });
        side.append(b);
      }
    },
    panelWidth: () => (side.hidden ? 0 : side.offsetWidth + 16),

    // 持ち物の一覧（持ち物の帯を押すと出る）
    showBag(items, icons = new Map()) {
      panel = 'bag';
      const grid = el('div', 'store-grid');
      for (const it of items) {
        const b = el('div', 'store-item');
        if (icons.has(it.id)) { const img = el('img', 'store-pic'); img.src = icons.get(it.id); img.alt = ''; b.append(img); }
        b.append(el('span', 'store-name', it.name));
        grid.append(b);
      }
      const head = el('div', 'store-head');
      head.append(el('div', 'store-title', BAG.title), el('div', 'store-hint', items.length ? BAG.total(items.length) : STORE.none), button(BUTTON.close, 'primary', closeOverlay));
      const c = card(head, grid);
      c.classList.add('card-store');
    },

    // 短い知らせ（操作への返事）。少しで消える
    toasts: [],
    toast(text, ms = 2600) {
      ui.toasts.push(text);
      toast.textContent = text; toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, ms);
    },

    bubble(who, text, ms = 1700) {
      const b = el('div', 'bubble bubble-' + who, text);
      const item = { who, node: b };
      bubbles.append(b);
      liveBubbles.add(item);
      ui.update();
      setTimeout(() => { b.remove(); liveBubbles.delete(item); }, ms);
    },

    // 画面を止めて、間違いの理由を出す。「わかった」で閉じる
    stop(text, extra) {
      paused = true;
      return new Promise((resolve) => {
        armedAt = performance.now() + ARM_DELAY_MS;
        const c = card(el('div', 'stop-title', MISTAKE_TITLE), el('p', 'stop-text', text), el('p', 'stop-extra', extra || ''),
          button(BUTTON.ok, 'primary', () => { if (performance.now() < armedAt) return; closeOverlay(); resolve(); }));
        c.classList.add('card-stop');
      });
    },

    showHelp({ title, lines }) {
      paused = true;
      const c = card(el('div', 'help-title', title), list('help-lines', lines), button(BUTTON.close, 'primary', closeOverlay));
      c.classList.add('card-help');
    },

    // 指示のカード。「わかった」で閉じる
    showOrder(order = ORDER) {
      paused = true;
      return new Promise((resolve) => {
        const c = card(el('div', 'order-title', order.title), el('div', 'order-from', order.from), list('order-lines', order.lines),
          button(BUTTON.ok, 'primary', () => { closeOverlay(); resolve(); }));
        c.classList.add('card-order');
      });
    },

    // 倉庫：道具を押して選ぶ。items：[{id, name}]、held：持っている id の並び
    // opts：{ title, hint, prefix }。prefix は出来事の名前の頭（'store'＝倉庫、'stash'＝作業場所に置いた道具）
    showStore(items, held, icons = new Map(), opts = {}) {
      const prefix = opts.prefix || 'store';
      panel = prefix;
      storeLabel = opts.held || STORE.held;
      storeMax = opts.max || 0;
      const grid = el('div', 'store-grid');
      storeButtons = new Map();
      for (const it of items) {
        const b = el('button', 'store-item');
        b.type = 'button'; b.dataset.tool = it.id;
        if (icons.has(it.id)) { const img = el('img', 'store-pic'); img.src = icons.get(it.id); img.alt = ''; img.draggable = false; b.append(img); }
        b.append(el('span', 'store-name', it.name));
        b.addEventListener('click', (e) => { e.preventDefault(); onAction(prefix + ':toggle:' + it.id); });
        storeButtons.set(it.id, b);
        grid.append(b);
      }
      storeHeld = el('div', 'store-held');
      const head = el('div', 'store-head');
      head.append(el('div', 'store-title', opts.title || STORE.title), el('div', 'store-hint', opts.hint || STORE.hint), button(opts.done || BUTTON.storeDone, 'primary', () => { closeOverlay(); onAction(prefix + ':done'); }));
      const c = card(head, grid, storeHeld);
      c.classList.add('card-store');
      ui.updateStore(held, items);
    },
    updateStore(held, items) {
      if (!storeButtons) return;
      for (const [id, b] of storeButtons) b.classList.toggle('is-on', held.includes(id));
      const names = held.map((id) => (items.find((t) => t.id === id) || { name: id }).name);
      storeHeld.textContent = '';
      if (storeMax) storeHeld.append(gauge(held.length, storeMax), el('span', 'inv-text', BAG.count(held.length, storeMax) + '　'));
      storeHeld.append(el('span', '', storeLabel + '：' + (names.length ? names.join('・') : STORE.none)));
    },

    showResult({ rank, lines }) {
      paused = true;
      const head = el('div', 'rank-row');
      head.append(el('div', 'rank rank-' + rank, rank), el('div', 'rank-word', RESULT.rankWord[rank]));
      const c = card(el('div', 'result-title', RESULT.title), head, list('result-lines', lines),
        button(BUTTON.retry, 'primary', () => onAction('retry')));
      c.classList.add('card-result');
    },

    // 悪い結末（労災事故・現場退場）
    // 画面を一瞬赤くする（けがをした瞬間）
    flash() { const f = el('div', 'flash'); root.append(f); setTimeout(() => f.remove(), 800); },

    showBad({ title, lines, face }) {
      paused = true;
      const parts = [el('div', 'bad-title', title), list('bad-lines', lines), button(BUTTON.retry, 'primary', () => onAction('retry'))];
      if (face) { const f = el('div', 'bad-face'); f.innerHTML = ANGRY_FACE; parts.unshift(f); }
      const c = card(...parts);
      c.classList.add('card-stop', 'card-bad');
    },

    // 移動の丸（左下）と視点の丸（右下）。歩いている間は、いつも出しておく
    setPads(visible, s, looking) {
      stick.hidden = !visible; lookpad.hidden = !visible;
      if (!visible) return;
      const base = root.getBoundingClientRect();
      const x = s.active ? s.ox - base.left : PAD; const y = s.active ? s.oy - base.top : base.height - PAD;
      stick.style.left = x + 'px'; stick.style.top = y + 'px';
      knob.style.transform = 'translate(' + (s.active ? s.x * 40 : 0) + 'px,' + (s.active ? s.y * 40 : 0) + 'px)';
      stick.classList.toggle('is-on', !!s.active);
      lookpad.classList.toggle('is-on', !!looking);
    },

    // 3Dの物に付ける札（数字や確認の印）。items：[{id, x, y, text, kind, event}]
    setMarks(items) {
      const base = root.getBoundingClientRect();
      const seen = new Set();
      for (const it of items) {
        seen.add(it.id);
        let node = markNodes.get(it.id);
        if (!node) {
          node = el(it.event ? 'button' : 'div', 'mark');
          if (it.event) { node.type = 'button'; node.addEventListener('click', (e) => { e.preventDefault(); if (!paused) onAction(node.dataset.event); }); }
          markNodes.set(it.id, node);
          marks.append(node);
        }
        if (it.event) node.dataset.event = it.event;
        const cls = 'mark mark-' + (it.kind || 'label');
        if (node.className !== cls) node.className = cls;
        if (node.textContent !== it.text) node.textContent = it.text;
        node.style.left = (it.x - base.left) + 'px'; node.style.top = (it.y - base.top) + 'px';
      }
      for (const [id, node] of markNodes) if (!seen.has(id)) { node.remove(); markNodes.delete(id); }
    },

    // 吹き出しを、話している人の頭の上に置き直す（毎コマ呼ぶ）
    update() {
      if (!screenPos) return;
      const base = root.getBoundingClientRect();
      for (const { who, node } of liveBubbles) {
        const p = screenPos(who);
        const x = Math.min(Math.max(p.x - base.left, 90), base.width - 90);
        const y = Math.min(Math.max(p.y - base.top, 150), base.height - 60);   // 上のボタンの列には重ねない
        node.style.left = x + 'px'; node.style.top = y + 'px';
      }
    },
  };
  return ui;
}
