import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TRACKS } from './harness.mjs';

const { buildWorld, TREE_CHUNK } = await import('../src/world.js');
const { buildCourse } = await import('../src/tracks.js');

test('나무 InstancedMesh는 구간 단위로 나뉘어 화면·그림자 밖 구간이 컬링될 수 있다', () => {
  for (const t of TRACKS) {
    const course = buildCourse(t);
    const world = buildWorld(course, 'low');
    const meshes = world.group.children.filter((o) => o.isInstancedMesh && o.name === 'trees');
    // 모든 나무가 빠짐없이 한 번씩 들어 있다 (인스턴스 행렬은 float32라 1cm 오차 허용)
    const cell = (x, z) => `${Math.floor(x)},${Math.floor(z)}`;
    const want = new Map();
    for (const tr of course.trees) {
      const k = cell(tr.x, -tr.s);
      if (!want.has(k)) want.set(k, []);
      want.get(k).push(new THREE.Vector3(tr.x, tr.y, -tr.s));
    }
    const take = (p) => {
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          const list = want.get(cell(p.x + dx, p.z + dz)) || [];
          const i = list.findIndex((q) => q.distanceTo(p) < 0.01);
          if (i >= 0) return list.splice(i, 1).length;
        }
      return 0;
    };
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    let total = 0;
    for (const im of meshes) {
      // 바운딩 구가 코스 전체가 아니라 한 구간 정도만 덮어야 프러스텀 컬링이 효과가 있다
      assert.ok(im.boundingSphere.radius < TREE_CHUNK, `${t.id}: 바운딩 구 반지름 ${im.boundingSphere.radius.toFixed(0)}m`);
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m);
        p.setFromMatrixPosition(m);
        assert.ok(take(p), `${t.id}: 코스에 없거나 중복된 나무 위치 ${p.toArray().map((v) => v.toFixed(2))}`);
        assert.ok(im.boundingSphere.containsPoint(p), `${t.id}: 나무가 자기 메쉬의 바운딩 구 밖에 있음`);
        total++;
      }
    }
    assert.equal(total, course.trees.length, `${t.id}: 나무 수`);
    world.dispose();
  }
});
