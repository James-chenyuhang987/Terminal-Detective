import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { DESK, GRIP_ROTATION, PAPER, PINCHED, TOUCH } from './pickup.js';

const { DEG2RAD, lerp, smoothstep } = MathUtils;

// Model axes run from wrist to fingertips, from the thumb to the little
// finger, and out through the back of the hand. The cuff has its own axes.
export const handToCuff = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, -.21, 'ZYX'));
const cuffToHand = handToCuff.clone().invert();

function orientation(roll, pitch, yaw) {
  return new Quaternion().setFromEuler(new Euler(roll * DEG2RAD, pitch * DEG2RAD, yaw * DEG2RAD, 'ZYX'));
}
const touchAngle = DESK.clone().multiply(orientation(-9, 11.5, 27));
const gripAngle = orientation(-65, 20, 62);
const heldAngle = GRIP_ROTATION.clone().multiply(gripAngle);

// Relative bends in degrees at the MCP, PIP and DIP joints. Spread is
// keyed at rest, at first contact and in the grip. Bank tilts the plane
// of flexion towards the thumb as the fingers close around the paper.
const digits = [
  {
    base: [76, -24, 1], lengths: [36, 23, 18],
    idle: [8, 23, 15], touch: [29, 37, 13], held: [15, 50, 35],
    spread: [-4, 4, 5], bank: [-7, -23], delay: 0,
  },
  {
    base: [78, -3, 2], lengths: [38, 25, 18],
    idle: [6, 22, 15], touch: [1, 48, 25], held: [10, 38, 21],
    spread: [0, -4, -2], bank: [-2, -6], delay: .012,
  },
  {
    base: [72, 17, 0], lengths: [35, 23, 16],
    idle: [7, 23, 17], touch: [0, 44, 25], held: [13, 40, 24],
    spread: [3, -5, -5], bank: [-7, -13], delay: .023,
  },
  {
    base: [62, 35, -3], lengths: [29, 18, 14],
    idle: [9, 26, 20], touch: [7, 46, 27], held: [15, 44, 26],
    spread: [6, -3, -6], bank: [-13, -21], delay: .036,
  },
];

// Accelerate and brake over the ends of the turn. A steady angular speed
// through the middle keeps the wrist from flicking as the edge rises.
function wristTurn(progress) {
  const t = MathUtils.clamp((progress - TOUCH) / (PINCHED - TOUCH), 0, 1);
  const ramp = .16;
  const speed = 1 / (1 - ramp);
  if (t < ramp) return speed * t * t / (2 * ramp);
  if (t > 1 - ramp) return 1 - speed * (1 - t) ** 2 / (2 * ramp);
  return speed * (t - ramp / 2);
}

export function makeGrasp() {
  const joints = Array.from({ length: 5 }, () => Array.from({ length: 4 }, () => new Vector3()));
  const angle = new Quaternion(), goal = new Vector3(), inverse = new Quaternion();
  const pose = { joints, angle, goal };
  const axis = new Vector3(), pole = new Vector3();
  const relaxedThumb = new Vector3(115, -56, -45);
  const relaxedAxis = new Vector3(1, .25, -.56).normalize();

  return function grasp(action, scale, time) {
    const { rotation, edge, progress, gap, reach, slide, pinch, thumbX, thumbY } = action;
    for (let i = 0; i < digits.length; i++) {
      const { base, lengths, idle, touch, held, spread, bank, delay } = digits[i];
      const points = joints[i + 1];
      points[0].fromArray(base);
      const curl = smoothstep(progress, TOUCH + delay, PINCHED);
      const fan = DEG2RAD * lerp(spread[0], lerp(spread[1], spread[2], curl), reach);
      const plane = DEG2RAD * lerp(bank[0], bank[1], curl);
      // Each digit bends towards the palm in a single plane. Splay at the
      // knuckle only, so the tip can round the paper without a reversed DIP.
      const forward = axis.set(Math.cos(fan), Math.sin(fan), 0);
      const inward = pole.set(-forward.y, forward.x, 0).multiplyScalar(Math.sin(plane));
      inward.z = -Math.cos(plane);
      const sway = Math.sin(time * 1.7 + i * .6) * .8;
      let flex = 0;
      for (let j = 0; j < 3; j++) {
        flex += DEG2RAD * lerp(idle[j] + sway, lerp(touch[j], held[j], curl), reach);
        points[j + 1].copy(points[j]).addScaledVector(forward, lengths[j] * Math.cos(flex))
          .addScaledVector(inward, lengths[j] * Math.sin(flex));
      }
    }

    // Turn the forearm in world space as the sheet pivots independently.
    // From the instant of contact on both faces, the grip is rigid.
    if (progress < PINCHED) {
      angle.copy(touchAngle).slerp(heldAngle, wristTurn(progress)).premultiply(inverse.copy(rotation).invert());
    } else angle.copy(gripAngle);
    inverse.copy(angle).invert();

    // Follow the index pad around the edge. Keep its centre above the
    // desk until the gap opens, then slide the pad along the underside.
    const height = 8.4 - gap / scale;
    const above = Math.max(0, height) + Math.max(0, 3 - Math.abs(height)) ** 2 / 12;
    const corner = Math.max(0, above - PAPER.thickness / scale);
    const around = Math.PI / 2 * smoothstep(progress, .415, .52);
    const offset = Math.sqrt(64 - corner * corner) * Math.cos(around);
    const tuck = smoothstep(progress, .46, .505) * (1 - smoothstep(progress, .527, .565));
    goal.set(10 * pinch - offset, lerp(4, -6, slide), above - (8 + .65 * tuck) * Math.sin(around))
      .sub(axis.copy(joints[1][3]).applyQuaternion(angle));

    // Pin the thumb to the sealed face. Solve the other two segments
    // from the distal joint, keeping the thumb base outside the palm.
    const [base, mcp, ip, pad] = joints[0];
    base.set(40, -25, -10);
    pad.set(thumbX, thumbY, 9.96 + PAPER.thickness / scale)
      .sub(goal).applyQuaternion(inverse).lerp(relaxedThumb, 1 - reach);
    axis.set(1, lerp(.17, .18, slide), lerp(-.65, -.03, slide)).normalize()
      .lerp(relaxedAxis, 1 - reach).normalize();
    ip.copy(pad).addScaledVector(axis, -25);
    axis.subVectors(ip, base);
    const d = axis.length();
    axis.normalize();
    pole.set(0, -1, lerp(-.25, -.54, slide));
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const metacarpal = 45, proximal = 34;
    const along = (d * d + metacarpal ** 2 - proximal ** 2) / (2 * d);
    mcp.copy(base).addScaledVector(axis, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, metacarpal ** 2 - along * along)));
    goal.multiplyScalar(scale).applyQuaternion(rotation).add(edge);
    angle.premultiply(rotation).multiply(cuffToHand);
    return pose;
  };
}
