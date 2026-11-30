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
  // 叩く・留める
  { id: 'kakeya', name: '掛矢' },
  { id: 'hammer', name: '大ハンマー' },
  { id: 'kusabi', name: 'くさび' },
  { id: 'harigane', name: '針金' },
  // 測る
  { id: 'scale', name: 'スケール' },
  { id: 'suiheiki', name: '水平器' },
  { id: 'level', name: 'レベル' },
  { id: 'laser', name: '回転レーザー' },
  { id: 'receiver', name: '受光器' },
  { id: 'staff', name: '標尺' },
  // 水・電気
  { id: 'pump', name: '水中ポンプ' },
  { id: 'hose', name: '排水ホース' },
  { id: 'rope', name: '吊りロープ' },
  { id: 'drum', name: '電工ドラム' },
  { id: 'drumBad', name: '電工ドラム（傷）' },
  { id: 'cord', name: '延長コード' },
  // 切る・その他
  { id: 'marunoko', name: '丸のこ' },
  { id: 'clamp', name: 'クランプ' },
  { id: 'megane', name: '保護メガネ' },
  { id: 'kyatatsu', name: '脚立' },
];

export const JOB_TOOLS = {
  job1: {
    need: ['kensaki', 'dobera', 'kakeya', 'kusabi', 'scale', 'suiheiki', 'marunoko', 'clamp', 'megane', 'drum', 'cord'],
    ok: ['kaku', 'tsuruhashi'],
    forbidden: ['hammer', 'drumBad'],
  },
};

export const EXTRA_SECONDS = 5;   // 要らない道具1つにつき足す時間
export const CARRY_MAX = 4;       // 一度に持って歩ける道具の数。これより多いと歩くのが遅くなり、階段では転ぶ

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

export const toolName = (id) => (TOOLS.find((t) => t.id === id) || { name: id }).name;
