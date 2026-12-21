import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, MathUtils, Matrix4, Quaternion, Triangle, Vector2, Vector3 } from 'three';
import { makeDetective } from '../src/components/game/office/detective.js';
import { makeGrasp } from '../src/components/game/office/grasp.js';
import { poseLetter } from '../src/components/game/office/letter.js';
import { pickup, PAPER } from '../src/components/game/office/pickup.js';
import { views } from '../src/components/game/office/room.js';

function office(portrait) {
  const { actor, seal } = portrait ? views.tall : views.wide;
  const { mesh, pose, fingers } = makeDetective(null, {});
  mesh.position.set(actor[0], -actor[1], 0);
  if (portrait) mesh.scale.setScalar(.86);
  const letter = new Group(), anchor = new Vector2(...seal);
  function draw(time, progress, focus = 1) {
    const action = pickup(anchor, progress);
    poseLetter(letter, action);
    letter.updateMatrixWorld();
    const hand = pose(time, MathUtils.smoothstep(time, 0, 2.35), focus, portrait, action);
    mesh.updateMatrixWorld(true);
    return hand.clone();
  }
  return { mesh, fingers, letter, draw };
}

test('the detective approaches, lowers the wrist, grips the edge and brings the letter up', () => {
  for (const portrait of [false, true]) {
    const { mesh, draw, letter } = office(portrait);
    const head = () => mesh.skeleton.getBoneByName('Neck').getWorldPosition(new Vector3());
    const start = draw(0, 0, 0);
    const before = head();
    const idle = draw(2.6, 0, 0);
    assert.ok(head().x > before.x + 20);
    assert.ok(idle.x > start.x + 20);
    const grab = draw(3, .32);
    assert.ok(grab.y < idle.y - 20);
    assert.ok(grab.x < letter.position.x && grab.x > letter.position.x - 260);
    assert.ok(Math.abs(grab.y - letter.position.y) < 100);
    const lifted = draw(4, 1);
    assert.ok(lifted.y > grab.y + 40);
    mesh.skeleton.update();
    assert.ok(mesh.skeleton.boneMatrices.every(Number.isFinite));
    const weights = mesh.geometry.getAttribute('skinWeight');
    for (let i = 0; i < weights.count; i++) {
      assert.ok(Math.abs(weights.getX(i) + weights.getY(i) - 1) < 1e-6);
    }
  }
});

test('the wrist reaches forward from idle before drawing back with the letter', () => {
  for (const portrait of [false, true]) {
    const { draw } = office(portrait);
    for (const start of [0, 3, 8, 16]) {
      const idle = draw(start, 0, 0);
      const touch = draw(start + .32 * 1.64, .32);
      const held = draw(start + .59 * 1.64, .59);
      assert.ok(touch.x > idle.x + 20, 'wrist started past the edge');
      assert.ok(touch.y < idle.y, 'hand should descend to the desk');
      assert.ok(held.x < touch.x && held.y > touch.y, 'missing draw and lift');
    }
  }
});

const { width, height, thickness } = PAPER;
const paper = new Box3(
  new Vector3(-width / 2, -height / 2, -thickness / 2),
  new Vector3(width / 2, height / 2, thickness / 2),
);
const wax = new Box3(new Vector3(-26, -33, thickness / 2), new Vector3(26, 19, thickness / 2 + 6));

test('the far edge stays on the desk until the near edge clears the fingertips', () => {
  const { draw, letter } = office(false);
  draw(0, 0);
  const rest = letter.matrixWorld.clone().invert();
  const point = new Vector3();
  for (let i = 0; i <= 100; i++) {
    draw(4, i / 100);
    for (const x of [paper.min.x, paper.max.x]) {
      for (const y of [paper.min.y, paper.max.y]) {
        point.set(x, y, paper.min.z).applyMatrix4(letter.matrixWorld).applyMatrix4(rest);
        const clearance = point.z - paper.min.z;
        assert.ok(clearance >= -1e-6);
        if (i <= 36 || (i <= 59 && x > 0)) assert.ok(clearance < 1e-6);
        if (i >= 53 && x < 0) assert.ok(clearance > 16);
        if (i === 100) assert.ok(clearance > 60);
      }
    }
  }
});

test('the seal tilts diagonally on the way up and turns toward the detective for reading', () => {
  for (const portrait of [false, true]) {
    const { draw, letter, mesh, fingers } = office(portrait);
    const palm = () => new Vector3(0, 0, -1).transformDirection(fingers.matrixWorld);
    draw(4, .32);
    assert.ok(palm().z < 0, 'back of hand should face camera on approach');
    draw(4, .78);
    const longEdge = new Vector3(1, 0, 0).applyQuaternion(letter.quaternion);
    assert.ok(longEdge.x > .4 && longEdge.y < -.35, 'missing diagonal lift');
    draw(4, 1);
    assert.ok(palm().z > 0, 'palm should turn into view for reading');
    const face = new Vector3(0, 0, 1).applyQuaternion(letter.quaternion);
    const toReader = mesh.skeleton.getBoneByName('Neck').getWorldPosition(new Vector3())
      .sub(letter.position).normalize();
    assert.ok(face.dot(toReader) > .8, 'seal facing away from the reader');
    assert.ok(face.z > 0 && face.z < .35, 'the player should see the seal at a shallow angle');
  }
});

test('the wrist, palm, webs and five digits form one closed, consistently wound surface', () => {
  const { geometry } = office(false).fingers;
  const { part } = geometry.userData;
  const { count } = geometry.attributes.position;
  assert.equal(part.length, count);
  assert.deepEqual(new Set(part), new Set([0, 1, 2, 3, 4, 5]));
  const triangles = geometry.index.array;
  const edges = new Set();
  const neighbors = Array.from({ length: count }, () => []);
  for (let i = 0; i < triangles.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = triangles[i + k], b = triangles[i + (k + 1) % 3];
      assert.notEqual(a, b);
      assert.ok(!edges.has(a * count + b), 'duplicate oriented edge');
      edges.add(a * count + b);
      neighbors[a].push(b);
    }
  }
  for (const [a, row] of neighbors.entries()) {
    for (const b of row) assert.ok(edges.has(b * count + a), 'open seam');
  }
  const connected = new Set([0]);
  for (const a of connected) for (const b of neighbors[a]) connected.add(b);
  assert.equal(connected.size, count);
  assert.equal(count - edges.size / 2 + triangles.length / 3, 2);
});

for (const portrait of [false, true]) {
  test(`the hand clears the wood and grasps both faces without crossing the paper (${portrait ? 'portrait' : 'wide'})`, () => {
    const { draw, letter, fingers } = office(portrait);
    draw(0, 0);
    const rest = letter.matrixWorld.clone().invert();
    const toPaper = new Matrix4();
    const geometry = fingers.geometry, indices = geometry.index.array;
    const points = Array.from({ length: geometry.attributes.position.count }, () => new Vector3());
    const { part } = geometry.userData;
    const triangle = new Triangle(), point = new Vector3();
    function checkGrip(start, progress, reverse = false) {
      const phase = `start=${start}, progress=${progress}, reverse=${reverse}`;
      const elapsed = reverse ? (1 - progress) * 1.26 : progress * 1.64;
      draw(start + elapsed, progress, start === 0 ? Math.min(progress / .15, 1) : 1);
      toPaper.copy(letter.matrixWorld).invert();
      // The palm and wrist now participate in the triangle checks too.
      let top = Infinity, bottom = Infinity, indexGap = Infinity;
      for (let k = 0; k < points.length; k++) {
        const p = points[k].fromBufferAttribute(geometry.attributes.position, k).applyMatrix4(fingers.matrixWorld);
        assert.ok(point.copy(p).applyMatrix4(rest).z >= paper.min.z, 'hand below desk ' + phase);
        p.applyMatrix4(toPaper);
        // While the envelope pivots, the index finger rolls around the edge.
        // Checking the two flat faces alone would miss a floating letter.
        if (part[k] === 2) indexGap = Math.min(indexGap, paper.distanceToPoint(p));
        // Require actual surface contact on the folded margin, away from the seal.
        if (p.x > paper.min.x + 6 && p.x < paper.min.x + 36 && Math.abs(p.y) < 35) {
          if (part[k] === 1 && p.z >= paper.max.z) top = Math.min(top, p.z - paper.max.z);
          if (part[k] === 2 && p.z <= paper.min.z) bottom = Math.min(bottom, paper.min.z - p.z);
        }
      }
      for (let k = 0; k < indices.length; k += 3) {
        triangle.set(points[indices[k]], points[indices[k + 1]], points[indices[k + 2]]);
        if (paper.intersectsTriangle(triangle) || wax.intersectsTriangle(triangle)) {
          assert.fail(`hand triangle ${k / 3} intersects letter at ${phase}`);
        }
      }
      if (progress >= .32) {
        assert.ok(top < .3, 'thumb lifted off the sealed face ' + phase);
        assert.ok(indexGap < .55, 'index finger separated from edge ' + phase);
      }
      if (progress >= .59) assert.ok(bottom < .3, 'index finger lost contact with underside ' + phase);
    }

    // Immediate activation, different idle poses, and the return trip.
    for (const [start, reverse] of [[0, false], [3, false], [8, false], [5, true], [11, true]]) {
      for (let i = 0; i <= 100; i++) checkGrip(start, (reverse ? 100 - i : i) / 100, reverse);
    }
    // Sway at this instant used to put the portrait index through the
    // edge between two regular samples, just before first contact.
    checkGrip(2.75, .292);
  });
}

// These are continuity tolerances for the authored motion. Check the
// skeleton independently of the bevelled surfaces used for collisions.
test('the five knuckles stay anchored and all 15 bones keep their length without snapping', () => {
  const grasp = makeGrasp();
  for (const scale of [1, .86]) {
    let initial, previous;
    for (let frame = 0; frame <= 200; frame++) {
      const progress = 1 - Math.abs(frame / 100 - 1);
      const { joints } = grasp(pickup(new Vector2(0, 0), progress), scale, frame / 60);
      initial ??= joints.map(finger => finger.map(p => p.clone()));
      const directions = [];
      for (const [digit, points] of joints.entries()) {
        assert.ok(points[0].distanceTo(initial[digit][0]) < 1e-6);
        for (let j = 1; j < points.length; j++) {
          const bone = points[j].clone().sub(points[j - 1]);
          const length = initial[digit][j].distanceTo(initial[digit][j - 1]);
          assert.ok(Math.abs(bone.length() - length) < 1e-6, `finger ${digit} stretched in frame ${frame}`);
          if (j > 1) assert.ok(bone.angleTo(directions.at(-1)) < Math.PI / 2);
          if (previous) assert.ok(MathUtils.radToDeg(bone.angleTo(previous[directions.length])) < 7);
          directions.push(bone);
        }
      }
      previous = directions;
      const span = joints[0][3].distanceTo(joints[1][3]);
      if (progress === 0) assert.ok(span > 40);
      if (progress >= .59) assert.ok(span > 20 && span < 25);
    }
  }
});

test('each finger curls towards the palm and the thumb opposes the index without a reversed joint', () => {
  const grasp = makeGrasp();
  const anchor = new Vector2();
  for (const scale of [1, .86]) {
    for (let frame = 0; frame <= 200; frame++) {
      const progress = 1 - Math.abs(frame / 100 - 1);
      const { joints } = grasp(pickup(anchor, progress), scale, frame / 60);
      for (const [digit, points] of joints.entries()) {
        // In hand space the back of the hand is +Z and the little finger
        // is on the +Y side. Unsigned angles also accept a backwards bend.
        const axes = points.slice(1).map((point, i) => point.clone().sub(points[i]).normalize());
        const first = new Vector3().crossVectors(axes[0], axes[1]);
        const last = new Vector3().crossVectors(axes[1], axes[2]);
        const where = `finger ${digit}, progress ${progress}`;
        if (digit === 0) {
          assert.ok(first.z > 0 && last.z > 0, 'thumb bent away from the fingers at ' + where);
        } else {
          assert.ok(axes[0].z <= 1e-6, 'knuckle bent backwards at ' + where);
          assert.ok(first.y > 0 && last.y > 0, 'reversed curl at ' + where);
          assert.ok(first.normalize().dot(last.normalize()) > .99, 'twisted tip at ' + where);
        }
      }
    }
  }
});

test('the pads hold the letter with the nails facing away from both paper surfaces', () => {
  for (const portrait of [false, true]) {
    const { draw, fingers, letter } = office(portrait);
    const { attributes, userData } = fingers.geometry;
    const nails = Array.from({ length: 5 }, () => []);
    // Use the same nail region as the shader, so a rolled mesh is caught
    // even if every bone and fingertip centre is in the correct place.
    const { detail } = attributes;
    for (let i = 0; i < detail.count; i++) {
      if (detail.getW(i) > .93 && Math.abs(detail.getZ(i)) < .4) {
        nails[userData.part[i] - 1].push(i);
      }
    }
    const direction = new Vector3(), sample = new Vector3();
    for (const progress of [.59, .7, .8, .9, 1, .83, .64]) {
      draw(3 + progress * 1.64, progress);
      const face = new Vector3(0, 0, 1).applyQuaternion(letter.quaternion);
      for (const [digit, vertices] of nails.entries()) {
        direction.set(0, 0, 0);
        for (const k of vertices) direction.add(sample.fromBufferAttribute(attributes.normal, k));
        direction.transformDirection(fingers.matrixWorld);
        const facing = direction.dot(face);
        assert.ok(digit === 0 ? facing > .5 : facing < -.1, `nail ${digit} turned into the paper at ${progress}`);
      }
    }
  }
});

test('the wrist turns continuously and the whole hand travels with the letter after the pinch', () => {
  for (const portrait of [false, true]) {
    const { mesh, draw, fingers, letter } = office(portrait);
    const wrist = mesh.skeleton.getBoneByName('Wrist');
    const vertices = fingers.geometry.attributes.position;
    const toLetter = new Matrix4();
    const current = new Vector3(), forearm = new Vector3();
    let previous, held;
    for (let i = 0; i <= 200; i++) {
      const progress = 1 - Math.abs(i / 100 - 1);
      const hand = draw(3 + i / 60, progress);
      const rotation = wrist.getWorldQuaternion(new Quaternion());
      if (previous) assert.ok(MathUtils.radToDeg(rotation.angleTo(previous)) < 2);
      previous = rotation;
      const axis = new Vector3(1, -.213, 0).applyQuaternion(rotation);
      wrist.parent.getWorldPosition(forearm);
      assert.ok(MathUtils.radToDeg(axis.angleTo(hand.sub(forearm))) < 32);
      if (progress < .59) continue;
      const palm = new Vector3(0, 0, -1).transformDirection(fingers.matrixWorld);
      assert.ok(palm.z > 0, 'wrist rolled back over the letter during the lift');
      toLetter.copy(letter.matrixWorld).invert().multiply(fingers.matrixWorld);
      if (!held) {
        held = Array.from({ length: vertices.count }, (_, k) =>
          new Vector3().fromBufferAttribute(vertices, k).applyMatrix4(toLetter));
      }
      for (let k = 0; k < vertices.count; k++) {
        current.fromBufferAttribute(vertices, k).applyMatrix4(toLetter);
        assert.ok(current.distanceTo(held[k]) < 1e-4, 'hand shifted inside the grip');
      }
    }
  }
});
