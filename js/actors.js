// 動く物：人（歩く・腕を上げる）とバックホウ。形は箱と円柱で組む（模型ができたら差し替える）。

import * as THREE from '../vendor/three.module.min.js';

const lambert = (color) => new THREE.MeshLambertMaterial({ color });

// 人。足元が原点、+z が前（rotation.y で向きを変える）。背は1.7m
// colors：{ wear, vest, helmet }
export function makePerson({ wear = 0x3d4a5c, vest = 0xf2c21a, helmet = 0xffffff, armband = null } = {}) {
  const root = new THREE.Group();
  const mWear = lambert(wear); const mVest = lambert(vest); const mSkin = lambert(0xe2b48c);
  const mHelmet = lambert(helmet); const mBoot = lambert(0x24262b); const mGlove = lambert(0xf0efe8);
  const part = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const limb = (x, y, len, radius, mat, endMat, endLen) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0); root.add(pivot);
    part(pivot, new THREE.CylinderGeometry(radius, radius * 0.86, len - endLen, 8), mat, 0, -(len - endLen) / 2, 0);
    part(pivot, new THREE.CylinderGeometry(radius * 0.95, radius * 1.05, endLen, 8), endMat, 0, -(len - endLen / 2), 0);
    return pivot;
  };
  const legL = limb(-0.1, 0.9, 0.9, 0.085, mWear, mBoot, 0.2);
  const legR = limb(0.1, 0.9, 0.9, 0.085, mWear, mBoot, 0.2);
  part(root, new THREE.BoxGeometry(0.4, 0.22, 0.24), mWear, 0, 0.98, 0);          // 腰
  part(root, new THREE.BoxGeometry(0.44, 0.48, 0.26), mVest, 0, 1.31, 0);         // 胴（ベスト）
  part(root, new THREE.BoxGeometry(0.45, 0.05, 0.27), lambert(0xe9e9e4), 0, 1.24, 0); // 反射帯
  const armL = limb(-0.275, 1.5, 0.68, 0.06, mWear, mGlove, 0.14);
  const armR = limb(0.275, 1.5, 0.68, 0.06, mWear, mGlove, 0.14);
  if (armband !== null) part(armL, new THREE.CylinderGeometry(0.068, 0.068, 0.1, 8), lambert(armband), 0, -0.16, 0);
  part(root, new THREE.CylinderGeometry(0.055, 0.06, 0.08, 8), mSkin, 0, 1.585, 0);   // 首
  part(root, new THREE.SphereGeometry(0.115, 14, 10), mSkin, 0, 1.69, 0);            // 頭
  const dome = part(root, new THREE.SphereGeometry(0.135, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mHelmet, 0, 1.71, 0);
  dome.scale.set(1, 0.95, 1.08);
  part(root, new THREE.CylinderGeometry(0.15, 0.15, 0.018, 14), mHelmet, 0, 1.712, 0.03);   // つば

  const person = {
    root,
    arms: { left: armL, right: armR },
    // phase：歩いた距離から出す足の振り。amount：0＝立ち止まり、1＝歩いている
    walk(phase, amount) {
      const s = Math.sin(phase) * 0.6 * amount;
      legL.rotation.x = s; legR.rotation.x = -s;
      if (!person.pose || person.pose === 'shoulder') { armL.rotation.x = -s * 0.7; armL.rotation.z = 0; }      // 肩に担いでいる間は、空いている左手だけ振る
      if (!person.pose) { armR.rotation.x = s * 0.7; armR.rotation.z = 0; }
    },
    pose: null,
    // 腕の形：null＝歩きに合わせて振る／'carry'＝前で物を持つ／'raise'＝右手を上げる（合図・声かけ）／'work'＝前へ出す
    setPose(name) {
      person.pose = name;
      if (name === 'carry') { armL.rotation.set(-1.0, 0, 0.12); armR.rotation.set(-1.0, 0, -0.12); }
      else if (name === 'raise') { armL.rotation.set(0, 0, 0); armR.rotation.set(-2.7, 0, -0.15); }
      else if (name === 'shoulder') { armL.rotation.set(0, 0, 0); armR.rotation.set(-2.6, 0, 0.35); }      // 右肩に担いだ物を、右手で押さえる（ひじの無い仮の形なので、板のわきへ腕を上げるだけ）
      else if (name === 'work') { armL.rotation.set(-1.25, 0, 0.2); armR.rotation.set(-1.4, 0, -0.2); }
      else { armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0); }
    },
    place(x, y, z, facing) { root.position.set(x, y, z); if (facing !== undefined) root.rotation.y = Math.PI - facing; },
    // 右肩の付け根（世界の位置）
    shoulder() { root.updateMatrixWorld(true); return armR.getWorldPosition(new THREE.Vector3()); },
  };
  return person;
}

// バックホウ（小型）。原点は車体の中心の地面。+x が前
// バックホウの動き。parts：{ upper, boom, arm, bucket }、k：角度の数字
//   k.boom・k.arm・k.bucket：[上げたとき, 掘るときに動かす量]（旋回しながら掘る、ふだんの動き）
//   k.up：[ブーム, アーム, バケット]（上げて、土を空けた形）
//   k.down：[ブーム, アーム（伸ばした）, アーム（引き寄せた）, バケット（刃を寝かせた）, バケット（抱えた）]（足もとより下を、手前へすき取る）
//   k.park：[ブーム, アーム, バケット]（アームをたたんで、バケットを地面に下ろした形）
//   k.fold：ブーム（アームをたたむ間の高さ）
// update(dt, working, mode)
//   mode なし   … 旋回しながら掘る動きをくり返す（9秒で1回り）
//   'front'     … 正面を手前へすき取り、横（北）へ旋回して土を置く（床付けの掘削）
//   'travel'    … バケットを抱えて、走る形
//   'park'      … 止まる。アームをたたんでから、バケットを地面に下ろす
export function hoeDriver({ upper, boom, arm, bucket }, k) {
  let t = 0; let parkT = 0;
  const ease = (dt, swing, bo, ar, bu) => {
    const f = Math.min(1, dt * 3.5);
    upper.rotation.y += (swing - upper.rotation.y) * f;
    boom.rotation.z += (bo - boom.rotation.z) * f;
    arm.rotation.z += (ar - arm.rotation.z) * f;
    bucket.rotation.z += (bu - bucket.rotation.z) * f;
  };
  const mix = (a, b, u) => { const s = Math.max(0, Math.min(1, u)); return a + (b - a) * s * s * (3 - 2 * s); };
  // 正面をすき取る1回り。c：0〜1
  const front = (c) => {
    const [ub, ua, uo] = k.up; const [db, far, near, flat, curl] = k.down;
    if (c < 0.12) { const u = c / 0.12; return [0, mix(ub, db, u), mix(ua, far, u), mix(uo, flat, u)]; }                 // 伸ばして下ろす
    if (c < 0.46) { const u = (c - 0.12) / 0.34; return [0, db, mix(far, near, u), mix(flat, curl, u * u)]; }             // 手前へすき取る
    if (c < 0.56) { const u = (c - 0.46) / 0.1; return [0, mix(db, ub, u), near, curl]; }                                 // 抱えて上げる
    if (c < 0.72) { const u = (c - 0.56) / 0.16; return [mix(0, 1.25, u), ub, mix(near, ua, u), curl]; }                  // 北へ旋回
    if (c < 0.82) { const u = (c - 0.72) / 0.1; return [1.25, ub, ua, mix(curl, uo, u)]; }                                // 土を空ける
    return [mix(1.25, 0, (c - 0.82) / 0.18), ub, ua, uo];                                                                // 戻る
  };
  upper.rotation.y = 0; boom.rotation.z = k.boom[0]; arm.rotation.z = k.arm[0]; bucket.rotation.z = k.bucket[0];
  return (dt, working, mode) => {
    if (mode === 'park') {
      // 先にアームをたたみ（バケットを抱える）、そのあとブームを下げて地面に付ける
      parkT += dt;
      if (parkT < 0.9) ease(dt * 1.4, 0, k.fold, k.park[1], k.park[2]); else ease(dt * 0.9, 0, ...k.park);
      return;
    }
    parkT = 0;
    if (mode === 'travel') { ease(dt, 0, k.up[0], k.up[1], k.down[4]); t = 0; return; }
    if (!working) return;
    t += dt;
    const c = (t % 9) / 9;
    if (mode === 'front') { ease(dt * 3, ...front(c)); return; }
    const dig = Math.max(0, Math.sin(c * Math.PI * 4 - 0.6));
    upper.rotation.y = Math.sin(c * Math.PI * 2) * 0.9;
    boom.rotation.z = k.boom[0] - dig * k.boom[1];
    arm.rotation.z = k.arm[0] + dig * k.arm[1];
    bucket.rotation.z = k.bucket[0] - dig * k.bucket[1];
  };
}

export function makeHoe() {
  const root = new THREE.Group();
  const yellow = lambert(0xe8b10c); const dark = lambert(0x2a2c30); const glass = lambert(0x9fc0d6); const steel = lambert(0x55595f);
  const part = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  for (const z of [-0.75, 0.75]) part(root, new THREE.BoxGeometry(2.3, 0.5, 0.42), dark, 0, 0.25, z);     // 履帯
  part(root, new THREE.BoxGeometry(1.3, 0.2, 1.3), steel, 0, 0.55, 0);
  const upper = new THREE.Group(); upper.position.y = 0.66; root.add(upper);                               // 旋回する上の部分
  part(upper, new THREE.BoxGeometry(2.0, 0.55, 1.5), yellow, -0.15, 0.3, 0);
  part(upper, new THREE.BoxGeometry(0.95, 1.0, 0.8), yellow, 0.05, 1.05, -0.33);                           // 運転席
  part(upper, new THREE.BoxGeometry(0.97, 0.55, 0.72), glass, 0.06, 1.18, -0.33);
  part(upper, new THREE.BoxGeometry(0.75, 0.6, 1.4), dark, -0.85, 0.75, 0);                                // おもり
  const boom = new THREE.Group(); boom.position.set(0.75, 0.5, 0.3); upper.add(boom);
  part(boom, new THREE.BoxGeometry(2.5, 0.26, 0.24), yellow, 1.25, 0, 0);
  const arm = new THREE.Group(); arm.position.set(2.5, 0, 0); boom.add(arm);
  part(arm, new THREE.BoxGeometry(1.6, 0.2, 0.2), yellow, 0.8, 0, 0);
  const bucket = new THREE.Group(); bucket.position.set(1.6, 0, 0); arm.add(bucket);
  part(bucket, new THREE.BoxGeometry(0.55, 0.5, 0.6), steel, 0.2, -0.2, 0);
  // 運転手（頭とヘルメットだけ見える）
  part(upper, new THREE.SphereGeometry(0.11, 10, 8), lambert(0xe2b48c), 0.05, 1.2, -0.33);
  part(upper, new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), lambert(0xf2f2f2), 0.05, 1.23, -0.33);

  // 掘る動きをくり返す（旋回 → 下ろす → すくう → 上げる）
  const update = hoeDriver({ upper, boom, arm, bucket }, { boom: [0.75, 0.55], arm: [-1.75, 0.7], bucket: [-0.6, 0.9], up: [0.75, -1.75, -0.6], down: [0.1, -0.9, -1.7, -1.1, -1.5], park: [0.0, -1.9, -1.4], fold: 0.45 });
  return { root, update };
}
