// 矢板を丸のこで切る作業。画面は持たない。決まりはアニメ教材の原稿（丸のこの使い方）から。
// 手順（竹谷さんの指示）：スケールで端から測って線を引く → 切り落とす側に斜線 → 板を動かす → クランプで止める → 立ち位置を選ぶ → 切り始める
// 位置は、作業台の左端を0とした左右の位置（m）。

export const STOCK = 1.8;          // 切る前の矢板の長さ
export const BENCH = 1.2;          // 作業台の長さ
export const SPIN_SECONDS = 2.5;   // 切り終わってから、刃が止まるまで
export const FEED_LIMIT = 0.9;     // 送る速さの上限（これより速いと「無理に押している」）
const FEED_TOTAL = 0.55;           // 切り終わるまでに送る量
export const KICK_AT = 0.3;         // 立ち位置が悪いとき、ここまで切り進んだ所でキックバックする
const OVERHANG = 0.03;             // 切る所は、作業台の端からこれ以上外に出す

export const STANCES = ['left', 'behind', 'right'];   // 立ち位置：体を逃がした左／丸のこの真後ろ／体を逃がした右

export const CUT_MISTAKES = ['noClamp', 'cutSupported', 'adjustPlugged', 'bladeDeep', 'noCoverCheck', 'noGoggles', 'pushHard', 'putEarly'];

export function createCut() {
  let strain = 0; let spin = 0;
  const c = {
    phase: 'setup',        // setup（準備）→ cutting（切っている）→ spin（刃が止まるのを待つ）→ done。kick＝キックバックした（そこで終わり）
    pos: -0.3,             // 板の左端の位置。はじめは、切る所が作業台の上にのっている
    mark: null,            // 線の位置（板の左端からの長さ）
    hatched: false,        // 切り落とす側に斜線を入れたか
    clamped: false,
    plugged: true,         // 前に使った人が、プラグを差したままにしている
    depth: 'deep',         // 刃の出：'shallow'｜'ok'（材の厚さ＋数ミリ）｜'deep'
    coverChecked: false,
    goggles: false,
    stance: null,          // 'left'（体を逃がした左。これだけが正しい）｜'behind'（丸のこの真後ろ）｜'right'（体を逃がした右）
    progress: 0,
    get stopped() { return c.phase === 'spin' && spin <= 0; },
    cutLine: () => c.pos + (c.mark === null ? 0 : c.mark),
    // 丸のこを切る線に当てているか（クランプで止めてから。測って線を引く間は、わきに置いたまま）
    get sawReady() { return c.phase !== 'setup' || c.clamped; },
    // 今やる手順：mark（測って線を引く）→ hatch（斜線）→ move（板を動かす）→ clamp → stance（立ち位置）→ start
    get step() {
      if (c.mark === null) return 'mark';
      if (!c.hatched) return 'hatch';
      if (!c.clamped) return c.cutLine() < BENCH + OVERHANG ? 'move' : 'clamp';
      return c.stance === null ? 'stance' : 'start';
    },
    // 板を動かす（斜線を入れてから。クランプで止めたら動かない）
    slide(dx) { if (c.phase === 'setup' && c.hatched && !c.clamped) c.pos = Math.min(0.3, Math.max(-(STOCK - 0.4), c.pos + dx)); },
    // スケールで端から測って、線を引く。引き直すと、斜線は消える。クランプで止めたあとは引き直せない
    setMark(m) {
      if (c.phase !== 'setup' || c.clamped) return;
      c.mark = Math.min(STOCK - 0.05, Math.max(0.5, Math.round(m * 100) / 100));
      c.hatched = false;
    },
    // 切り落とす側に斜線を入れる。u：押した所（板の左端からの長さ）
    hatch(u) {
      if (c.phase !== 'setup') return { ok: false };
      if (c.mark === null) return { ok: false, note: 'needMark' };
      if (u <= c.mark) return { ok: false, note: 'hatchKeep' };
      c.hatched = true;
      return { ok: true };
    },
    clamp() { if (c.phase === 'setup') c.clamped = !c.clamped; },
    plug() { if (c.phase === 'setup') c.plugged = !c.plugged; },
    setDepth(v) {
      if (c.phase !== 'setup') return { ok: false };
      if (c.plugged) return { ok: false, mistake: 'adjustPlugged' };
      c.depth = v;
      return { ok: true };
    },
    checkCover() { if (c.phase === 'setup') c.coverChecked = true; },
    wear() { if (c.phase === 'setup') c.goggles = true; },
    stand(where) { if (c.phase === 'setup' && (where === null || STANCES.includes(where))) c.stance = where; },
    // 斜線を消す（線を引き直すとき）
    unhatch() { if (c.phase === 'setup' && !c.clamped) c.hatched = false; },
    // 切り始める。足りない準備は note、守っていない決まりは mistake で、1つずつ返す
    begin({ powered }) {
      if (c.phase !== 'setup') return { ok: false };
      if (c.mark === null) return { ok: false, note: 'needMark' };
      if (!c.hatched) return { ok: false, note: 'needHatch' };
      if (!powered) return { ok: false, note: 'noPower' };
      if (!c.plugged) return { ok: false, note: 'plugOut' };
      if (!c.clamped) return { ok: false, mistake: 'noClamp' };
      if (c.stance === null) return { ok: false, note: 'needStance' };
      if (c.depth === 'shallow') return { ok: false, note: 'bladeShallow' };
      if (c.cutLine() < BENCH + OVERHANG) return { ok: false, mistake: 'cutSupported' };
      if (c.depth === 'deep') return { ok: false, mistake: 'bladeDeep' };
      if (!c.coverChecked) return { ok: false, mistake: 'noCoverCheck' };
      if (!c.goggles) return { ok: false, mistake: 'noGoggles' };
      c.phase = 'cutting';
      return { ok: true };
    },
    // 丸のこを送る。amount：この間に送った量、dt：その時間（秒）
    feed(amount, dt) {
      if (c.phase !== 'cutting' || dt <= 0) return null;
      const speed = amount / dt;
      if (speed > FEED_LIMIT) {
        strain += dt * 3.2;
        if (strain >= 1) { strain = 0; c.progress = Math.max(0, c.progress - 0.2); return { ok: false, mistake: 'pushHard' }; }
        return null;      // 押しすぎの間は、進まない
      }
      strain = Math.max(0, strain - dt);
      c.progress = Math.min(1, c.progress + amount / FEED_TOTAL);
      // 丸のこの真後ろ・体を逃がした右に立っていると、キックバックする
      if (c.stance !== 'left' && c.progress >= KICK_AT) { c.phase = 'kick'; return { ok: false, kickback: true }; }
      if (c.progress >= 1) { c.phase = 'spin'; spin = SPIN_SECONDS; }
      return null;
    },
    tick(dt) { if (c.phase === 'spin') spin = Math.max(0, spin - dt); else strain = Math.max(0, strain - dt * 0.5); },
    spinLeft: () => spin,
    // 丸のこを置く
    put() {
      if (c.phase !== 'spin') return { ok: false };
      if (spin > 0) return { ok: false, mistake: 'putEarly' };
      c.phase = 'done';
      return { ok: true, length: c.mark };
    },
  };
  return c;
}
