// 次に行く所のガイド。今の場面と持ち物から、「どこへ行くか」を1つ決める。画面は持たない。
// 道具は「何を持つか」までは教えない（選ぶのは自分）。足りない物があるときに、車か倉庫へ行くよう出すだけ。

import { NEEDS } from './flow.js';
import { GEAR } from './tools.js';

const GEAR_IDS = GEAR.map((g) => g.id);
const MUST_WEAR = ['nagagutsu', 'tebukuro'];       // これが無いと、作業を始められない
const FIT = { at: 'bay', actions: ['hit', 'wedge', 'fill', 'tamp'] };
// 作業①：場面ごとの、使う場所（at）と、そこでする操作（flow.js の NEEDS の名前）
const PHASE = {
  s2_prep: { at: 'bay', actions: ['measure', 'scrape', 'dig'] },
  s4_cut: { at: 'bench', actions: ['goggles', 'saw', 'clamp', 'drum', 'cord'] },
  s6_insert: FIT, s7_hammer: FIT, s8_back: FIT,
  s8_batten: { at: 'bay', actions: ['batten', 'nails', 'nail'] },
};
// 作業②・③：はじめにそろえる道具（据えた・使い切った物も、持って行った数に入れる）
const JOB_ACTIONS = {
  job2: ['laser', 'receiver', 'staff', 'shave'],
  job3: ['pumpSet', 'hoseSet', 'bandSet', 'ropeSet', 'drum'],
};
const OTHER = { bench: 'bay', bay: 'bench' };

// 足りない物を取りに行く所。足りていれば null
function lackGoal({ actions, at, worn, held, stash }) {
  if (MUST_WEAR.some((id) => !worn.includes(id))) return { place: 'car', key: 'car' };
  for (const action of actions) {
    const ids = NEEDS[action];
    if (ids.some((id) => worn.includes(id) || held.includes(id) || (at && stash[at].includes(id)))) continue;
    const other = at && OTHER[at];
    if (other && ids.some((id) => stash[other].includes(id))) return { place: other, key: 'fetch' };       // 別の作業場所に置いてきた
    return ids.every((id) => GEAR_IDS.includes(id)) ? { place: 'car', key: 'car' } : { place: 'store', key: 'store' };
  }
  return null;
}

// 今、行く所。戻り：{ place, key } か { point, key }。出さないときは null
// st：{ job, state, worn, held, stash:{bench, bay}, gearDone, powered, mateBusy, carrying, jplace }
//   gearDone：車で装備を着け終えた（装備の画面を一度閉じた）、mateBusy：相番者が分電盤へ行っている途中、
//   jplace：作業②・③の、今の手順の場所（{ place } か { point }。待つだけの手順は null）
export function goalFor(st) {
  const s = st.state;
  if (s === 'intro' || s === 's1_brief' || s === 'result') return null;
  if (s === 's10_report') return { place: 'office', key: 'report' };
  if (s === 's5_carry') return st.carrying ? { place: 'bay', key: 'carry' } : { place: 'bench', key: 'take' };
  if (!st.gearDone) return { place: 'car', key: 'car' };
  if (st.job !== 'job1') {
    const lack = lackGoal({ actions: JOB_ACTIONS[st.job], at: null, worn: st.worn, held: st.held, stash: st.stash });
    if (lack) return lack;
    return st.jplace ? { ...st.jplace, key: 'job' } : null;
  }
  const phase = PHASE[s];
  const lack = lackGoal({ actions: phase ? phase.actions : [], at: phase ? phase.at : null, worn: st.worn, held: st.held, stash: st.stash });
  if (lack) return lack;
  if (s === 's2_prep') return { place: 'bay', key: 'bay' };
  if (s === 's4_cut') return st.powered || st.mateBusy ? { place: 'bench', key: 'cut' } : { place: 'mate', key: 'power' };
  return { place: 'bay', key: 'work' };
}

// 作業③（水中ポンプ）：手順ごとの場所。'kink'＝折れている所、'mate'＝相番者。待つだけの手順は null
export function pumpPlace(step, { powered, mateBusy }) {
  if (step === 'drop') return 'edge';
  if (step === 'lay' || step === 'end') return 'notch';
  if (step === 'kinks') return 'kink';
  if (['connect', 'band', 'rope', 'block', 'lower'].includes(step)) return 'sump';
  if (step === 'run') return powered || mateBusy ? 'sump' : 'mate';
  return step === 'report' ? 'office' : null;
}

// 作業②（レベル確認）：手順ごとの場所。'laser'＝回転レーザーを据える所、'point'＝今測る区画。合図と待ちの間は null
export function levelPlace(step) {
  if (step === 'laser') return 'laser';
  if (step === 'calib') return 'bm';
  if (['measure', 'hand', 'over'].includes(step)) return 'point';
  return step === 'report' ? 'office' : null;
}
