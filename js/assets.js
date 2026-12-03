// Blender で作った模型（models/*.glb）を読み込む。読めなかった物は null（仮の形で続ける）。

import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { hoeDriver } from './actors.js';

async function tryLoad(name) {
  try {
    const res = await fetch('./models/' + name + '.glb');
    if (!res.ok) throw new Error(name + '.glb が無い（' + res.status + '）');
    const gltf = await new GLTFLoader().parseAsync(await res.arrayBuffer(), '');
    gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return gltf.scene;
  } catch (e) {
    console.warn(name + ' の模型を読めなかったので、仮の形で表示します:', e.message || e);
    return null;
  }
}

export async function loadModels() {
  const [people, hoe, tools, props, props2] = await Promise.all([tryLoad('people'), tryLoad('hoe'), tryLoad('tools'), tryLoad('props'), tryLoad('props2')]);
  // 場内の物（バン・詰所・トイレ・ゲート・掲示板・ダンプ・H形鋼）。名前 → 模型
  const propMap = new Map();
  for (const file of [props, props2]) if (file) for (const child of [...file.children]) propMap.set(child.name, child);
  const toolMap = new Map();
  if (tools) for (const child of [...tools.children]) if (child.name.startsWith('Tool_')) toolMap.set(child.name.slice(5), child);
  const iconMap = new Map([...toolMap].filter(([id]) => id !== 'bench'));   // 作業台は道具ではないので、絵は作らない
  return { worker: people ? people.getObjectByName('Worker') : null, hoe, tools: toolMap, iconTools: iconMap, props: propMap };
}

// 肩に担ぐとき：右のひじを横へ張り、ひじから先を前・内へ回して、手を板の上（肩の少し前）にのせる。
// [上腕の rotation.x, 上腕の rotation.z（－が外）, ひじの曲げ]。腕の長さ（上腕0.285m・ひじから先0.44m）から計算で出し、画面で確かめた
const SHOULDER_ARM = [-0.45, -1.4, -2.0];

// 作業員。向きの決まり：+z が前。脚と腕は、付け根で前後に振れる
// colors：{ vest, wear, helmet, skin }（指定した物だけ色を変える）
export function personFromModel(template, colors = {}) {
  const root = template.clone(true);
  const want = { Vest: colors.vest, Wear: colors.wear, Helmet: colors.helmet, Skin: colors.skin };
  const made = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const swap = (m) => {
      if (want[m.name] === undefined) return m;
      if (!made.has(m.name)) { const c = m.clone(); c.color = new THREE.Color(want[m.name]); made.set(m.name, c); }
      return made.get(m.name);
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  const legL = root.getObjectByName('Worker_LegL'); const legR = root.getObjectByName('Worker_LegR');
  const armL = root.getObjectByName('Worker_ArmL'); const armR = root.getObjectByName('Worker_ArmR');
  // ひざから下・ひじから先（古い模型には無い。無ければ、まっすぐのまま動かす）
  const shinL = root.getObjectByName('Worker_ShinL'); const shinR = root.getObjectByName('Worker_ShinR');
  const foreL = root.getObjectByName('Worker_ForearmL'); const foreR = root.getObjectByName('Worker_ForearmR');
  const bend = (node, x) => { if (node) node.rotation.x = x; };
  const box = new THREE.Box3();
  const person = {
    root,
    pose: null,
    // 模型の決まり：もも・上腕は rotation.x の＋が後ろ、－が前。ひざは＋で曲がり、ひじは－で曲がる
    // phase：歩いた距離から出す足の振り。amount：0＝立ち止まり、1＝歩いている
    walk(phase, amount) {
      const s = Math.sin(phase); const c = Math.cos(phase);
      legL.rotation.x = 0.5 * s * amount; legR.rotation.x = -0.5 * s * amount;
      // 足を前へ運ぶ間（ももが後ろから前へ動く間）は、ひざを曲げて足を上げる
      bend(shinL, (0.06 + 0.95 * Math.max(0, -c)) * amount);
      bend(shinR, (0.06 + 0.95 * Math.max(0, c)) * amount);
      // 腕は、同じ側の足と逆に振る。前へ出るときに、ひじが深く曲がる。肩に担いでいる間（'shoulder'）は、空いている左手だけ振る
      if (!person.pose || person.pose === 'shoulder') {
        armL.rotation.set(-0.42 * s * amount, 0, 0);
        bend(foreL, -(0.12 + (0.3 + 0.3 * Math.max(0, s)) * amount));
      }
      if (!person.pose) {
        armR.rotation.set(0.42 * s * amount, 0, 0);
        bend(foreR, -(0.12 + (0.3 + 0.3 * Math.max(0, -s)) * amount));
      }
    },
    // null＝歩きに合わせて振る／'carry'＝体の前で物を持つ／'raise'＝右手を上げる／'work'＝両手を前へ出す
    // 'shoulder'＝右肩に担いだ物を、右手で上から押さえる（左手は空けて、歩きに合わせて振る）
    setPose(name) {
      person.pose = name;
      if (name === 'carry') { armL.rotation.set(-0.5, 0, 0); armR.rotation.set(-0.5, 0, 0); bend(foreL, -1.15); bend(foreR, -1.15); }
      else if (name === 'raise') { armL.rotation.set(0, 0, 0); armR.rotation.set(-2.6, 0, 0); bend(foreL, -0.12); bend(foreR, -0.3); }
      else if (name === 'shoulder') { armL.rotation.set(0, 0, 0); armR.rotation.set(SHOULDER_ARM[0], 0, SHOULDER_ARM[1]); bend(foreL, -0.12); bend(foreR, SHOULDER_ARM[2]); }
      else if (name === 'work') { armL.rotation.set(-0.95, 0, 0); armR.rotation.set(-1.05, 0, 0); bend(foreL, -0.7); bend(foreR, -0.75); }
      else { armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0); bend(foreL, -0.12); bend(foreR, -0.12); }
    },
    place(x, y, z, facing) { root.position.set(x, y, z); if (facing !== undefined) root.rotation.y = Math.PI - facing; },
    // 両手（ひじから先）のいちばん高い所と、その真ん中の位置。物を手の上にのせて運ぶときに使う。無ければ null
    handsTop() {
      if (!foreL || !foreR) return null;
      root.updateMatrixWorld(true);
      box.makeEmpty(); box.expandByObject(foreL); box.expandByObject(foreR);
      return { x: (box.min.x + box.max.x) / 2, y: box.max.y, z: (box.min.z + box.max.z) / 2 };
    },
    // 右肩の付け根（世界の位置）。肩に担ぐ物を置くのに使う
    shoulder() { root.updateMatrixWorld(true); return armR.getWorldPosition(new THREE.Vector3()); },
    arms: { left: armL, right: armR },
    jointed: !!(shinL && foreL),
  };
  person.setPose(null);
  return person;
}

// バックホウ。+x が前。上の部分は rotation.y で旋回、ブーム・アーム・バケットは rotation.z で動く（＋が上げる）
export function hoeFromModel(scene) {
  const root = scene;
  const upper = root.getObjectByName('Hoe_Upper'); const boom = root.getObjectByName('Hoe_Boom');
  const arm = root.getObjectByName('Hoe_Arm'); const bucket = root.getObjectByName('Hoe_Bucket');
  // 掘る動きをくり返す（旋回 → 下ろす → すくう → 上げる）。9秒で1回り
  const update = hoeDriver({ upper, boom, arm, bucket }, { boom: [0.78, 0.42], arm: [-1.85, 0.55], bucket: [-0.7, 0.85], up: [0.78, -1.85, -0.7], down: [0.2, -0.95, -1.85, -1.2, -1.55], park: [0.0, -2.2, -1.55], fold: 0.45 });
  return { root, update };
}

// 道具の模型を1つずつ小さな絵にする（倉庫の画面で、名前と一緒に見せる）。作れなければ空の Map
export function toolIcons(toolMap, width = 168, height = 112) {
  const icons = new Map();
  if (!toolMap.size) return icons;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.9));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(3, 6, 8); scene.add(sun);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
    const box = new THREE.Box3(); const size = new THREE.Vector3(); const center = new THREE.Vector3(); const v = new THREE.Vector3();
    for (const [id, model] of toolMap) {
      const holder = new THREE.Group();
      const obj = model.clone(true);
      obj.position.set(0, 0, 0);
      holder.add(obj);
      box.setFromObject(holder); box.getSize(size);
      // 柄の長い道具は、斜めに寝かせて枠いっぱいに見せる。ほかは少し斜め上から見る
      if (size.y > 2.2 * Math.max(size.x, size.z)) holder.rotation.z = -1.0;
      else holder.rotation.set(0.32, -0.55, 0);
      scene.add(holder);
      holder.updateMatrixWorld(true);
      box.setFromObject(holder); box.getCenter(center);
      camera.position.set(center.x, center.y, center.z + 20);
      camera.lookAt(center);
      camera.updateMatrixWorld(true);
      let hw = 0.01; let hh = 0.01;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
        hw = Math.max(hw, Math.abs(v.x)); hh = Math.max(hh, Math.abs(v.y));
      }
      const half = Math.max(hh, hw * height / width) * 1.08;
      camera.top = half; camera.bottom = -half; camera.right = half * width / height; camera.left = -camera.right;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      icons.set(id, canvas.toDataURL('image/png'));
      scene.remove(holder);
    }
    renderer.dispose();
    renderer.forceContextLoss();
  } catch (e) {
    console.warn('道具の絵を作れなかったので、名前だけで表示します:', e.message || e);
  }
  return icons;
}

// 倉庫の中に道具を並べる。x0..x1, z0..z1＝倉庫の内のり（z1 が奥の壁）
export function stockStore(toolMap, { x0, x1, z0, z1 }) {
  const g = new THREE.Group();
  if (!toolMap.size) return g;
  const put = (id, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = toolMap.get(id);
    if (!m) return;
    const o = m.clone(true);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    g.add(o);
  };
  const back = z1 - 0.12;
  // 柄の長い道具は、左の奥に立てかける（先を下に）
  const long = ['dobera', 'kensaki', 'kaku', 'joren', 'tsuruhashi', 'bar', 'kakeya', 'hammer'];
  long.forEach((id, i) => put(id, x0 + 0.35 + i * 0.24, id === 'kakeya' ? 0.09 : id === 'hammer' ? 0.05 : 0.02, back - 1.05, 0.16, Math.PI, 0));
  put('staff', x0 + 0.2, 0, back - 1.0, 0.1, 0, 0);
  // 棚：下から順に 0.55 / 1.1 / 1.65 m
  const shelfZ = z1 - 0.5; const sx = x0 + 2.6;
  put('pump', sx + 0.3, 0.58, shelfZ, 0, Math.PI, 0); put('hose', sx + 1.0, 0.58, shelfZ); put('rope', sx + 1.6, 0.58, shelfZ); put('band', sx + 1.32, 0.58, shelfZ + 0.22); put('band', sx + 1.44, 0.58, shelfZ + 0.24); put('harigane', sx + 2.1, 0.58, shelfZ);
  put('drum', sx + 0.3, 1.13, shelfZ, 0, Math.PI, 0); put('drumBad', sx + 0.85, 1.13, shelfZ, 0, Math.PI, 0); put('cord', sx + 1.45, 1.13, shelfZ); put('marunoko', sx + 2.0, 1.13, shelfZ, 0, Math.PI, 0);
  put('scale', sx + 0.2, 1.68, shelfZ, 0, Math.PI, 0); put('receiver', sx + 0.5, 1.68, shelfZ, 0, Math.PI, 0); put('suiheiki', sx + 1.2, 1.68, shelfZ, 0, Math.PI, 0);
  put('megane', sx + 2.3, 1.68, shelfZ, 0, Math.PI, 0); put('clamp', sx + 2.3, 1.13, shelfZ + 0.2, 0, 0.4, 0);
  for (let i = 0; i < 4; i++) put('kusabi', sx + 1.8 + i * 0.09, 1.68, shelfZ, Math.PI / 2, 0, 0);
  // 三脚の物と脚立は、右の床に
  put('laser', x1 - 0.75, 0, z1 - 1.25, 0, Math.PI, 0); put('level', x1 - 1.55, 0, z1 - 1.3, 0, Math.PI, 0); put('kyatatsu', x1 - 0.55, 0, z1 - 0.5, 0, Math.PI / 2, 0);
  return g;
}
