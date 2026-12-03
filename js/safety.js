// 安全スコア。安全な行いができたら、点が増える（不安全行動のライフとは別）。画面は持たない。
// ランクには入れない（結果の画面に、点だけ出す）。

import { classOf, judgeGear } from './tools.js';

// 点が付く行い。once：1回きり（何度しても、2回目からは付かない）
export const SAFE = {
  declare: { points: 10, once: true },     // 朝の円陣で、資格を申告した
  gear: { points: 10, once: true },        // 装備と腰道具を、正しく着けた
  tools: { points: 10 },                   // 要る道具だけを選んで、倉庫を出た
  cross: { points: 5 },                    // 一旦停止して、左右を確かめてから車両通路を渡った
  askPower: { points: 10, once: true },    // 分電盤への接続を、資格を持っている相番者に頼んだ
  sawCheck: { points: 10 },                // 保護メガネ・カバーの点検・材料の固定をして、切り始めた
  handsOff: { points: 5 },                 // 叩く前に、相番者に「手を離して」と声をかけた
  sigStop: { points: 5 },                  // 重機に「止まれ」の合図を出して、止めてから近づいた
  sigGo: { points: 5 },                    // 旋回範囲の外へ出てから、「掘ってよし」の合図を出した
  ropeLower: { points: 10, once: true },   // 水中ポンプを、ロープで吊って下ろした
};

export function createSafety() {
  const log = [];
  let score = 0;
  return {
    get score() { return score; },
    log,
    // 点を足す。戻り：足した点（1回きりの物の2回目は 0）
    add(id) {
      const s = SAFE[id];
      if (!s) throw new Error('安全な行いの一覧に無い: ' + id);
      if (s.once && log.includes(id)) return 0;
      log.push(id); score += s.points;
      return s.points;
    },
  };
}

// 倉庫を出るときの道具。要らない道具・使ってはいけない道具が無く、新しく持った「要る道具」があれば、その並びを返す。
// held：今持っている道具、awarded：これまでに点を付けた道具
export function toolsAward(job, held, awarded) {
  if (held.some((id) => ['extra', 'forbidden'].includes(classOf(job, id)))) return [];
  return held.filter((id) => classOf(job, id) === 'need' && !awarded.includes(id));
}

// 車を離れるときの装備。要る物を全部着けて、違う物が無いか
export function gearAward(worn, job) {
  const g = judgeGear(worn, job);
  return g.missing.length === 0 && g.wrong.length === 0;
}
