import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

const { smoothstep } = MathUtils;
export const PAPER = { width: 234, height: 137, thickness: 2.6 };
export const DESK = new Quaternion().setFromEuler(new Euler(-1.18, -.37, -.082, 'ZYX'));
const LIFTED = new Quaternion().setFromEuler(new Euler(-.4, -.4, -.875, 'ZYX'));
const READING = new Quaternion().setFromEuler(new Euler(-.28, -1.426, -.656, 'ZYX'));
const normal = new Vector3(0, 0, 1);
const shortAxis = new Vector3(0, 1, 0);

// Coordinates throughout the grip are relative to the underside of the
// left short edge. The hand and the paper share this frame in both directions.
export function pickup(anchor, progress) {
  const reach = smoothstep(progress, 0, .32);
  const slide = .48 * smoothstep(progress, .32, .5) + .52 * smoothstep(progress, .47, .59);
  const roll = smoothstep(progress, .36, .53);
  const lift = smoothstep(progress, .59, 1);
  const turn = smoothstep(progress, .59, .91);
  const read = smoothstep(progress, .6, 1);
  const gap = 39 * roll;
  const tilt = Math.asin(gap / PAPER.width);
  // Draw the paper across the desk as the index slides underneath.
  // Once pinched, the seal passes through a diagonal pose before the
  // forearm rolls it towards the reader.
  const swivel = -.48 * slide;
  const rotation = DESK.clone().multiply(new Quaternion().setFromAxisAngle(normal, swivel))
    .multiply(new Quaternion().setFromAxisAngle(shortAxis, tilt));
  rotation.slerp(LIFTED, turn).slerp(READING, read);
  // Pivot about the opposite edge, keeping its underside on the wood until
  // there is space for the pads to slide under the near edge.
  const edge = new Vector3(
    PAPER.width * (.5 - Math.cos(tilt)) - slide * 23, -slide * 9, gap - PAPER.thickness / 2,
  ).applyQuaternion(DESK);
  edge.x += anchor.x - 72 * lift;
  edge.y += -anchor.y + 214 * lift;
  edge.z += -43 + 70 * lift;
  return { edge, rotation, reach, roll, gap, lift, swivel, read, progress };
}
