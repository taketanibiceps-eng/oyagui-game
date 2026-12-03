// その場で1つ選ぶボタン（挙手・左右の確認）は、右上ではなく、画面の真ん中に出す。画面は持たない。

// 真ん中に出すボタンと、並びの位置（1＝左、2＝右）。位置を決めておくので、片方が消えても残りは動かない
const CENTER = { 'tbm:declare': 1, 'tbm:silent': 2, 'look:left': 1, 'look:right': 2 };

// ボタンの並びを、右上に出す物（bar）と、真ん中に出す物（center。左から順）に分ける
export function splitButtons(items) {
  const bar = []; const center = [];
  for (const it of items) {
    if (CENTER[it.event]) center.push({ ...it, slot: CENTER[it.event] });
    else bar.push(it);
  }
  center.sort((a, b) => a.slot - b.slot);
  return { bar, center };
}

// 手に持つ道具の並びを押したあとに、持っている道具。「手ぶら」のボタンは置かない。
// 別の道具を押せば持ち替え、持っている道具をもう一度押せば手を空ける（null）
export function nextHand(current, pressed) {
  return pressed === 'none' || pressed === current ? null : pressed;
}
