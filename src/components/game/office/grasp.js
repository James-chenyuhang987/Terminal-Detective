import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { PAPER } from './pickup.js';

const { DEG2RAD, lerp, smoothstep } = MathUtils;

// Model axes run from wrist to fingertips, from the thumb to the little
// finger, and out through the back of the hand. The cuff has its own axes.
export const handToCuff = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, -.21, 'ZYX'));
const cuffToHand = handToCuff.clone().invert();
const digits = [
  // MCP centre, bone lengths, resting bends, touch, lift (relative angles), spread
  [[76,-24,1], [36,23,18], [5,18,15], [24,35,12], [18,5,-32], [-3,-3]],
  [[78,-3,2],  [38,25,18], [1,22,19], [1,49,24], [-26,68,42], [0,-1]],
  [[72,17,0],  [35,23,16], [9,30,25], [3,52,24], [-20,56,35], [3,-3]],
  [[62,35,-3], [29,18,14], [16,32,30], [10,52,24], [-16,41,31], [6,-5]],
];

export function makeGrasp() {
  const joints = Array.from({ length: 5 }, () => Array.from({ length: 4 }, () => new Vector3()));
  const angle = new Quaternion(), goal = new Vector3(), inverse = new Quaternion();
  const orientation = new Euler(0, 0, 0, 'ZYX');
  const pose = { joints, angle, goal };
  const axis = new Vector3(), pole = new Vector3();
  const relaxedThumb = new Vector3(117, -60, -45);
  const relaxedAxis = new Vector3(1, .26, -.58).normalize();

  return function grasp({ rotation, edge, progress, gap, reach }, scale, time) {
    const roll = smoothstep(progress, .32, .585);
    const pinch = smoothstep(progress, .49, .585);
    for (const [i, [base, lengths, idle, touch, lift, fan]] of digits.entries()) {
      const points = joints[i + 1];
      points[0].fromArray(base);
      const spread = DEG2RAD * lerp(fan[0], fan[1], reach);
      let flex = 0;
      for (let j = 0; j < 3; j++) {
        const rest = idle[j] + Math.sin(time * 1.7 + i * .6) * .8;
        flex += DEG2RAD * lerp(rest, lerp(touch[j], lift[j], roll), reach);
        points[j + 1].copy(points[j]);
        points[j + 1].x += lengths[j] * Math.cos(flex) * Math.cos(spread);
        points[j + 1].y += lengths[j] * Math.cos(flex) * Math.sin(spread);
        points[j + 1].z -= lengths[j] * Math.sin(flex);
      }
    }

    // The palm turns across the short edge as the fingers close.
    angle.setFromEuler(orientation.set(
      (6 - 35 * roll) * DEG2RAD, 8 * DEG2RAD, (17 + 28 * roll) * DEG2RAD, 'ZYX'));
    inverse.copy(angle).invert();

    // Follow the index pad around the edge. Keep its centre above the
    // desk until the gap opens, then tuck under and extend the last joint.
    const height = 8.4 - gap / scale;
    const above = Math.max(0, height) + Math.max(0, 3 - Math.abs(height)) ** 2 / 12;
    const corner = Math.max(0, above - PAPER.thickness / scale);
    const around = Math.PI / 2 * smoothstep(progress, .41, .52);
    const offset = Math.sqrt(64 - corner * corner) * Math.cos(around);
    const tuck = smoothstep(progress, .476, .51) * (1 - smoothstep(progress, .517, .554));
    goal.set(10 * pinch - offset, 13 - 15 * smoothstep(progress, .413, .58),
      above - (7.98 + .59 * tuck) * Math.sin(around))
      .sub(axis.copy(joints[1][3]).applyQuaternion(angle));

    // Pin the thumb to the sealed face. Solve the other two segments
    // from the distal joint, keeping the thumb base outside the palm.
    const [base, mcp, ip, pad] = joints[0];
    base.set(46, -26, -9);
    pad.set(15, -14, 9.92 + PAPER.thickness / scale)
      .sub(goal).applyQuaternion(inverse).lerp(relaxedThumb, 1 - reach);
    axis.set(1, -.21 + .58 * pinch, -.32 - .18 * pinch).normalize()
      .lerp(relaxedAxis, 1 - reach).normalize();
    ip.copy(pad).addScaledVector(axis, -27);
    axis.subVectors(ip, base);
    const d = axis.length();
    axis.normalize();
    pole.set(0, -1, -.25 + .42 * reach + .1 * roll);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const metacarpal = 48, proximal = 37;
    const along = (d * d + metacarpal ** 2 - proximal ** 2) / (2 * d);
    mcp.copy(base).addScaledVector(axis, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, metacarpal ** 2 - along * along)));
    goal.multiplyScalar(scale).applyQuaternion(rotation).add(edge);
    angle.premultiply(rotation).multiply(cuffToHand);
    return pose;
  };
}
