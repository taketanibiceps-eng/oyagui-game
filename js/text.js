// 画面の文はすべてここに置く。言い方はアニメ教材のナレーションに合わせる。

export const TITLE = '親杭横矢板　どべら落としと矢板はめ';

export const INTRO = [
  '手元作業員になって、矢板を3枚入れます。',
  '作業主任者から指示を受け、倉庫で道具を選び、掘削場所で作業します。',
  'かかった時間と仕上がりで、SからEのランクが出ます。',
];

export const CONTROLS = {
  touch: '画面の左側をなぞると歩きます。右側をなぞると向きが変わります。',
  mouse: 'W・A・S・D キーで歩きます。マウスを押したまま動かすと向きが変わります。',
};

export const ROTATE = 'スマホを横にしてください';

// 手順の帯
export const STEP_LABEL = {
  intro: '',
  s1_brief: '作業主任者から指示を受ける',
  s2_prep: '道具を選んで掘削場所へ',
  s4_pick: '合う長さの矢板を選ぶ',
  s5_carry: '矢板を2人で運ぶ',
  s6_insert: '差し込み、かかり代を合わせる',
  s7_hammer: '押し上げて、掛矢で叩く',
  s8_back: '裏に土を詰め、くさびを打つ',
  s9_check: '仕上がりを確かめる',
  s10_report: '作業主任者へ報告する',
  result: '',
};
// 作業の画面にいるときだけ、帯の文を変える場面
export const STEP_LABEL_WORK = {
  s2_prep: '掘る→どべら→ならす→測る',
  s4_pick: '矢板置き場で矢板を選ぶ',
  s5_carry: '矢板置き場から運んでくる',
};

export const boardCount = (done, total) => '矢板 ' + done + '／' + total + '枚';

export const BUTTON = {
  start: 'はじめる',
  retry: 'もう一度やる',
  ok: 'わかった',
  close: 'とじる',
  help: '説明',
  order: '指示',
  soundOn: '音 入',
  soundOff: '音 切',
  // 近づくと出るボタン
  office: '指示を聞く',
  report: '報告する',
  store: '道具を選ぶ',
  bay: '作業を始める',
  boards: '矢板を選ぶ',
  // 倉庫
  storeDone: '持って行く',
  // 作業の画面
  leave: '離れる',
  confirm: 'ここで決める',
  next: '次の矢板へ',
  lastNext: '3枚入れ終わり',
  check: '仕上がりを確かめる',
  call: '相方を呼ぶ',
  alone: '1人で運ぶ',
  stepBack: '「離れて」と声をかける',
  bringBoard: '矢板をはめる',
};

// 手に持つ道具の使い道（作業の画面で、道具の下に小さく出す）
export const HAND_NONE = '手ぶら';

// 手順の間違い（止めて理由を見せる。時間に10秒足す）
export const MISTAKE = {
  swing: '動いている重機の旋回範囲に入りました。旋回範囲とバケットの下には入りません。',
  carryAlone: '矢板は2人で運びます。相方に声をかけます。',
  gripEnd: 'フランジと矢板の間に手を入れると、指をはさまれます。手は端から離して持ちます。',
  hitPeople: '叩く前に、周りに人がいないかを確かめます。相方に離れてもらいます。',
  hitHand: '叩く所に手を置きません。手のない所を叩きます。',
  ironHammer: '矢板は掛矢（木づち）で叩きます。鉄のハンマーで叩くと、矢板が割れます。',
  noWedge: 'くさびがまだです。フランジと矢板の間に、左右ともくさびを打ち込みます。',
  noCheck: '報告の前に、隙間・かかり代・浮き・はらみがないかを確かめます。',
};

export const MISTAKE_TITLE = '作業を止めます';
export const penaltyLine = (seconds) => '時間に ' + seconds + ' 秒足します。';

// 間違いではない知らせ（時間は足さない）
export const NOTE = {
  needBrief: '先に、作業主任者から指示を受けます。',
  notYet: 'まだ作業が終わっていません。',
  grooveBlocked: '溝に土が残っていて、矢板が入りません。どべらで落とします。',
  boardShort: 'この矢板は短くて、かかり代（片側40mm以上）が足りません。',
  boardLong: 'この矢板は長くて、杭の間に入りません。',
  kakariRedo: 'かかり代が足りません。左右が均等になるように、ずらします。',
  measureFirst: '先に、杭の間をスケールで測ります。',
  noBoard: '矢板がありません。矢板置き場で選んで、2人で運びます。',
};
export const needTool = (name) => name + 'がありません。倉庫へ取りに行きます。';

// 指示のカード
export const ORDER = {
  title: '作業指示',
  from: '作業主任者',
  lines: [
    '3番と4番の杭の間、掘った分に矢板を3枚入れてください。',
    '杭ぎわは手で掘り、H鋼に付いた土はどべらで落としてから入れます。',
    '道具は倉庫にあります。終わったら、ここへ報告に来てください。',
  ],
};

// 吹き出し
export const SPEECH = {
  call: '矢板、運びます。せーの',
  callOk: 'はい、持ちます',
  stepBack: '叩きます。離れてください',
  stepBackOk: '離れました',
  report: '矢板3枚、入れ終わりました',
  reportOk: 'ご苦労さん。確認します',
  swing: '危ない！ 離れて！',
};

export const STORE = {
  title: '倉庫',
  hint: '持って行く道具を押して選びます。もう一度押すと棚へ戻します。',
  held: '持ち物',
  none: 'まだ何も持っていません',
};

export const BOARDS = {
  title: '矢板置き場',
  gap: (mm) => '測った杭の間：' + mm + ' mm',
  length: (mm) => '長さ ' + mm + ' mm',
};

export const MEASURE = { label: (mm) => '杭の間 ' + mm + ' mm' };
export const KAKARI = { left: (mm) => '左 ' + mm + ' mm', right: (mm) => '右 ' + mm + ' mm', title: 'かかり代' };

// 仕上がりの確認で見る4か所
export const CHECKS = [
  { id: 'gap', label: '隙間', ok: '隙間 なし', ng: '隙間 あり' },
  { id: 'kakari', label: 'かかり代', ok: 'かかり代 よし', ng: 'かかり代 不足' },
  { id: 'uki', label: '浮き', ok: '浮き なし', ng: '浮き あり' },
  { id: 'harami', label: 'はらみ', ok: 'はらみ なし', ng: '裏に空洞' },
];
export const CHECK_OK = '確認よし';

export const RESULT = {
  title: '結果',
  time: (text) => 'かかった時間　' + text,
  penalty: (mistakes, extra, seconds) => '手順の間違い ' + mistakes + ' 回、要らない道具 ' + extra + ' 個（＋' + seconds + ' 秒）',
  noPenalty: '手順の間違いなし、要らない道具なし',
  extra: (names) => '要らなかった道具：' + names.join('、'),
  steel: (percent) => 'H鋼と杭ぎわの土の残り　' + percent + ' %',
  face: (percent) => '掘削面の出っ張りの残り　' + percent + ' %',
  board: (n, lines) => n + '枚目：' + lines.join('、'),
  boardGood: 'よくはまっています',
  boardGap: (mm) => '上に隙間 ' + mm + ' mm',
  boardKakari: (mm) => 'かかり代が ' + mm + ' mm しかない',
  boardVoid: '裏に隙間が残っている',
  boardWedge: 'くさびが足りない',
  under: (text) => '素掘りの面の前にいた時間　' + text,
  rankWord: { S: '文句なし', A: 'よくできました', B: 'あと少し', C: 'もう一息', D: '手順を見直しましょう', E: 'もう一度やってみましょう' },
};

// 「説明」ボタンの中身。1行目が、今やること
export function helpFor(state, ctx = {}) {
  const lines = [];
  const title = STEP_LABEL[state] || '';
  if (state === 's1_brief') {
    lines.push('詰所の前にいる作業主任者の所へ行き、「指示を聞く」を押します。');
  } else if (state === 's2_prep') {
    lines.push('倉庫で道具を選び、スロープを下りて、3番と4番の杭の間へ行きます。');
    lines.push('杭のきわは、スコップで手掘りします。');
    lines.push('フランジに付いた土は、どべらで落とします。上から順に落とします。上の土を落とすと、下にかぶります。');
    lines.push('溝の土は、杭ぎわを掘ってから、どべらで落とします。ほかの道具では落ちません。');
    lines.push('矢板が地山に密着するように、スコップで掘削面の凹凸をならします（つるはしも使えます）。');
    lines.push('崩れやすい素掘りの面の真下には、長くとどまりません。');
    lines.push('終わったら、スケールで杭の間を測ります。');
    lines.push('道具は、画面の右の一覧で持ち替えます。');
  } else if (state === 's4_pick') {
    lines.push('矢板置き場で、両端がフランジに十分かかる長さの矢板を選びます。');
    lines.push('かかり代は、片側40mm以上が目安です。斜めにして差し込むので、長すぎると杭の間に入りません。');
  } else if (state === 's5_carry') {
    lines.push('矢板は2人で運びます。相方に声をかけ、足元を確かめながら運びます。');
  } else if (state === 's6_insert') {
    lines.push('片側の端を、親杭のフランジの内側に差し込みます。手は端から離して持ちます。');
    lines.push('もう片側を回し入れて水平にし、左右のかかり代が均等になるように位置を合わせます。');
  } else if (state === 's7_hammer') {
    lines.push('上の矢板との隙間がなくなるまで押し上げ、掛矢で叩いて密着させます。');
    lines.push('叩く前に、周りに人がいないかを確かめ、叩く所に手を置きません。');
  } else if (state === 's8_back') {
    lines.push('矢板の裏の隙間に、スコップで土を詰めて突き固めます。');
    lines.push('フランジと矢板の間に、左右ともくさびを置き、掛矢で打ち込みます。');
  } else if (state === 's9_check') {
    lines.push('隙間、かかり代、浮き、はらみがないかを、4か所とも確かめます。');
  } else if (state === 's10_report') {
    lines.push('詰所の前の作業主任者の所へ戻り、「報告する」を押します。');
  }
  if (lines.length && state !== 's1_brief') lines.push('動いている重機の旋回範囲には入りません。');
  if (ctx.missing && ctx.missing.length) lines.push('まだ持っていない道具があります：' + ctx.missing.join('、'));
  return { title, lines };
}

// 作業の画面で、手に持つ道具の並びに出す短い名前
export const HAND_LABEL = { kensaki: '剣先', kaku: '角スコ', tsuruhashi: 'つるはし', dobera: 'どべら', scale: 'スケール', kakeya: '掛矢', hammer: 'ハンマー', kusabi: 'くさび' };
export const LIFT = { label: (mm) => '上の隙間 ' + mm + ' mm' };
export const BACK = { label: (percent) => '裏込め ' + percent + ' %', done: '裏込め よし' };
export const LOADING = '読み込み中…';
export const NO_WEBGL = 'この端末では表示できません。別のブラウザか、別の端末で開いてください。';
