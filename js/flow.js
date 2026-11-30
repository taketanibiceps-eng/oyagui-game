// 作業①（どべら落としと矢板はめ）の進行。画面は持たない。
// 手掘り・どべら・ならしは s2_prep の間に自分で進める（順番は強制しない）。

export const STATES = [
  'intro',
  's1_brief',     // 作業主任者から指示を受ける
  's2_prep',      // 道具を選ぶ、杭ぎわを掘る、どべらで落とす、ならす、測る
  's4_pick',      // 矢板置き場で矢板を選ぶ
  's5_carry',     // 2人で運ぶ
  's6_insert',    // 差し込む、かかり代を合わせる
  's7_hammer',    // 押し上げて、掛矢で叩く
  's8_back',      // 裏込めとくさび
  's9_check',     // 仕上がりを確かめる
  's10_report',   // 作業主任者へ報告
  'result',
];

export const BOARDS_TOTAL = 3;

export const MISTAKES = ['swing', 'carryAlone', 'gripEnd', 'hitPeople', 'hitHand', 'ironHammer', 'noWedge', 'noCheck'];

// その操作に要る道具（どれか1つあればよい）
const NEEDS = {
  measure: ['scale'],
  scrape: ['dobera'],
  dig: ['kensaki', 'kaku', 'tsuruhashi'],
  hit: ['kakeya'],
  wedge: ['kusabi'],
  fill: ['kensaki', 'kaku'],
};

// ctx：has(id)＝その道具を持っているか、grooveBlocked(row)＝その段の溝に土が残っているか、
//      fits(boardId)＝矢板の長さの合い（'ok'|'short'|'long'）、wedges()＝叩き込んだくさびの数、
//      checked()＝仕上がりを4か所とも見たか
export function createFlow(ctx) {
  const flow = {
    state: 'intro',
    boardsDone: 0,
    board: null,        // 選んだ矢板
    carrying: false,
    mistakes: 0,
    mistakeLog: [],
    get row() { return flow.boardsDone; },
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
      if (event === 'start') return s === 'intro' ? to('s1_brief') : no();
      if (event === 'brief') {
        if (!live) return no();
        return s === 's1_brief' ? to('s2_prep') : { ok: true };
      }
      if (event === 'store') return live && s !== 's1_brief' ? { ok: true } : { ok: false, note: 'needBrief' };
      if (event === 'report') {
        if (s === 's10_report') return to('result');
        if (s === 's9_check') return mistake('noCheck');
        return { ok: false, note: 'notYet' };
      }
      if (event === 'measure') {
        if (s !== 's2_prep') return no();
        const need = flow.lacks('measure');
        return need ? { ok: false, need } : to('s4_pick');
      }
      if (event.startsWith('pick:')) {
        if (s !== 's4_pick') return no();
        const id = event.slice(5);
        const fit = ctx.fits(id);
        if (fit !== 'ok') return { ok: false, note: fit === 'short' ? 'boardShort' : 'boardLong' };
        flow.board = id;
        return to('s5_carry');
      }
      if (event === 'carry:alone') return s === 's5_carry' && !flow.carrying ? mistake('carryAlone') : no();
      if (event === 'carry:call') { if (s !== 's5_carry') return no(); flow.carrying = true; return { ok: true }; }
      if (event === 'arrive') { if (s !== 's5_carry' || !flow.carrying) return no(); flow.carrying = false; return to('s6_insert'); }
      if (event === 'insert:start') {
        if (s !== 's6_insert') return no();
        return ctx.grooveBlocked(flow.row) ? { ok: false, note: 'grooveBlocked' } : { ok: true };
      }
      if (event === 'insert:done') return s === 's6_insert' ? to('s7_hammer') : no();
      if (event === 'hammer:done') return s === 's7_hammer' ? to('s8_back') : no();
      if (event === 'next') {
        if (s !== 's8_back') return no();
        if (ctx.wedges() < 2) return mistake('noWedge');
        flow.boardsDone += 1;
        return to(flow.boardsDone >= BOARDS_TOTAL ? 's9_check' : 's6_insert');
      }
      if (event === 'check:done') return s === 's9_check' && ctx.checked() ? to('s10_report') : no();
      return no();
    },
  };
  const no = () => ({ ok: false });
  const to = (state) => { flow.state = state; return { ok: true }; };
  const mistake = (name) => { flow.mistakes += 1; flow.mistakeLog.push(name); return { ok: false, mistake: name }; };
  return flow;
}
