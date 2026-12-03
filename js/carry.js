// 切った矢板を運ぶときの持ち方。画面は持たない。
// 右肩に担ぎ、右手で押さえる。左手は空けておく（両手の上にのせて運ばない）。

export const CARRY = {
  up: 0.075,      // 肩の付け根から、板の真ん中までの高さ（m）
  ahead: 0.12,    // 板の真ん中を、肩より前へ出す長さ（m）
  tilt: 0.1,      // 前の端を上げる角度（ラジアン）
};

// 板を置く所と向き。shoulder：右肩の付け根（世界の位置）、facing：人の向き（0＝北、world.js と同じ）
// yaw：板の長手（模型の +x）を歩く向きにそろえる rotation.y。tilt：前の端を上げる rotation.z
export function shoulderCarry(shoulder, facing) {
  const fx = Math.sin(facing); const fz = -Math.cos(facing);
  return {
    x: shoulder.x + fx * CARRY.ahead,
    y: shoulder.y + CARRY.up,
    z: shoulder.z + fz * CARRY.ahead,
    yaw: Math.PI / 2 - facing,
    tilt: CARRY.tilt,
  };
}
