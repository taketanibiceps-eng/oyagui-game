// 画面の文はすべてここに置く。言い方はアニメ教材のナレーションに合わせる。

export const TITLE = '親杭横矢板　どべら落としと矢板はめ';

export const INTRO = [
  '手元作業員になって、矢板を3枚入れます。',
  '作業主任者から指示を受け、倉庫で道具を選び、掘削場所で作業します。',
  'かかった時間と仕上がりで、SからEのランクが出ます。',
];

export const CONTROLS = {
  touch: '左下の丸をなぞると歩きます。右下の丸をなぞると向きが変わります。',
  mouse: 'W・A・S・D キーで歩きます。マウスを押したまま動かすと向きが変わります。',
};

export const ROTATE = 'スマホを横にしてください';

// 手順の帯
export const STEP_LABEL = {
  intro: '',
  s1_brief: '作業主任者から指示を受ける',
  s2_prep: '道具を選んで掘削場所へ',
  s4_cut: '作業台で矢板を切る',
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
  s4_cut: '作業台で矢板を切ってくる',
  s5_carry: '作業台から運んでくる',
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
  bench: '矢板を切る',
  panel: '分電盤につなぐ',
  askPower: '電源の接続を頼む',
  cutStart: '切り始める',
  cutPut: '丸のこを置く',
  bag: '持ち物',
  // 倉庫
  storeDone: '持って行く',
  // 作業の画面
  leave: '離れる',
  confirm: 'ここで決める',
  next: '次の矢板へ',
  lastNext: '3枚入れ終わり',
  check: '仕上がりを確かめる',
  take: '矢板を運ぶ',
  handsOff: '「手を逃がして」',
  seat: 'これでよし',
  front: '正面を見る',
  stash: '道具を置く・持つ',
  bringBoard: '矢板をはめる',
};

// 手に持つ道具の使い道（作業の画面で、道具の下に小さく出す）
export const HAND_NONE = '手ぶら';

// 手順の間違い（止めて理由を見せる。時間に10秒足す）
export const MISTAKE = {
  swing: '動いている重機の旋回範囲に入りました。旋回範囲とバケットの下には入りません。',
  slope: 'のり面（重機のスロープ）を歩いて上り下りしません。掘削へは、昇降階段を使います。',
  noLicense: '分電盤への接続は、資格のある人がします。資格を持っている相番者に頼みます。',
  damagedCord: 'コードに傷のある電工ドラムです。傷のないものに取り替えます。',
  noClamp: '材は作業台にのせて、クランプで固定します。手や足で押さえて切ると、丸のこが跳ね返って（キックバック）大けがをします。',
  cutSupported: '切り落とす側は、作業台の外に出します。両側を支えたまま切ると、切り口が閉じて刃を挟み、キックバックします。',
  adjustPlugged: '刃の出る長さは、プラグを抜いてから合わせます。',
  bladeDeep: '刃の出る長さは、材の厚さより数ミリ出る程度に合わせます。',
  noCoverCheck: '使う前に、安全カバーがスムーズに閉じるかを確かめます。',
  noGoggles: '丸のこを使うときは、保護メガネを着けます。',
  inLine: '体は、刃の延長線上から外して立ちます。',
  pushHard: '無理に押さずに、まっすぐ送ります。無理に押すと、刃が挟まって丸のこが跳ね返ります。',
  putEarly: '刃が完全に止まり、安全カバーが閉じたのを確かめてから置きます。',
  gripEnd: 'フランジと矢板の間に手を入れると、指をはさまれます。手は端から離して持ちます。',
  hitHand: '叩く前に、矢板を持っている相番者に「手を逃がして」と声をかけます。叩く所に手を置きません。',
  notLevel: '上の矢板が水平でないため、最後の矢板が入りません。1枚目から入れ直します。叩き終わりは、水平器を当てて水平を確かめます。',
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
  boardShort: '短く切りすぎました。かかり代（片側40mm以上）が足りません。新しい板で切り直します。',
  boardLong: '長すぎて、杭の間に入りません。墨を付け直して、切り直します。',
  needMark: '先に、切る長さの所に墨を付けます（板の、切りたい所を押します）。',
  noPower: '電源がつながっていません。資格を持っている相番者に、分電盤への接続を頼みます。',
  plugOut: '丸のこのプラグが抜けています。',
  needStance: '立つ位置を決めます。',
  bladeShallow: '刃の出が浅くて、切り落とせません。',
  alreadyPowered: '電源は、もうつながっています。',
  cutFirst: '先に、作業台で矢板を切ります。',
  kakariRedo: 'かかり代が足りません。左右が均等になるように、ずらします。',
  measureFirst: '先に、杭の間をスケールで測ります。',
};
export const needTool = (name) => name + 'がありません。倉庫へ取りに行きます。';

// 指示のカード
export const ORDER = {
  title: '作業指示',
  from: '作業主任者',
  lines: [
    '3番と4番の杭の間、掘った分に矢板を3枚入れてください。',
    '杭ぎわは手で掘り、H鋼に付いた土はどべらで落としてから入れます。',
    '矢板は、測ってから作業台で切ります。掘削へは、昇降階段を使ってください。',
    '道具は倉庫にあります。終わったら、ここへ報告に来てください。',
  ],
};

// 吹き出し
export const SPEECH = {
  askPower: 'ドラムを分電盤につないでください',
  askPowerOk: 'つなぎました。漏電遮断器もよし',
  take: '矢板を運びます。来てください',
  takeOk: 'はい、付いて行きます',
  handsOff: '叩きます。手を逃がしてください',
  handsOffOk: '逃がしました',
  report: '矢板3枚、入れ終わりました',
  reportOk: 'ご苦労さん。確認します',
  swing: '危ない！ 離れて！',
};

export const STORE = {
  title: '倉庫',
  hint: '押して選びます。持って歩けるのは4つまで（5つ以上は遅くなり、階段で転びます）。',
  stashTitle: 'ここに置いてある道具',
  stashHint: '色の付いた道具を持っています。押すと、置く・持つが切り替わります。',
  stashDone: 'とじる',
  held: '持ち物',
  none: 'まだ何も持っていません',
};

// 矢板を切る場面：左に並べる点検の項目と、墨の表示
export const CUT = {
  gap: (mm) => '測った杭の間 ' + mm + ' mm',
  mark: (mm) => '墨 ' + mm + ' mm',
  noMark: '墨を付ける所を押す',
  goggles: (on) => '保護メガネ：' + (on ? '着けた' : 'なし'),
  plug: (on) => 'プラグ：' + (on ? '差してある' : '抜いてある'),
  depth: { shallow: '刃の出：浅い', ok: '刃の出：材＋数ミリ', deep: '刃の出：出しすぎ' },
  cover: (on) => 'カバー：' + (on ? '閉じるのを確認' : '未確認'),
  clamp: (on) => 'クランプ：' + (on ? '固定した' : 'なし'),
  stance: { none: '立つ位置：未定', side: '立つ位置：刃の横', behind: '立つ位置：刃の真後ろ' },
  spinning: '刃が回っている',
  stopped: '刃が止まった',
};
export const BAG = { title: '持ち物', count: (n) => '持ち物 ' + n + '点', heavy: '（多すぎて遅い）' };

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
    lines.push('倉庫で道具を選び、昇降階段を下りて、3番と4番の杭の間へ行きます。のり面は歩きません。');
    lines.push('スコップは、押した回数だけ掘れます。どべらは、当てたままなぞります。溝の土を落とすときは、杭のわきから溝をのぞく視点に変わります。');
    lines.push('道具を持って歩けるのは4つまでです。5つ以上持つと歩くのが遅くなり、階段では転びます。作業場所に置いて、取りに戻ります。');
    lines.push('杭のきわは、スコップで手掘りします。');
    lines.push('フランジに付いた土は、どべらで落とします。上から順に落とします。上の土を落とすと、下にかぶります。');
    lines.push('溝の土は、杭ぎわを掘ってから、どべらで落とします。ほかの道具では落ちません。');
    lines.push('矢板が地山に密着するように、スコップで掘削面の凹凸をならします（つるはしも使えます）。');
    lines.push('崩れやすい素掘りの面の真下には、長くとどまりません。');
    lines.push('終わったら、スケールで杭の間を測ります。');
    lines.push('道具は、画面の右の一覧で持ち替えます。');
  } else if (state === 's4_cut') {
    lines.push('作業台で、両端がフランジに十分かかる長さに矢板を切ります。');
    lines.push('かかり代は、片側40mm以上が目安です。斜めにして差し込むので、長すぎると杭の間に入りません。');
    lines.push('電源は、電工ドラムと延長コードを使います。分電盤への接続は、資格を持っている相番者に頼みます。');
    lines.push('矢板は作業台にのせてクランプで固定し、切る線に墨を付けます。切り落とす側は、作業台の外に出しておきます。');
    lines.push('使う前に点検します。プラグを抜いてから、刃の出る長さを材の厚さより数ミリ出る程度に合わせます。安全カバーがスムーズに閉じるかを確かめ、保護メガネを着けます。');
    lines.push('体は、刃の延長線上から外して立ちます。無理に押さずに、まっすぐ送ります。');
    lines.push('切り終わったら、刃が完全に止まり、安全カバーが閉じたのを確かめてから置きます。');
  } else if (state === 's5_carry') {
    lines.push('矢板は1人で運びます。足元を確かめながら、昇降階段で運びます。相番者も付いて来ます。');
  } else if (state === 's6_insert') {
    lines.push('片側の端を、親杭のフランジの内側に差し込みます。手は端から離して持ちます。');
    lines.push('もう片側は、斜めの状態から回し入れて水平にし、左右のかかり代が均等になるように位置を合わせます。');
  } else if (state === 's7_hammer') {
    lines.push('上の矢板との隙間がなくなるまで押し上げ、掛矢で叩いて密着させます。叩いた側がよく詰まります。');
    lines.push('矢板は相番者に持っていてもらいます。叩く前に「手を逃がして」と声をかけ、叩く所に手を置きません。');
    lines.push('水平器を当てて、水平を確かめます。水平でないまま進むと、最後の矢板が入らず、入れ直しになります。');
  } else if (state === 's8_back') {
    lines.push('矢板の裏の隙間に、スコップで土を詰めて突き固めます（押した回数だけ入ります）。');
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
export const HAND_LABEL = { kensaki: '剣先', kaku: '角スコ', tsuruhashi: 'つるはし', dobera: 'どべら', scale: 'スケール', suiheiki: '水平器', kakeya: '掛矢', hammer: 'ハンマー', kusabi: 'くさび' };
// 矢板をはめる途中の、今やる操作（手順の帯に出す）
export const PHASE_LABEL = {
  wait: '「矢板をはめる」を押す',
  grip: '矢板の持つ所を押す',
  tilt: '左へなぞって差し込む',
  swing: '右上へなぞって回し入れる',
  slide: '左右になぞって合わせる',
  lift: '矢板を押さえて押し上げる',
  strike: '水平器で見て、掛矢で叩く',
};
// 矢板のそばに出す矢印（なぞる向き）
export const ARROW = { grip: '● ここを押して持つ', tilt: '◀ 左へなぞる', swing: '右上へなぞる ↗', slide: '◀ ▶ 左右になぞる', lift: '▲ 押さえたままにする' };
// 水平器を当てたときの読み
export const LEVEL = { level: '水平器：水平', left: '水平器：左が下がっている', right: '水平器：右が下がっている' };
// 悪い結末
export const BAD = {
  fall: { title: '労災事故', lines: ['道具を5つ以上持ったまま昇降階段を使い、手すりを持てずに踏み外して転落しました。', '階段は、手すりを持てるように、荷物を4つまでにして上り下りします。'] },
  expelled: { title: '現場退場', lines: ['のり面（重機の通路）を2回歩いたため、元請からクレームが入り、現場から退場になりました。', '掘削へは、必ず昇降階段を使います。'] },
};
export const LIFT = { label: (mm) => '上の隙間 ' + mm + ' mm' };
export const BACK = { label: (percent) => '裏込め ' + percent + ' %', done: '裏込め よし' };
export const LOADING = '読み込み中…';
export const NO_WEBGL = 'この端末では表示できません。別のブラウザか、別の端末で開いてください。';
