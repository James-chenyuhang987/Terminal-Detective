import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group,
  Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';
import { PAPER } from './pickup.js';

// The fold and bureau embossing are drawn at print resolution, so the
// monogram stays legible when the detective lifts the letter towards us.
function stationery(wax, address = '') {
  const canvas = document.createElement('canvas');
  const size = canvas.width = wax ? 256 : 768;
  canvas.height = wax ? 256 : 448;
  const ctx = canvas.getContext('2d');
  const fill = wax ? ctx.createRadialGradient(125, 121, 10, 121, 126, 132)
    : ctx.createLinearGradient(0, 0, size, canvas.height);
  if (wax) {
    fill.addColorStop(0, '#b5301e');
    fill.addColorStop(.64, '#841612');
    fill.addColorStop(.72, '#500c09');
    fill.addColorStop(.79, '#eb7555');
    fill.addColorStop(.88, '#a02211');
    fill.addColorStop(1, '#5f100b');
  } else {
    fill.addColorStop(0, '#d2a36f');
    fill.addColorStop(.45, '#ffe3ad');
    fill.addColorStop(.89, '#fff1cd');
    fill.addColorStop(1, '#deae75');
  }
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, size, canvas.height);
  if (wax) {
    ctx.font = 'bold 100px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e97c4c';
    ctx.fillText('TD', 127, 165);
    ctx.fillStyle = '#65100b';
    ctx.fillText('TD', 127, 158);
  } else {
    ctx.strokeStyle = '#804420aa';
    ctx.lineWidth = 3;
    ctx.stroke(new Path2D('M0 448L349 195M768 448L419 195'));
    ctx.shadowColor = '#321407bb';
    ctx.shadowBlur = 13;
    ctx.shadowOffsetY = 7;
    const flap = new Path2D('M0 0H768V14L402 274Q384 288 366 274L0 14Z');
    ctx.fill(flap);
    ctx.stroke(flap);
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#a4662f';
    ctx.stroke(new Path2D('M0 8L370 265Q384 276 398 265L768 8'));
    ctx.fillStyle = '#6d3c27';
    ctx.textAlign = 'center';
    ctx.font = 'bold 66px "Kaiti SC", STKaiti, KaiTi, Georgia, serif';
    ctx.fillText(address, 384, 109, 328);
  }
  for (let i = 0; i < size * canvas.height * .35; i++) {
    ctx.fillStyle = i % 2 ? '#50241116' : '#fff6cc26';
    ctx.fillRect(Math.random() * size, Math.random() * canvas.height, 1.6, 1.6);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export function poseLetter(group, { edge, rotation }) {
  group.quaternion.copy(rotation);
  group.position.set(PAPER.width / 2, 0, PAPER.thickness / 2).applyQuaternion(rotation).add(edge);
}

// The thumb presses the sealed face. Feather the shadow towards the
// palm and clip it at the edge where the index finger goes underneath.
function handShadow(scale) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, -2);
  ctx.translate(0, -64);
  function shade(x, y, rx, ry, opacity) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    ctx.globalAlpha = opacity;
    const gradient = ctx.createRadialGradient(0, 0, .1, 0, 0, 1);
    gradient.addColorStop(0, '#351604');
    gradient.addColorStop(1, '#41190600');
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  shade(1, -25, 39, 31, .48);
  shade(11, -20, 23, 14, .54);
  shade(20, -14, 13, 10, .96);
  const material = new MeshBasicMaterial({
    map: new CanvasTexture(canvas), transparent: true, depthWrite: false,
  });
  const shadow = new Mesh(new PlaneGeometry(80 * scale, 128 * scale), material);
  shadow.position.set(-PAPER.width / 2 + 40 * scale, 0, PAPER.thickness / 2 + .03);
  return shadow;
}

export function makeLetter(scale) {
  const group = new Group();
  const paper = new MeshBasicMaterial();
  let recipient;
  function addressTo(address) {
    if (recipient === address) return;
    recipient = address;
    paper.map?.dispose();
    paper.map = stationery(false, address);
    paper.needsUpdate = true;
  }
  const edge = new MeshBasicMaterial({ color: 0xa77241 });
  const body = new Mesh(new BoxGeometry(PAPER.width, PAPER.height, PAPER.thickness), [edge, edge, edge, edge, paper, edge]);
  const shadow = handShadow(scale);
  group.add(body, shadow);
  const stamp = new MeshBasicMaterial({ map: stationery(true) });
  const red = new MeshBasicMaterial({ color: 0x70120d });
  const wax = new Mesh(new CylinderGeometry(24, 26, 6, 44), [red, stamp, red]);
  wax.rotation.x = Math.PI / 2;
  wax.rotation.y = Math.PI / 2;
  wax.position.set(0, -7, PAPER.thickness / 2 + 3);
  group.add(wax);

  const windowLight = new Color().setRGB(.48, .58, .72);
  function place(motion, light, focus) {
    paper.color.setScalar(.64 + .31 * light + focus * .14).lerp(windowLight, motion.read);
    stamp.color.setScalar(.57 + light * .5 + focus * .42 - .55 * motion.read);
    shadow.material.opacity = motion.reach ** 4;
    // Shift the texture instead of the plane so the shadow stays clipped
    // at the paper edge while the thumb slides into place.
    shadow.material.map.offset.set((20 - motion.thumbX) / 80, (-14 - motion.thumbY) / 128);
    poseLetter(group, motion);
  }
  return { group, place, addressTo };
}
