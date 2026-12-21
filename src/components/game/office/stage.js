import { MathUtils, Mesh, OrthographicCamera, Points, Scene, TextureLoader, Vector2, Vector3, WebGLRenderer } from 'three';
import { makeDetective } from './detective.js';
import { makeLetter } from './letter.js';
import { DESK, pickup } from './pickup.js';
import { makeRoom, views } from './room.js';

const base = import.meta.env.BASE_URL + 'assets/home/';

// Keep rendering independent of React and the clock. No frame loop while
// a dialog covers the office, the tab is hidden or motion is disabled.
export async function createStage(canvas, portrait) {
  const view = portrait ? views.tall : views.wide;
  const loader = new TextureLoader();
  const [room, photo] = await Promise.all([
    loader.loadAsync(base + (portrait ? 'rain-bureau-portrait.webp' : 'rain-bureau.webp')),
    loader.loadAsync(base + 'letter-in-the-rain.webp'),
  ]);
  if (!canvas.isConnected) return null;
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!context) throw new Error('WebGL unavailable');
  const renderer = new WebGLRenderer({ canvas, context });
  const camera = new OrthographicCamera(0, view.width, 0, -view.height, 1, 2400);
  camera.position.z = 1000;
  const scene = new Scene();
  const lights = {
    lamp: { value: new Vector2(...view.lamp) }, seal: { value: new Vector2(...view.seal) },
    paperAt: { value: new Vector2() }, paperAxis: { value: new Vector2() }, roll: { value: 0 },
    wrist: { value: new Vector2() }, t: { value: 0 }, power: { value: 1 },
    sky: { value: 0 }, focus: { value: 0 }, lift: { value: 0 },
  };
  makeRoom(scene, room, view, lights);
  const detective = makeDetective(photo, lights);
  if (portrait) detective.mesh.scale.setScalar(.86);
  detective.mesh.position.set(view.actor[0], -view.actor[1], 0);
  const letter = makeLetter(detective.mesh.scale.x);
  scene.add(detective.mesh, letter.group);

  // Project the moving letter down the lamp ray onto the desktop.
  const normal = new Vector3(0, 0, 1).applyQuaternion(DESK);
  const wood = pickup(lights.seal.value, 0).edge.dot(normal);
  const ray = new Vector3();

  let motion = false, focus = false, disposed = false;
  let openingMs = 0, progress = 0;
  let time = 0, last = 0, started = 0, frame = 0;
  function draw(now) {
    if (motion) frame = requestAnimationFrame(draw);
    if (last && now - last < 1000 / (openingMs || progress > 0 ? 64 : 36)) return;
    const dt = last ? Math.min((now - last) / 1000, .25) : 0;
    time += dt;
    last = now;
    const approach = MathUtils.smoothstep(time, 0, 2.35);
    if (openingMs) progress = MathUtils.clamp((now - started) / openingMs, 0, 1);
    else if (motion) progress = Math.max(0, progress - dt / 1.26);
    const action = pickup(lights.seal.value, progress);
    const interest = MathUtils.damp(lights.focus.value, Number(focus || progress > 0), 6, dt);
    const passing = (time + 4) % 12.4;
    lights.t.value = time;
    lights.focus.value = interest;
    lights.lift.value = action.lift;
    lights.sky.value = .063 + .05 * Math.sin(time * 1.61)
      + .34 * Math.exp(-((passing - 2.3) ** 2) / .27);
    lights.power.value = .95 + .105 * Math.sin(time * 1.43) + .056 * Math.sin(time * 3.74)
      + .018 * Math.cos(time * 8.1) + .17 * interest - .33 * (1 - approach);
    letter.place(action, lights.power.value, interest);
    const paper = letter.group.position;
    ray.set(view.lamp[0], -view.lamp[1], 240).sub(paper);
    ray.multiplyScalar((paper.dot(normal) - wood) / ray.dot(normal));
    lights.paperAt.value.set(paper.x - ray.x, ray.y - paper.y);
    lights.paperAxis.value.set(Math.cos(action.swivel), Math.sin(action.swivel));
    lights.roll.value = action.roll;
    const hand = detective.pose(time, approach, interest, portrait, action);
    lights.wrist.value.set(hand.x, -hand.y);
    renderer.render(scene, camera);
  }
  function resize() {
    const dpr = Math.min(1.75, window.devicePixelRatio || 1);
    const scale = Math.min(1.18, dpr * canvas.clientWidth / view.width);
    renderer.setSize(Math.round(view.width * scale), Math.round(view.height * scale), false);
    last = 0;
    if (!motion) draw(performance.now());
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    update(options) {
      if (disposed) return;
      focus = options.focus;
      letter.addressTo(options.address);
      if (options.openingMs && !openingMs) started = performance.now() - progress * options.openingMs;
      if (openingMs && !options.openingMs) {
        progress = 1;
        time = Math.max(time, 2.35);
      }
      openingMs = options.openingMs;
      if (options.reduced) {
        time = 2.6;
        progress = 0;
        lights.focus.value = 0;
      }
      cancelAnimationFrame(frame);
      last = 0;
      motion = options.play;
      draw(performance.now());
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      const materials = new Set();
      scene.traverse(object => {
        if (!(object instanceof Mesh || object instanceof Points)) return;
        object.geometry.dispose();
        for (const m of [object.material].flat()) materials.add(m);
      });
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
      room.dispose();
      photo.dispose();
      detective.mesh.skeleton.dispose();
      renderer.dispose();
    },
  };
}
