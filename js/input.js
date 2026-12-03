// 操作の入力。歩くとき：画面の左側が歩くスティック、右側が視点。作業のとき：1本の指（マウス）でなぞる。
// キーボード：W・A・S・D／矢印の上下＝歩く、矢印の左右＝向き。

const STICK_RADIUS = 56;      // スティックをいっぱいに倒す指の動き（px）
const LOOK_PER_PX = 0.0065;   // 指1pxあたりの向きの変化（ラジアン）
const KEY_TURN = 2.2;         // キーで向きを変える速さ（ラジアン/秒）
const STICK_AREA = 0.42;      // 画面の左からこの割合までが、スティックの場所
export const PAD = 88;        // 移動の丸・視点の丸の中心（画面の左下・右下の角からの距離 px）
const PAD_GRAB = 84;          // 丸の中心からこの距離までは、丸をつかんだことにする
const TAP_MOVE = 12;          // 歩いている画面で、これより動かさずに離したら「押した」とみなす（px）
const TAP_MS = 400;           // 同じく、押してから離すまでの時間

export function createInput(canvas) {
  const input = {
    mode: 'off',               // 'walk'｜'work'｜'off'
    stick: { active: false, ox: 0, oy: 0, x: 0, y: 0 },
    work: { down: false, x: 0, y: 0, startX: 0, startY: 0, dx: 0, dy: 0, tapped: null, pressed: null },
  };
  let stickId = null; let lookId = null; let workId = null;
  let lookDelta = 0;
  let lastLookX = 0;
  const downs = new Map();     // 歩いている画面で押した所（指ごと）。物をタッチしたかを見るのに使う
  let walkTap = null;
  const keys = new Set();

  const resetWalk = () => { stickId = null; lookId = null; input.stick.active = false; input.stick.x = 0; input.stick.y = 0; };

  canvas.addEventListener('pointerdown', (e) => {
    if (input.mode === 'walk') {
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + PAD; const cy = rect.bottom - PAD;
      const onPad = Math.hypot(e.clientX - cx, e.clientY - cy) < PAD_GRAB;
      if (!onPad) downs.set(e.pointerId, { x: e.clientX, y: e.clientY, at: performance.now() });
      // マウスは丸をつかんだときだけ歩く。指は、画面の左側ならどこでも歩ける（丸の上なら丸の中心が基準）
      const left = e.pointerType === 'mouse' ? onPad : (e.clientX - rect.left) < rect.width * STICK_AREA;
      if (left && stickId === null) {
        stickId = e.pointerId;
        Object.assign(input.stick, { active: true, ox: onPad ? cx : e.clientX, oy: onPad ? cy : e.clientY, x: 0, y: 0 });
        if (onPad) { let x = (e.clientX - cx) / STICK_RADIUS; let y = (e.clientY - cy) / STICK_RADIUS; const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; } input.stick.x = x; input.stick.y = y; }
      } else if (lookId === null) {
        lookId = e.pointerId; lastLookX = e.clientX;
      }
    } else if (input.mode === 'work' && workId === null) {
      workId = e.pointerId;
      Object.assign(input.work, { down: true, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, pressed: { x: e.clientX, y: e.clientY } });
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
    const d = downs.get(e.pointerId);
    if (d) {
      downs.delete(e.pointerId);
      if (e.type === 'pointerup' && input.mode === 'walk' && Math.hypot(e.clientX - d.x, e.clientY - d.y) < TAP_MOVE && performance.now() - d.at < TAP_MS) walkTap = { x: e.clientX, y: e.clientY };
    }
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
    const out = { down: w.down, x: w.x, y: w.y, dx: w.dx, dy: w.dy, tapped: w.tapped, pressed: w.pressed, startX: w.startX, startY: w.startY };
    w.dx = 0; w.dy = 0; w.tapped = null; w.pressed = null;
    return out;
  };
  input.looking = () => lookId !== null;
  // 歩いている画面で、動かさずに押して離した所（1回だけ）。無ければ null
  input.readTap = () => { const t = walkTap; walkTap = null; return t; };
  // 歩きの入力を空にする（押しっぱなしのキーや倒したままのスティックを、いったん切る）
  input.reset = () => { keys.clear(); resetWalk(); lookDelta = 0; downs.clear(); walkTap = null; };
  input.setMode = (mode) => {
    if (input.mode === mode) return;
    input.mode = mode;
    resetWalk(); workId = null; lookDelta = 0; downs.clear(); walkTap = null;
    Object.assign(input.work, { down: false, dx: 0, dy: 0, tapped: null, pressed: null });
  };
  return input;
}
