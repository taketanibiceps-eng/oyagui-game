// 作業③（雨の日の水中ポンプ）の決まり。画面は持たない。
// 流れ：サニーホースの元を掘削の縁から釜場へ下ろす → ノッチタンクまで伸ばす → 先をタンクに入れて縛る → 折れを直す
//       → 釜場で、ホースをポンプにつなぐ → バンドで締める → ロープを結ぶ → ブロックを置く → ロープで下ろす → 運転 → 水が引く

export const HOSE_LENGTH = 20;      // サニーホースの長さ（m）
export const DRAIN_SECONDS = 12;    // 運転してから、水が引くまでの秒数
export const GRABS = ['rope', 'cable', 'hose'];      // 下ろすときに持つ所
export const PUMP_MISTAKES = ['noBand', 'onMud', 'cableHang', 'hoseHang', 'kink', 'endFree', 'pumpLive'];

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

export function createPump(seed = 1) {
  const rand = rng(seed * 7 + 3);
  const ok = { ok: true };
  const note = (name) => ({ ok: false, note: name });
  const mistake = (name) => ({ ok: false, mistake: name });
  const p = {
    dropped: false,      // ホースの元を、縁から釜場へ下ろしたか
    laying: false,       // ホースを持って伸ばしている途中か
    laid: 0,             // 伸ばした長さ（m）
    endFixed: false,     // 先をノッチタンクに入れて縛ったか
    kinks: [],           // 伸ばし終わると見つかる折れ。{ at：元から先までの位置（0〜1）, fixed }
    connected: false,    // ホースをポンプの吐出口につないだか
    banded: false,       // ホースバンドで締めたか
    roped: false,        // 取っ手にロープを結んだか
    block: false,        // 釜場の底にブロックを置いたか（ポンプを底から浮かせて、泥を吸わせない）
    lowered: false,
    running: false,
    water: 1,            // 掘削底にたまった水（1＝はじめの量、0＝引いた）

    // 今やること
    get step() {
      if (!p.dropped) return 'drop';
      if (!p.endFixed) return p.laying ? 'end' : 'lay';
      if (p.kinks.some((k) => !k.fixed)) return 'kinks';
      if (!p.connected) return 'connect';
      if (!p.banded) return 'band';
      if (!p.roped) return 'rope';
      if (!p.block) return 'block';
      if (!p.lowered) return 'lower';
      if (!p.running && !p.done) return 'run';
      return p.done ? 'report' : 'drain';
    },
    get done() { return p.water <= 0.02; },

    drop() { p.dropped = true; return ok; },
    startLay() {
      if (!p.dropped) return note('dropFirst');
      if (p.endFixed) return { ok: false };
      p.laying = true; p.laid = 0;
      return ok;
    },
    // ホースを持って distance（m）歩いた。長さが足りなくなったら、巻き直してやり直し
    lay(distance) {
      if (!p.laying) return { ok: false };
      p.laid += Math.max(0, distance);
      if (p.laid > HOSE_LENGTH) { p.laying = false; p.laid = 0; return { ok: false, short: true }; }
      return ok;
    },
    // 先をノッチタンクに入れて、暴れないように縛る。伸ばしたホースには、折れが2か所できている
    fixEnd() {
      if (!p.laying) return { ok: false };
      p.laying = false; p.endFixed = true;
      p.kinks = [{ at: 0.22 + 0.2 * rand(), fixed: false }, { at: 0.6 + 0.22 * rand(), fixed: false }];
      return ok;
    },
    fixKink(i) { if (!p.kinks[i] || p.kinks[i].fixed) return { ok: false }; p.kinks[i].fixed = true; return ok; },

    connect() { if (!p.dropped) return note('dropFirst'); if (p.lowered) return { ok: false }; p.connected = true; return ok; },
    band() { if (!p.connected) return note('connectFirst'); p.banded = true; return ok; },
    tie() { p.roped = true; return ok; },
    setBlock() { if (p.lowered) return { ok: false }; p.block = true; return ok; },
    // 釜場へ下ろす。by：持つ所（'rope'｜'cable'｜'hose'）
    lower(by) {
      if (p.lowered) return { ok: false };
      if (by === 'cable') return mistake('cableHang');
      if (by === 'hose') return mistake('hoseHang');
      if (!p.roped) return note('ropeFirst');
      if (!p.connected) return note('connectFirst');
      if (!p.banded) return mistake('noBand');
      if (!p.block) return mistake('onMud');
      p.lowered = true;
      return ok;
    },
    // 運転（プラグを差す）
    run({ powered }) {
      if (p.running) return { ok: false };
      if (!p.lowered) return note('lowerFirst');
      if (!powered) return note('noPower');
      if (!p.endFixed) return mistake('endFree');
      if (p.kinks.some((k) => !k.fixed)) return mistake('kink');
      p.running = true;
      return ok;
    },
    stop() { p.running = false; },
    tick(dt) { if (p.running) p.water = Math.max(0, p.water - dt / DRAIN_SECONDS); if (p.water <= 0) p.water = 0; },
    // 仕上がりの残り（0＝水が引いた）
    leftover() { return p.water <= 0.02 ? 0 : p.water; },
  };
  return p;
}
