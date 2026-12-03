// 作業①（どべら落としと矢板はめ）の進行。画面は持たない。
import { CUT_MISTAKES } from './cut.js';
import { PUMP_MISTAKES } from './pump.js';
import { LEVEL_MISTAKES } from './level.js';

// 手掘り・どべら・ならしは s2_prep の間に自分で進める（順番は強制しない）。

export const STATES = [
  'intro',
  's1_brief',     // 作業主任者から指示を受ける
  's2_prep',      // 道具を選ぶ、杭ぎわを掘る、どべらで落とす、ならす、測る
  's4_cut',       // 作業台で、矢板を丸のこで切る
  's5_carry',     // 2人で運ぶ
  's6_insert',    // 差し込む、かかり代を合わせる
  's7_hammer',    // 押し上げて、掛矢で叩く
  's8_back',      // 裏込めとくさび（1枚ごと）
  's8_batten',    // 3枚とも入れ終わってから、縦桟木を当てて釘で止める
  's9_check',     // 仕上がりを確かめる
  's10_report',   // 作業主任者へ報告
  'j_work',       // 作業②（レベル確認）・作業③（水中ポンプ）の作業中。細かい手順は level.js / pump.js が持つ
  'result',
];

export const BOARDS_TOTAL = 3;

export const MISTAKES = ['noDeclare', 'noGear', 'swing', 'slope', 'overBar', 'noLicense', 'damagedCord', ...CUT_MISTAKES, 'overDig', 'gripEnd', 'hitHand', 'ironHammer', 'orderFill', 'earlyBatten', 'noWedge', 'looseOld', 'noBatten', 'noCheck', ...PUMP_MISTAKES, ...LEVEL_MISTAKES];
export const JOBS = ['job1', 'job2', 'job3'];
// 不安全行動（けがにつながる行い）。3回目で、元請けが飛んできて退場になる。手順や出来の間違いは数えない
export const UNSAFE = ['noGear', 'swing', 'slope', 'overBar', 'noLicense', 'damagedCord', ...CUT_MISTAKES, 'gripEnd', 'hitHand', 'cableHang', 'pumpLive', 'goInside'];
export const UNSAFE_LIMIT = 3;
// 結末（ここで終わり）：fall＝階段で転落して労災事故／expelled＝のり面を2回歩いて現場退場／ejected＝不安全行動3回で退場／kickback＝立ち位置が悪く、丸のこのキックバックで労災事故
export const BAD_ENDS = ['fall', 'expelled', 'ejected', 'kickback', 'hit'];      // hit：車両通路でダンプと接触

// その操作に要る道具（どれか1つあればよい）
export const NEEDS = {
  measure: ['scale'],
  scrape: ['dobera'],
  dig: ['kensaki', 'kaku', 'tsuruhashi'],
  hit: ['kakeya'],
  wedge: ['kusabi'],
  fill: ['kensaki', 'kaku'],
  tamp: ['tsukibo'],
  batten: ['sangi'],
  nail: ['kanazuchi'],
  nails: ['kugi'],
  saw: ['marunoko'],
  clamp: ['clamp'],
  goggles: ['megane'],
  drum: ['drum'],
  cord: ['cord'],
  // 作業③（水中ポンプ）
  pumpSet: ['pump'],
  hoseSet: ['hose'],
  bandSet: ['band'],
  ropeSet: ['rope'],
  // 作業②（レベル確認）
  laser: ['laser'],
  staff: ['staff'],
  receiver: ['receiver'],
  shave: ['kaku', 'joren', 'kensaki'],
};

// ctx：has(id)＝その道具を持っているか、grooveBlocked(row)＝その段の溝に土が残っているか、
//      fits()＝切った矢板の長さの合い（'ok'|'short'|'long'）、wedges()＝叩き込んだくさびの数、
//      checked()＝仕上がりを4か所とも見たか、nailed()＝縦桟木を、矢板3枚と1次分の最下段に釘止めし終えたか、
//      faceBlocked(row)＝その段をまだ掘っていないか
export function createFlow(ctx) {
  const flow = {
    state: 'intro',
    job: 'job1',        // 'job1'（矢板入れ）｜'job2'（レベル確認）｜'job3'（雨の日の水中ポンプ）
    boardsDone: 0,
    board: null,        // 選んだ矢板
    carrying: false,
    bad: null,          // 悪い結末で終わったとき、その種類
    declared: false,    // 朝の円陣で、丸のこの特別教育を持っていると申告したか
    mistakes: 0,
    mistakeLog: [],
    get row() { return flow.boardsDone; },
    get unsafe() { return flow.mistakeLog.filter((m) => UNSAFE.includes(m)).length; },   // 不安全行動の回数
    // ライフ（はじめは3）。不安全行動のたびに1つ減り、0で退場。労災事故・現場退場で終わったときも0
    get lives() { return flow.bad ? 0 : Math.max(0, UNSAFE_LIMIT - flow.unsafe); },
    lacks(action) {
      const list = NEEDS[action];
      return list.some((id) => ctx.has(id)) ? null : list[0];
    },
    send(event) {
      const s = flow.state;
      const live = s !== 'intro' && s !== 'result';
      if (event.startsWith('mistake:')) {
        const name = event.slice(8);
        if (!MISTAKES.includes(name)) throw new Error('間違いの一覧に無い: ' + name);
        return live ? mistake(name) : no();
      }
      if (event === 'swing') return live ? mistake('swing') : no();
      if (event.startsWith('bad:')) {          // 悪い結末：そこで終わり
        const kind = event.slice(4);
        if (!BAD_ENDS.includes(kind)) throw new Error('結末の一覧に無い: ' + kind);
        if (!live) return no();
        flow.bad = kind; flow.carrying = false;
        return to('result');
      }
      if (event === 'start' || event.startsWith('start:')) {      // はじめる（作業を選ぶ）
        const job = event === 'start' ? 'job1' : event.slice(6);
        if (!JOBS.includes(job)) throw new Error('作業の一覧に無い: ' + job);
        if (s !== 'intro') return no();
        flow.job = job;
        return to('s1_brief');
      }
      if (event === 'declare') { if (s !== 's1_brief') return no(); flow.declared = true; return { ok: true }; }
      if (event === 'brief') {
        if (!live) return no();
        return s === 's1_brief' ? to(flow.job === 'job1' ? 's2_prep' : 'j_work') : { ok: true };
      }
      if (event === 'store') return live && s !== 's1_brief' ? { ok: true } : { ok: false, note: 'needBrief' };
      if (event === 'report') {
        if (s === 's10_report') return to('result');
        if (s === 'j_work' && ctx.jobDone()) return to('result');
        if (s === 's9_check') return mistake('noCheck');
        return { ok: false, note: 'notYet' };
      }
      if (event === 'measure') {
        if (s !== 's2_prep') return no();
        const need = flow.lacks('measure');
        return need ? { ok: false, need } : to('s4_cut');
      }
      if (event === 'cut:done') {            // 切り終わった矢板の長さを確かめる
        if (s !== 's4_cut') return no();
        const fit = ctx.fits();
        if (fit !== 'ok') return { ok: false, note: fit === 'short' ? 'boardShort' : 'boardLong' };
        flow.board = 'cut';
        return to('s5_carry');
      }
      if (event === 'carry:take') { if (s !== 's5_carry') return no(); flow.carrying = true; return { ok: true }; }   // 矢板は1人で運ぶ
      if (event === 'arrive') { if (s !== 's5_carry' || !flow.carrying) return no(); flow.carrying = false; return to('s6_insert'); }
      if (event === 'insert:start') {
        if (s !== 's6_insert') return no();
        if (ctx.faceBlocked(flow.row)) return { ok: false, note: 'faceBlocked' };      // その段をまだ掘っていない
        return ctx.grooveBlocked(flow.row) ? { ok: false, note: 'grooveBlocked' } : { ok: true };
      }
      if (event === 'insert:done') return s === 's6_insert' ? to('s7_hammer') : no();
      if (event === 'hammer:done') return s === 's7_hammer' ? to('s8_back') : no();
      if (event === 'next') {
        if (s !== 's8_back') return no();
        if (ctx.wedges() < 2) return mistake('noWedge');
        flow.boardsDone += 1;
        return to(flow.boardsDone >= BOARDS_TOTAL ? 's8_batten' : 's6_insert');
      }
      if (event === 'batten:done') {         // 縦桟木を止め終わった
        if (s !== 's8_batten') return no();
        return ctx.nailed() ? to('s9_check') : mistake('noBatten');
      }
      if (event === 'check:done') return s === 's9_check' && ctx.checked() ? to('s10_report') : no();
      return no();
    },
  };
  const no = () => ({ ok: false });
  const to = (state) => { flow.state = state; return { ok: true }; };
  // eject：これが3回目の不安全行動（退場）
  const mistake = (name) => { flow.mistakes += 1; flow.mistakeLog.push(name); return { ok: false, mistake: name, eject: UNSAFE.includes(name) && flow.unsafe >= UNSAFE_LIMIT }; };
  return flow;
}
