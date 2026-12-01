// 倉庫の道具と、作業ごとの区分。画面は持たない。
// 区分：need＝要る／ok＝あってもよい／forbidden＝使ってはいけない／それ以外＝要らない（extra）

export const TOOLS = [
  // 掘る・削る
  { id: 'kensaki', name: '剣先スコップ' },
  { id: 'kaku', name: '角スコップ' },
  { id: 'joren', name: 'じょれん' },
  { id: 'tsuruhashi', name: 'つるはし' },
  { id: 'dobera', name: 'どべら' },
  { id: 'bar', name: 'バール' },
  { id: 'tsukibo', name: '突き棒' },
  // 叩く・留める
  { id: 'kakeya', name: '掛矢' },
  { id: 'hammer', name: '大ハンマー' },
  { id: 'kusabi', name: 'くさび' },
  { id: 'kugi', name: '釘' },
  { id: 'sangi', name: '桟木' },
  { id: 'harigane', name: '針金' },
  // 測る
  { id: 'level', name: 'レベル' },
  { id: 'laser', name: '回転レーザー' },
  { id: 'receiver', name: '受光器' },
  { id: 'staff', name: '標尺' },
  // 水・電気
  { id: 'pump', name: '水中ポンプ' },
  { id: 'hose', name: 'サニーホース' },
  { id: 'band', name: 'ホースバンド' },
  { id: 'rope', name: '吊りロープ' },
  { id: 'drum', name: '電工ドラム' },
  { id: 'drumBad', name: '電工ドラム（傷）' },
  { id: 'cord', name: '延長コード' },
  // 切る・その他
  { id: 'marunoko', name: '丸のこ' },
  { id: 'clamp', name: 'クランプ' },
  { id: 'kyatatsu', name: '脚立' },
];

export const JOB_TOOLS = {
  job1: {
    need: ['kensaki', 'dobera', 'kakeya', 'kusabi', 'tsukibo', 'sangi', 'kugi', 'marunoko', 'clamp', 'drum', 'cord'],
    ok: ['kaku', 'tsuruhashi'],
    forbidden: ['hammer', 'drumBad'],
  },
  // 作業②：掘削重機の手元（床付けのレベル確認）
  job2: { need: ['laser', 'receiver', 'staff', 'kaku'], ok: ['joren', 'kensaki'], forbidden: [] },
  // 作業③：雨の日の水中ポンプ
  job3: { need: ['pump', 'hose', 'band', 'rope', 'drum'], ok: ['cord', 'kensaki'], forbidden: ['drumBad'] },
};

export const EXTRA_SECONDS = 5;   // 要らない道具1つにつき足す時間
export const CARRY_MAX = 5;       // 一度に運べる道具の数。これより多いと歩くのが遅くなり、階段では転ぶ

export function classOf(job, id) {
  const j = JOB_TOOLS[job];
  if (j.need.includes(id)) return 'need';
  if (j.ok.includes(id)) return 'ok';
  if (j.forbidden.includes(id)) return 'forbidden';
  return 'extra';
}

// 持って行った道具の判定。使ってはいけない道具も、持って行けば余計な道具に数える
export function judge(job, ids) {
  const j = JOB_TOOLS[job];
  const missing = j.need.filter((id) => !ids.includes(id));
  const extra = ids.filter((id) => ['extra', 'forbidden'].includes(classOf(job, id)));
  return { missing, extra, penaltySeconds: extra.length * EXTRA_SECONDS };
}

export function createInventory() {
  const held = [];
  const check = (id) => { if (!TOOLS.some((t) => t.id === id)) throw new Error(`道具の一覧に無い: ${id}`); };
  return {
    add(id) { check(id); if (!held.includes(id)) held.push(id); },
    remove(id) { const i = held.indexOf(id); if (i >= 0) held.splice(i, 1); },
    toggle(id) { check(id); if (held.includes(id)) { held.splice(held.indexOf(id), 1); return false; } held.push(id); return true; },
    has: (id) => held.includes(id),
    list: () => [...held],
  };
}

// 車に積んである装備と腰道具（身に着ける物。持って歩ける数には入れない）
export const GEAR = [
  // 腰道具
  { id: 'kanazuchi', name: 'ハンマー' },
  { id: 'scale', name: 'スケール' },
  { id: 'suiheiki', name: '水平器' },
  { id: 'cutter', name: 'カッター' },
  { id: 'driver', name: 'ドライバー' },
  { id: 'pliers', name: 'ペンチ' },
  { id: 'ratchet', name: 'ラチェット' },
  // 足・目・手
  { id: 'nagagutsu', name: '安全長靴' },
  { id: 'nagagutsu2', name: '長靴（先芯なし）' },
  { id: 'sneaker', name: 'スニーカー' },
  { id: 'megane', name: '保護メガネ' },
  { id: 'sunglass', name: 'サングラス' },
  { id: 'tebukuro', name: '切創手袋' },
  { id: 'gunte', name: '軍手' },
  { id: 'gomute', name: 'ゴム手袋' },
];
export const GEAR_NEED = ['kanazuchi', 'scale', 'suiheiki', 'nagagutsu', 'megane', 'tebukuro'];
// 作業ごとの装備。need＝要る、ok＝着けていてもよい（腰道具はいつも着けている物なので、使わない作業でも減点しない）
const BELT = ['kanazuchi', 'scale', 'suiheiki', 'megane'];
export const GEAR_BY_JOB = {
  job1: { need: GEAR_NEED, ok: [] },
  job2: { need: ['nagagutsu', 'tebukuro'], ok: BELT },
  job3: { need: ['nagagutsu', 'tebukuro'], ok: BELT },
};

// 身に着けた物の判定。違う物は1つにつき5秒足す（減点）
export function judgeGear(ids, job = 'job1') {
  const g = GEAR_BY_JOB[job];
  const missing = g.need.filter((id) => !ids.includes(id));
  const wrong = ids.filter((id) => !g.need.includes(id) && !g.ok.includes(id));
  return { missing, wrong, penaltySeconds: wrong.length * EXTRA_SECONDS };
}

export const toolName = (id) => (TOOLS.find((t) => t.id === id) || GEAR.find((t) => t.id === id) || { name: id }).name;
