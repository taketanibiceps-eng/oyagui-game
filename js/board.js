// 矢板。長さの合い、差し込み、かかり代、押し上げと掛矢、裏込め、くさび。画面は持たない。
// 長さの単位はメートル。

export const KAKARI_OK = 0.040;    // かかり代：片側40mm以上が目安。これ以上で満点
export const KAKARI_MIN = 0.025;   // これ未満はやり直し
export const POCKET = 0.145;       // 溝の深さ（フランジの端からウェブまで）
export const BOARD_H = 0.25;       // 矢板1枚の高さ
export const LIFT_REST = 0.02;     // 手で押し上げても残る、上の矢板との隙間（左右の平均）
const SEAT_GAP = 0.0005;           // 上の矢板との隙間がこれ以下なら「密着した」
const TILT_BAD = 0.006;            // 出来の点で、傾きをいちばん悪いとみなす左右の差
const LEAN = 0.004;                // 押し上げたとき、片方がこれだけ余計に下がっている
const GAP_START = 0.06;
const LIFT_RATE = 0.05;            // 手で押し上げる速さ（m/秒）
const HIT = 0.008;                 // 掛矢で1回叩いて詰まる量（叩いた側）
const HIT_FAR = 0.002;             // 叩いた反対の側が詰まる量
const FILL_RATE = 0.6;             // 裏込め：土を入れる速さ（1秒あたり。全部で1）
const TAMP = 0.34;                 // 突き棒で1回突いて締まる量
const GRIP_EDGE = 0.12;            // 端からこの割合より内側を持つ
const SWING_CLEAR = 0.005;         // 回し入れるときに要る余裕
const DRIVE_HITS = 2;              // くさびを叩き込む回数
// くさびの見た目（画面で分かるように、杭に向けて横へ打ち込む形にしてある）
export const WEDGE_LENGTH = 0.22;                 // くさびの全長（m）
const WEDGE_OUT = [0.18, 0.11, 0.045];            // フランジの端から出ている長さ：置いたとき → 1回叩く → 2回叩く（打ち終わり）
// 叩いた回数から、出ている長さ。叩くたびに短くなる（フランジの裏へ入る）
export function wedgeOut(hits) { return WEDGE_OUT[Math.max(0, Math.min(DRIVE_HITS, hits))]; }

// 杭の間（フランジの端から端）の空き。現場ごとに少しずつ違う
export function gapFor(seed) {
  return [1.17, 1.2, 1.23][Math.abs(seed) % 3];
}

// 長さが合うか：short＝かかり代が足りない／long＝杭の間に入らない／ok
export function fits(length, gap) {
  if ((length - gap) / 2 < KAKARI_OK - 1e-9) return 'short';      // 真ん中に合わせても40mmに届かない
  if (length > gap + POCKET - SWING_CLEAR) return 'long';
  return 'ok';
}

// 置いてある矢板3種類（短い順）。合うのは1つだけ
export function makeBoards(gap, seed) {
  const sets = [[0.03, 0.1, 0.32], [-0.02, 0.06, 0.1], [0.1, 0.2, 0.32]];   // 合うのは、杭の間＋100mm（片側50mm。±10mmずれても40mmとれる）
  const set = sets[Math.floor(Math.abs(seed) / 3) % 3];
  return set.map((d, i) => ({ id: 'b' + i, length: Math.round((gap + d) * 1000) / 1000 }));
}

// 1枚の矢板をはめる作業。bump＝その段の掘削面の出っ張り（0〜1）
// lean：押し上げたときに下がっている側（+1＝右、-1＝左）
export function createBoardFit({ gap, length, bump = 0, lean = 1 }) {
  const half = (length - gap) / 2;
  const lo = Math.max(half - POCKET, -(half + SWING_CLEAR));
  const hi = Math.min(POCKET - half, half + SWING_CLEAR);
  let tilt = 0; let swing = 0;
  let gapL = GAP_START; let gapR = GAP_START;      // 上の矢板との隙間（左の端・右の端）
  const void0 = Math.min(1, 0.4 + 0.6 * bump);     // 裏の隙間（何もしないとき）
  let filled = 0; let packed = 0;                  // 入れた土・突き固めた土（どちらも0〜1）
  const wedge = { left: -1, right: -1 };     // -1＝置いていない、0〜＝叩いた回数
  const fit = {
    phase: 'grip',      // grip → tilt → swing → slide → lift → back
    offset: 0,          // 右へずれている量
    // 持つ所（0＝左の端、1＝右の端）
    grip(t) {
      if (fit.phase !== 'grip') return { ok: false };
      if (t < GRIP_EDGE || t > 1 - GRIP_EDGE) return { ok: false, mistake: 'gripEnd' };
      fit.phase = 'tilt';
      return { ok: true };
    },
    // 片側の端を、左の杭の溝へ差し込む
    tilt(d) { if (fit.phase !== 'tilt') return; tilt = Math.min(1, tilt + Math.max(0, d)); if (tilt >= 1) fit.phase = 'swing'; },
    // もう片側を回し入れる。入った直後は、左へ寄っている
    swing(d) {
      if (fit.phase !== 'swing') return;
      swing = Math.min(1, swing + Math.max(0, d));
      if (swing >= 1) { fit.phase = 'slide'; fit.offset = lo; }
    },
    slide(dx) { if (fit.phase === 'slide') fit.offset = Math.min(hi, Math.max(lo, fit.offset + dx)); },
    kakari: () => ({ left: half - fit.offset, right: half + fit.offset }),
    confirm() {
      if (fit.phase !== 'slide') return { ok: false };
      const k = fit.kakari();
      if (Math.min(k.left, k.right) < KAKARI_MIN) return { ok: false, redo: true };
      fit.phase = 'lift';
      return { ok: true };
    },
    // 手で押し上げる。片方が少し下がったままになる
    lift(dt) {
      if (fit.phase !== 'lift') return;
      // 下がっている側は上がるのが遅い（途中で手を離しても、その分だけ傾いている）
      const restL = LIFT_REST - lean * LEAN; const restR = LIFT_REST + lean * LEAN;
      const slow = (GAP_START - Math.max(restL, restR)) / (GAP_START - Math.min(restL, restR));
      gapL = Math.max(restL, gapL - LIFT_RATE * dt * (restL > restR ? slow : 1));
      gapR = Math.max(restR, gapR - LIFT_RATE * dt * (restR > restL ? slow : 1));
    },
    // 掛矢で叩く。t：叩いた所（0＝左の端、1＝右の端）。叩いた側がよく詰まる
    hit(t = 0.5) {
      if (fit.phase !== 'lift') return false;
      const left = t < 0.5;
      gapL = Math.max(0, gapL - (left ? HIT : HIT_FAR));
      gapR = Math.max(0, gapR - (left ? HIT_FAR : HIT));
      return true;
    },
    gaps: () => ({ left: gapL, right: gapR }),
    // 左右とも、上の矢板に密着したか
    tight: () => Math.max(gapL, gapR) <= SEAT_GAP,
    // 叩き終わり（これでよし）。隙間が残っているうちは進めない。裏込めへ進む
    seat() { if (fit.phase !== 'lift' || !fit.tight()) return false; fit.phase = 'back'; return true; },
    // 裏へ土を入れる（スコップ）。入れただけでは締まらない
    fill(dt) {
      if (fit.phase !== 'back') return { ok: false };
      filled = Math.min(1, filled + FILL_RATE * dt);
      return { ok: true };
    },
    // 突き棒で突き固める。入れた土の分だけ締まる
    tamp() {
      if (fit.phase !== 'back') return false;
      packed = Math.min(filled, packed + TAMP);
      return true;
    },
    back: () => ({ filled, packed }),
    wedge(side) {
      if (fit.phase !== 'back' || wedge[side] !== -1) return false;
      wedge[side] = 0;
      return true;
    },
    drive(side) {
      if (fit.phase !== 'back' || wedge[side] < 0) return false;
      wedge[side] = Math.min(DRIVE_HITS, wedge[side] + 1);
      return true;
    },
    wedgeState: (side) => wedge[side],
    progress: () => ({ tilt, swing }),
    wedges: () => ['left', 'right'].filter((s) => wedge[s] >= DRIVE_HITS).length,
    result() {
      const k = fit.kakari();
      const voidLeft = packed >= 1 - 1e-9 ? 0 : void0 * (1 - packed);
      return { gapAbove: Math.max(gapL, gapR), tilt: gapL - gapR, kakariL: k.left, kakariR: k.right, voidLeft, wedges: fit.wedges() };
    },
  };
  return fit;
}

// 矢板1枚の出来（0＝よい、1＝悪い）
export function boardQuality({ gapAbove, tilt = 0, kakariL, kakariR, voidLeft, wedges }) {
  const gapPart = Math.min(1, gapAbove / LIFT_REST);
  const k = Math.min(kakariL, kakariR);
  const kakariPart = k >= KAKARI_OK ? 0 : Math.min(1, (KAKARI_OK - Math.max(0, k)) / (KAKARI_OK - KAKARI_MIN) * 0.8 + (k < KAKARI_MIN ? 0.2 : 0));
  const wedgePart = (2 - wedges) / 2;
  const tiltPart = Math.min(1, Math.abs(tilt) / TILT_BAD);
  return 0.2 * gapPart + 0.15 * tiltPart + 0.3 * kakariPart + 0.22 * Math.min(1, voidLeft) + 0.13 * wedgePart;
}

// 縦桟木（矢板押さえ）。矢板を全部入れ終わってから、杭の近くに左右1本ずつ当て、矢板1枚ずつと、1次分の最下段の矢板に釘で止める
export function createBattens(rows) {
  const sides = ['left', 'right'];
  const b = {
    placed: { left: false, right: false },
    nails: { left: Array(rows).fill(false), right: Array(rows).fill(false) },
    lap: { left: false, right: false },          // 1次分の最下段の矢板への重ね止め
    place(side) { if (b.placed[side]) return false; b.placed[side] = true; return true; },
    nail(side, row) {
      if (!b.placed[side] || row < 0 || row >= rows || b.nails[side][row]) return false;
      b.nails[side][row] = true;
      return true;
    },
    lapNail(side) { if (!b.placed[side] || b.lap[side]) return false; b.lap[side] = true; return true; },
    done: () => sides.every((s) => b.placed[s] && b.lap[s] && b.nails[s].every(Boolean)),
  };
  return b;
}
