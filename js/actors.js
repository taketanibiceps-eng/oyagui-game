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
      if (!person.pose) { armL.rotation.x = -s * 0.7; armR.rotation.x = s * 0.7; armL.rotation.z = 0; armR.rotation.z = 0; }
    },
    pose: null,
    // 腕の形：null＝歩きに合わせて振る／'carry'＝前で物を持つ／'raise'＝右手を上げる（合図・声かけ）／'work'＝前へ出す
    setPose(name) {
      person.pose = name;
      if (name === 'carry') { armL.rotation.set(-1.0, 0, 0.12); armR.rotation.set(-1.0, 0, -0.12); }
      else if (name === 'raise') { armL.rotation.set(0, 0, 0); armR.rotation.set(-2.7, 0, -0.15); }
      else if (name === 'work') { armL.rotation.set(-1.25, 0, 0.2); armR.rotation.set(-1.4, 0, -0.2); }
      else { armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0); }
    },
    place(x, y, z, facing) { root.position.set(x, y, z); if (facing !== undefined) root.rotation.y = Math.PI - facing; },
  };
  return person;
}

// バックホウ（小型）。原点は車体の中心の地面。+x が前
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

  let t = 0;
  return {
    root,
    // 掘る動きをくり返す（旋回 → 下ろす → すくう → 上げる）
    update(dt, working) {
      if (!working) return;
      t += dt;
      const c = (t % 9) / 9;                       // 9秒で1回り
      const swing = Math.sin(c * Math.PI * 2) * 0.9;
      const dig = Math.max(0, Math.sin(c * Math.PI * 4 - 0.6));
      upper.rotation.y = swing;
      boom.rotation.z = 0.75 - dig * 0.55;
      arm.rotation.z = -1.75 + dig * 0.7;
      bucket.rotation.z = -0.6 - dig * 0.9;
    },
  };
}
