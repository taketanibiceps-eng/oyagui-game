// 操作の入力。歩くとき：画面の左側が歩くスティック、右側が視点。作業のとき：1本の指（マウス）でなぞる。
// キーボード：W・A・S・D／矢印の上下＝歩く、矢印の左右＝向き。

const STICK_RADIUS = 56;      // スティックをいっぱいに倒す指の動き（px）
const LOOK_PER_PX = 0.0065;   // 指1pxあたりの向きの変化（ラジアン）
const KEY_TURN = 2.2;         // キーで向きを変える速さ（ラジアン/秒）
const STICK_AREA = 0.42;      // 画面の左からこの割合までが、スティックの場所

export function createInput(canvas) {
  const input = {
    mode: 'off',               // 'walk'｜'work'｜'off'
    stick: { active: false, ox: 0, oy: 0, x: 0, y: 0 },
    work: { down: false, x: 0, y: 0, startX: 0, startY: 0, dx: 0, dy: 0, tapped: null },
  };
  let stickId = null; let lookId = null; let workId = null;
  let lookDelta = 0;
  let lastLookX = 0;
  const keys = new Set();

  const resetWalk = () => { stickId = null; lookId = null; input.stick.active = false; input.stick.x = 0; input.stick.y = 0; };

  canvas.addEventListener('pointerdown', (e) => {
    if (input.mode === 'walk') {
      const rect = canvas.getBoundingClientRect();
      const left = e.pointerType !== 'mouse' && (e.clientX - rect.left) < rect.width * STICK_AREA;
      if (left && stickId === null) {
        stickId = e.pointerId;
        Object.assign(input.stick, { active: true, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
      } else if (lookId === null) {
        lookId = e.pointerId; lastLookX = e.clientX;
      }
    } else if (input.mode === 'work' && workId === null) {
      workId = e.pointerId;
      Object.assign(input.work, { down: true, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0 });
    }
    try { canvas.setPointerCapture(e.pointerId); } catch { /* 古い機種 */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) {
      let x = (e.clientX - input.stick.ox) / STICK_RADIUS; let y = (e.clientY - input.stick.oy) / STICK_RADIUS;
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      input.stick.x = x; input.stick.y = y;
    } else if (e.pointerId === lookId) {
      lookDelta += (e.clientX - lastLookX) * LOOK_PER_PX;
      lastLookX = e.clientX;
    } else if (e.pointerId === workId) {
      input.work.dx += e.clientX - input.work.x; input.work.dy += e.clientY - input.work.y;
      input.work.x = e.clientX; input.work.y = e.clientY;
    }
  });
  const end = (e) => {
    if (e.pointerId === stickId) { stickId = null; input.stick.active = false; input.stick.x = 0; input.stick.y = 0; }
    if (e.pointerId === lookId) lookId = null;
    if (e.pointerId === workId) {
      workId = null; input.work.down = false;
      const moved = Math.hypot(e.clientX - input.work.startX, e.clientY - input.work.startY);
      if (e.type === 'pointerup' && moved < 12) input.work.tapped = { x: e.clientX, y: e.clientY };
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  window.addEventListener('keydown', (e) => { if (!e.repeat) keys.add(e.key.toLowerCase()); });
  window.addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); });
  window.addEventListener('blur', () => { keys.clear(); resetWalk(); });

  // 歩きの入力を読む（1コマに1回）。mx＝右、mz＝前、look＝向きの変化
  input.readWalk = (dt) => {
    let mx = input.stick.x; let mz = -input.stick.y;
    if (keys.has('w') || keys.has('arrowup')) mz += 1;
    if (keys.has('s') || keys.has('arrowdown')) mz -= 1;
    if (keys.has('d')) mx += 1;
    if (keys.has('a')) mx -= 1;
    let look = lookDelta; lookDelta = 0;
    if (keys.has('arrowright') || keys.has('e')) look += KEY_TURN * dt;
    if (keys.has('arrowleft') || keys.has('q')) look -= KEY_TURN * dt;
    return { mx: Math.max(-1, Math.min(1, mx)), mz: Math.max(-1, Math.min(1, mz)), look };
  };
  // 作業の指の動きを読む。dx, dy は前に読んでからの動き。tapped は、動かさずに離した所（1回だけ）
  input.readWork = () => {
    const w = input.work;
    const out = { down: w.down, x: w.x, y: w.y, dx: w.dx, dy: w.dy, tapped: w.tapped };
    w.dx = 0; w.dy = 0; w.tapped = null;
    return out;
  };
  // 歩きの入力を空にする（押しっぱなしのキーや倒したままのスティックを、いったん切る）
  input.reset = () => { keys.clear(); resetWalk(); lookDelta = 0; };
  input.setMode = (mode) => {
    if (input.mode === mode) return;
    input.mode = mode;
    resetWalk(); workId = null; lookDelta = 0;
    Object.assign(input.work, { down: false, dx: 0, dy: 0, tapped: null });
  };
  return input;
}
