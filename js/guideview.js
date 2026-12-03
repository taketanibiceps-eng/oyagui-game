// 次に行く所のガイドの見た目：足もとに並ぶ矢印（道順）と、行き先の上で上下する印。
// 道順そのものは route.js、行き先は guide.js が決める。

import * as THREE from '../vendor/three.module.min.js';
import { surfaceY } from './world.js';

const SPACING = 1.15;      // 矢印の間（m）
const MAX = 26;            // 矢印の数の上限
const SKIP = 1.3;          // 自分の足もとからこれだけ先から並べる（m）
const FLOW = 1.3;          // 矢印が先へ流れる速さ（m/秒）
const NEAR = 1.6;          // 行き先のこれより手前には並べない（m）

export function createGuideView() {
  const root = new THREE.Group();
  root.visible = false;
  // 矢印（くの字）。模型の前は -z
  const pts = [[0, -0.27], [0.27, 0.05], [0.27, 0.23], [0, -0.09], [-0.27, 0.23], [-0.27, 0.05]];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, z]) => [x, 0, z]), 3));
  geo.setIndex([0, 1, 3, 1, 2, 3, 0, 3, 5, 3, 4, 5]);
  const arrowMat = new THREE.MeshBasicMaterial({ color: 0x18b4ff, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const arrows = new THREE.InstancedMesh(geo, arrowMat, MAX);
  arrows.frustumCulled = false; arrows.renderOrder = 2; arrows.count = 0;
  // 行き先の印：下を指す角すいと、足もとの輪
  const markMat = new THREE.MeshBasicMaterial({ color: 0xffd21a });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.62, 4), markMat);
  cone.rotation.x = Math.PI;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.68, 28), new THREE.MeshBasicMaterial({ color: 0xffd21a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 2;
  root.add(arrows, cone, ring);

  const dummy = new THREE.Object3D();
  let path = null; let goal = null; let t = 0;
  const view = {
    root,
    get arrowCount() { return arrows.count; },
    get goal() { return goal; },
    // goal：行き先 { x, z }（無ければ隠す）。path：道順 [{x, z}, …]（無ければ、行き先の印だけ）
    set(nextGoal, nextPath) { goal = nextGoal; path = nextGoal ? nextPath : null; },
    update(dt) {
      t += dt;
      root.visible = !!goal;
      if (!goal) { arrows.count = 0; return; }
      const gy = surfaceY(goal.x, goal.z);
      cone.position.set(goal.x, gy + 2.75 + 0.14 * Math.sin(t * 4), goal.z);
      cone.rotation.y = t * 1.6;
      ring.position.set(goal.x, gy + 0.05, goal.z);
      ring.scale.setScalar(1 + 0.12 * Math.sin(t * 4));
      let count = 0;
      if (path && path.length >= 2) {
        let total = 0;
        for (let i = 1; i < path.length; i++) total += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
        let walked = 0; let next = SKIP + ((t * FLOW) % SPACING);
        for (let i = 1; i < path.length && count < MAX; i++) {
          const a = path[i - 1]; const b = path[i];
          const dx = b.x - a.x; const dz = b.z - a.z; const len = Math.hypot(dx, dz);
          if (len < 1e-6) continue;
          const yaw = -Math.atan2(dx, -dz);
          while (next <= walked + len && next < total - NEAR && count < MAX) {
            const u = (next - walked) / len;
            const x = a.x + dx * u; const z = a.z + dz * u;
            dummy.position.set(x, surfaceY(x, z) + 0.07, z);
            dummy.rotation.set(0, yaw, 0);
            dummy.updateMatrix();
            arrows.setMatrixAt(count++, dummy.matrix);
            next += SPACING;
          }
          walked += len;
        }
      }
      arrows.count = count;
      arrows.instanceMatrix.needsUpdate = true;
    },
  };
  return view;
}
