import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

const { smoothstep } = MathUtils;
export const PAPER = { width: 234, height: 137, thickness: 2.6 };
export const TOUCH = .32;
export const PINCHED = .59;
export const DESK = new Quaternion().setFromEuler(new Euler(-1.18, -.37, -.082, 'ZYX'));
const LIFTED = new Quaternion().setFromEuler(new Euler(-.42, -.99, -.69, 'ZYX'));
const READING = new Quaternion().setFromEuler(new Euler(-.32, -1.36, -.6, 'ZYX'));
const normal = new Vector3(0, 0, 1);
const shortAxis = new Vector3(0, 1, 0);
const swivelAtGrip = -.73;
const gapAtGrip = 61;

function pivot(swivel, tilt) {
  return DESK.clone().multiply(new Quaternion().setFromAxisAngle(normal, swivel))
    .multiply(new Quaternion().setFromAxisAngle(shortAxis, tilt));
}
export const GRIP_ROTATION = pivot(swivelAtGrip, Math.asin(gapAtGrip / PAPER.width));

// Coordinates throughout the grip are relative to the underside of the
// left short edge. The hand and the paper share this frame in both directions.
export function pickup(anchor, progress) {
  const reach = smoothstep(progress, 0, TOUCH);
  const slide = smoothstep(progress, TOUCH, PINCHED);
  const roll = smoothstep(progress, .36, PINCHED);
  const pinch = smoothstep(progress, .51, PINCHED);
  const lift = smoothstep(progress, PINCHED, 1);
  const turn = smoothstep(progress, PINCHED, .86);
  const read = smoothstep(progress, .76, 1);
  const gap = gapAtGrip * roll;
  const tilt = Math.asin(gap / PAPER.width);
  // Draw the paper across the desk as the index slides underneath.
  // Once pinched, the seal passes through a diagonal pose before the
  // forearm rolls it towards the reader.
  const swivel = swivelAtGrip * slide;
  const rotation = pivot(swivel, tilt).slerp(LIFTED, turn).slerp(READING, read);
  // Pivot about the opposite edge, keeping its underside on the wood until
  // there is space for the pads to slide under the near edge.
  const edge = new Vector3(
    PAPER.width * (.5 - Math.cos(tilt)) - slide * 23, -slide * 9, gap - PAPER.thickness / 2,
  ).applyQuaternion(DESK);
  edge.x += anchor.x - 93 * lift;
  edge.y += -anchor.y + 196 * lift;
  edge.z += -43 + 70 * lift;
  // Pad and shadow move together from the margin onto the sealed face.
  const thumbX = 7 + 13 * pinch;
  const thumbY = -15 + slide;
  return { edge, rotation, reach, slide, roll, gap, pinch, thumbX, thumbY, lift, swivel, read, progress };
}
