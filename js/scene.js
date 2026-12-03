// 3Dの場面。描画とカメラだけを受け持ち、進行の判断はしない。

import * as THREE from '../vendor/three.module.min.js';
import { surfaceY, cameraSpot } from './world.js';

export function webglAvailable() {
  if (new URLSearchParams(location.search).has('nowebgl')) return false;
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe6eef4);
  let dome = null;
  {
    // 空：大きな丸天井に色のぼかしを付ける
    const geo = new THREE.SphereGeometry(300, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const colors = [];
    const top = new THREE.Color(0x5f9ddb); const mid = new THREE.Color(0xa9cdec); const low = new THREE.Color(0xe6eef4);
    const c = new THREE.Color();
    for (let i = 0; i < geo.attributes.position.count; i++) {
      const h = Math.max(0, geo.attributes.position.getY(i) / 300);
      if (h > 0.35) c.copy(mid).lerp(top, Math.min(1, (h - 0.35) / 0.65)); else c.copy(low).lerp(mid, h / 0.35);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true, fog: false, depthWrite: false }));
    dome.renderOrder = -1;
    scene.add(dome);
  }
  scene.fog = new THREE.Fog(0xdfeaf2, 50, 180);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x9a8a70, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.9);
  scene.add(sun, sun.target);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  const SUN_OFFSET = new THREE.Vector3(7, 14, 9);

  const camera = new THREE.PerspectiveCamera(50, 2, 0.1, 400);
  let width = 1; let height = 1;
  const want = new THREE.Vector3(); const look = new THREE.Vector3(); const lookNow = new THREE.Vector3();
  let snap = true;
  const raycaster = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();

  function focus(x, y, z) {
    sun.target.position.set(x, y, z);
    sun.position.set(x, y, z).add(SUN_OFFSET);
  }

  const api = {
    three: { scene, renderer, camera, sun },
    add: (...objs) => scene.add(...objs),
    remove: (...objs) => scene.remove(...objs),
    render: () => renderer.render(scene, camera),
    drawCalls: () => renderer.info.render.calls,
    setQuality(level) {
      const low = level === 'low';
      sun.castShadow = !low;
      renderer.shadowMap.needsUpdate = true;
      renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
    },
    resize(w, h) {
      width = Math.max(1, w); height = Math.max(1, h);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    cut() { snap = true; },   // 次のコマで、カメラをなめらかに動かさず切り替える
    // 雨の日：空を灰色に、遠くをかすませ、日ざしを弱くする
    setRain(on) {
      dome.material.color.setHex(on ? 0x8b9299 : 0xffffff);
      scene.background.setHex(on ? 0xa7aeb4 : 0xe6eef4);
      scene.fog.color.setHex(on ? 0xa7aeb4 : 0xdfeaf2); scene.fog.near = on ? 16 : 50; scene.fog.far = on ? 105 : 180;
      hemi.intensity = on ? 1.1 : 1.35; hemi.color.setHex(on ? 0xdde4ec : 0xffffff);
      sun.intensity = on ? 0.5 : 1.9;
    },

    // 歩くときの視点：肩ごしに後ろから。pos＝足元、yaw＝視点の向き
    follow(pos, yaw, dt) {
      const fx = Math.sin(yaw); const fz = -Math.cos(yaw);
      const c = cameraSpot(pos, yaw);          // 土・壁・腹起しの中に入らない位置（world.js）
      want.set(c.x, c.y, c.z);
      look.set(pos.x + fx * 2.2, pos.y + 1.25, pos.z + fz * 2.2);
      if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
      const k = snap ? 1 : 1 - Math.exp(-dt * 9);
      camera.position.lerp(want, k);
      lookNow.lerp(look, snap ? 1 : 1 - Math.exp(-dt * 14));
      camera.lookAt(lookNow);
      snap = false;
      focus(pos.x, pos.y, pos.z);
    },

    // 作業の視点：北の壁を正面から見る。cx, cy＝見る中心、w, h＝入れたい幅と高さ（m）
    // left・right：画面の左右で、ボタンなどに隠れる幅（px）。その内側に w が収まるようにする
    work({ cx, cy, z, w, h, lift = 0.12 }, dt, left = 0, right = 0) {
      const fov = 40;
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      const t = Math.tan(fov * Math.PI / 360);
      const free = Math.max(0.5, 1 - (left + right) / width);
      const d = Math.max(h / (2 * t), w / (2 * t * camera.aspect * free));
      const shift = d * t * camera.aspect * (right - left) / width;   // 空いている所の真ん中に来るよう、横へずらす
      want.set(cx + shift, cy + lift, z + d);
      look.set(cx + shift, cy, z);
      const k = snap ? 1 : 1 - Math.exp(-dt * 7);
      camera.position.lerp(want, k);
      lookNow.lerp(look, k);
      camera.lookAt(lookNow);
      snap = false;
      focus(cx, cy, z + 1);
    },
    // 決めた位置から、決めた点を見る（杭のわきから溝をのぞく視点など）
    lookFrom(pos, target, dt, fov = 46) {
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      want.set(pos[0], pos[1], pos[2]);
      look.set(target[0], target[1], target[2]);
      const k = snap ? 1 : 1 - Math.exp(-dt * 7);
      camera.position.lerp(want, k);
      lookNow.lerp(look, k);
      camera.lookAt(lookNow);
      snap = false;
      focus(target[0], target[1], target[2] + 1);
    },
    settled: () => camera.position.distanceTo(want) < 0.03,

    // 3Dの点が、画面のどこに見えるか
    screenOf(x, y, z) {
      tmp.set(x, y, z).project(camera);
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + ((tmp.x + 1) / 2) * rect.width, y: rect.top + ((1 - tmp.y) / 2) * rect.height, behind: tmp.z > 1 };
    },
    // 画面の点から、奥へ伸ばした線（o：始まり、d：向き）
    ray(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const o = raycaster.ray.origin; const d = raycaster.ray.direction;
      return { o: { x: o.x, y: o.y, z: o.z }, d: { x: d.x, y: d.y, z: d.z } };
    },
    // 画面の点から、x＝planeX の面（壁に直角な面）の上の (z, y) を出す
    sidePoint(clientX, clientY, planeX) {
      const rect = canvas.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const o = raycaster.ray.origin; const dir = raycaster.ray.direction;
      if (Math.abs(dir.x) < 1e-6) return null;
      const k = (planeX - o.x) / dir.x;
      if (k <= 0) return null;
      return { z: o.z + dir.z * k, y: o.y + dir.y * k };
    },
    // 画面の点から、高さ planeY の水平な面の上の (x, z) を出す
    floorPoint(clientX, clientY, planeY) {
      const rect = canvas.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const o = raycaster.ray.origin; const dir = raycaster.ray.direction;
      if (Math.abs(dir.y) < 1e-6) return null;
      const k = (planeY - o.y) / dir.y;
      if (k <= 0) return null;
      return { x: o.x + dir.x * k, z: o.z + dir.z * k };
    },
    // 画面の点から、z＝planeZ の壁の上の (x, y) を出す
    wallPoint(clientX, clientY, planeZ) {
      const rect = canvas.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const o = raycaster.ray.origin; const dir = raycaster.ray.direction;
      if (Math.abs(dir.z) < 1e-6) return null;
      const k = (planeZ - o.z) / dir.z;
      if (k <= 0) return null;
      return { x: o.x + dir.x * k, y: o.y + dir.y * k };
    },
  };
  return api;
}
