import { BufferAttribute, BufferGeometry, DynamicDrawUsage, MathUtils, Vector3 } from 'three';

const { lerp } = MathUtils;
const up = new Vector3(0, 0, 1);
const arc = Array.from({ length: 16 }, (_, i) => {
  const a = (i - 6) * Math.PI / 8;
  return [Math.cos(a), Math.sin(a)];
});

// The end of the palm and the side of the thenar eminence are open grids.
// Each digit shares its first loop with the palm, including the webbing.
function border(width, at) {
  const ids = [];
  for (let i = 0; i < width; i++) ids.push(at(i, 0));
  for (let i = 0; i < 4; i++) ids.push(at(width, i));
  for (let i = width; i > 0; i--) ids.push(at(i, 4));
  for (let i = 4; i > 0; i--) ids.push(at(0, i));
  return ids;
}

// One Catmull-Clark pass. Cache connectivity so only positions and normals
// need to be evaluated for a new pose, even on the mobile layout.
function subdivide(vertices, faces, region, detail, texels) {
  const links = vertices.map(() => []);
  const around = vertices.map(() => []);
  const edges = [], lookup = new Map();
  const indices = [];
  const firstEdge = vertices.length + faces.length;
  faces.forEach((face, i) => {
    const centre = vertices.length + i;
    const sides = face.map((a, k) => {
      const b = face[(k + 1) % face.length];
      const key = Math.min(a, b) * vertices.length + Math.max(a, b);
      around[a].push(centre);
      if (!lookup.has(key)) {
        links[a].push(b);
        links[b].push(a);
        lookup.set(key, edges.length);
        edges.push([a, b]);
      }
      const index = lookup.get(key);
      edges[index].push(centre);
      return firstEdge + index;
    });
    face.forEach((v, j) => {
      const prev = sides[(j + face.length - 1) % face.length];
      indices.push(v, sides[j], centre, v, centre, prev);
    });
  });

  const count = firstEdge + edges.length;
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setIndex(indices);

  // Attributes stay attached to the surface, never to the screen projection.
  const skin = new Float32Array(count * 4);
  skin.set(detail);
  const uv = new Float32Array(count * 2);
  uv.set(texels);
  const digit = new Int8Array(count);
  digit.set(region);
  const interpolate = (k, ids) => {
    digit[k] = digit[ids[0]];
    for (const id of ids) {
      uv[2 * k] += uv[2 * id] / ids.length;
      uv[2 * k + 1] += uv[2 * id + 1] / ids.length;
      if (digit[k] !== digit[id]) digit[k] = 0;
      for (let j = 0; j < 4; j++) skin[k * 4 + j] += skin[id * 4 + j] / ids.length;
    }
  };
  faces.forEach((f, i) => interpolate(vertices.length + i, f));
  edges.forEach(([a, b], i) => interpolate(firstEdge + i, [a, b]));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setAttribute('detail', new BufferAttribute(skin, 4));
  geometry.userData.part = digit;

  const result = Array.from({ length: count }, () => new Vector3());
  function update() {
    for (let i = 0; i < faces.length; i++) {
      const v = result[vertices.length + i].set(0, 0, 0);
      for (const id of faces[i]) v.add(vertices[id]);
      v.multiplyScalar(1 / faces[i].length);
    }
    for (let i = 0; i < edges.length; i++) {
      const [a, b, f, g] = edges[i];
      result[firstEdge + i].addVectors(vertices[a], vertices[b]).add(result[f]).add(result[g]).multiplyScalar(.25);
    }
    for (let i = 0; i < vertices.length; i++) {
      const n = links[i].length;
      const v = result[i].copy(vertices[i]).multiplyScalar((n - 2) * n);
      for (let j = 0; j < n; j++) v.add(vertices[links[i][j]]).add(result[around[i][j]]);
      v.multiplyScalar(1 / (n * n));
    }
    for (let i = 0; i < count; i++) {
      const v = result[i];
      position.setXYZ(i, v.x, v.y, v.z);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  return { geometry, update };
}

export function handModel() {
  const vertices = [], faces = [], region = [], detail = [], texels = [];
  function point(p, part, ao, x, y, u = 2, v = -3, facing = 0) {
    texels.push(x / 1672, 1 - y / 941);
    detail.push(ao, u, v, facing);
    region.push(part);
    return vertices.push(p) - 1;
  }
  function bridge(a, b, skipSide = false) {
    const n = skipSide ? a.length - 4 : a.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % a.length;
      faces.push([a[i], a[j], b[j], b[i]]);
    }
  }

  // Wrist, carpal arch, mound of the thumb and the staggered MCP row.
  // x, radial and ulnar borders, lower and upper surfaces, occlusion
  const sections = [
    [-32,-18,18,-15,15,.1], [-19,-24,24,-19,19,.36], [-4,-27,27,-20,21,.68],
    [11,-27,27,-21,20,.89], [23,-31,31,-23,19,.95], [34,-34,35,-24,19,.94],
    [46,-35,39,-24,19,1], [57,-33,42,-21,18,1], [65,-34,44,-18,17,1],
    [76,-35,44,-13,13,.97],
  ];
  // The shared web ends proximal to the next finger's first ring, even
  // when the shorter little finger curls in towards the palm.
  const knuckles = [73, 79, 81, 69, 57];
  const grids = sections.map(([x, left, right, bottom, top, ao], row) => {
    const grid = new Map();
    const at = (u, v) => {
      if (u === 0 && v > 0 && v < 4 && row > 3 && row < 7) return -1;
      const key = u * 5 + v;
      if (!grid.has(key)) {
        const t = u / 16, s = v / 4;
        const fan = MathUtils.smoothstep(x, 35, 76);
        const column = Math.min(3, Math.floor(u / 4));
        const tip = lerp(knuckles[column], knuckles[column + 1], u / 4 - column);
        const bulge = Math.sin(t * Math.PI * 4) ** 2;
        const inset = (1 - (2 * s - 1) ** 2) * (1 - fan * .75);
        const taper = Math.pow(Math.abs(2 * t - 1), 3);
        const px = x + (tip - 76) * fan + fan * (1 - bulge) * 2;
        const py = lerp(left, right, t) + (2 * t - 1) * (inset * 4 - 1.8 * taper);
        const pz = lerp(bottom, top, s) * (1 - .32 * taper) +
          fan * ((bulge - .5) * (s * 4 - 1.2) - 5 * t * t + 1.5);
        // Follow the tendons and knuckle highlights in the coat's source
        // texture. Keep the UVs inside the skin at both sides of the wrist.
        const along = MathUtils.smoothstep(x, -18, 76);
        const tx = 837 + 87 * along;
        const ty = 650 + 11 * along + (1 - .64 * t - .36 * s) * (28 + 4 * along);
        grid.set(key, point(new Vector3(px, py, pz), 0, ao * (.88 + s * .12 + bulge * .04), tx, ty));
      }
      return grid.get(key);
    };
    if (row === 0) {
      for (let u = 0; u < 16; u++) for (let v = 0; v < 4; v++) {
        faces.push([at(u,v), at(u,v+1), at(u+1,v+1), at(u+1,v)]);
      }
    }
    return at;
  });
  const palm = grids.map(at => border(16, at));
  for (let i = 1; i < palm.length; i++) bridge(palm[i - 1], palm[i], i >= 4 && i <= 7);
  const roots = [border(4, (u, v) => grids[3 + u](0, v))];
  for (let i = 0; i < 4; i++) roots.push(border(4, (u, v) => grids[grids.length - 1](i * 4 + u, v)));

  // Profile in fractions of each phalanx. Paired loops describe knuckle
  // ridges and flexion creases. The terminal oval flattens toward the nail.
  const profile = [
    [.36,1.21,.91],[.61,1.12,.98],[.79,1.07,.99],[1,1.13,.91],[1.16,1.05,.96],
    [1.51,.99,1],[1.82,.96,1],[2,1,.92],[2.19,.94,.96],[2.5,.95,1],
    [2.78,.99,1],[3,1,1],
  ];
  const radii = [10,8,8,7.4,6.4];
  const pads = [.24,.48,.68,.84,.95];
  const rings = [...profile, ...pads.map(d => [3 + d, Math.sqrt(1 - d * d), 1])];
  // UV centre lines of the thumb, near finger and far fingers in the
  // original photograph. The texture bends with the phalanges.
  const paths = [
    [[875,687],[902,710],[922,723],[935,739],[938,743]],
    [[925,677],[971,700],[989,723],[1000,736],[1002,738]],
    [[929,670],[976,685],[994,706],[1003,719],[1006,721]],
  ];
  const fingers = roots.map((root, part) => {
    let last = root;
    const loops = rings.map(([t, radius, ao]) => {
      const path = paths[Math.min(part, 2)];
      const j = Math.floor(t);
      const x = lerp(path[j][0], path[j + 1][0], t - j);
      const y = lerp(path[j][1], path[j + 1][1], t - j);
      const loop = arc.map(([u, v]) => {
        const nail = part === 0 ? -u : v;
        const across = part === 0 ? v : u;
        const tone = ao * (.91 + .09 * v) * (part <= 1 ? 1 : .94);
        return point(new Vector3(), part + 1, tone, x + 2 * v * radius, y - 4 * v * radius,
          across * radius, (t - 3) * (t < 3 ? 2.2 : 1), nail);
      });
      bridge(last, loop);
      last = loop;
      return loop;
    });
    faces.push(last);
    return loops;
  });
  const { geometry, update } = subdivide(vertices, faces, region, detail, texels);
  const dir = new Vector3(), side = new Vector3(), dorsal = new Vector3(), centre = new Vector3();
  const hinge = new Vector3();
  const axes = [new Vector3(), new Vector3(), new Vector3()];
  function pose(joints) {
    for (let i = 0; i < 5; i++) {
      const bones = joints[i], r = radii[i];
      for (let k = 0; k < 3; k++) axes[k].subVectors(bones[k + 1], bones[k]).normalize();
      // The knuckles fan out, then flex in individual planes. Use the
      // actual hinge axis for every section, even beyond a right angle.
      if (i !== 0) hinge.crossVectors(axes[0], axes[1]).normalize();
      for (let j = 0; j < rings.length; j++) {
        const [t, width] = rings[j];
        const k = Math.min(2, Math.floor(t));
        if (t <= 3) centre.lerpVectors(bones[k], bones[k + 1], t - k);
        else centre.copy(bones[3]).addScaledVector(axes[2], (t - 3) * r);
        if (i === 0 && t < 1) {
          // The first metacarpal is embedded in the thenar mound. Form
          // the exposed part from the side of the palm to the MCP joint.
          centre.set(34, -34, -4).lerp(bones[1], t);
          centre.y -= (1.8 + 4 * MathUtils.smoothstep(bones[1].x, 60, 80)) * Math.sin(t * Math.PI);
        }
        dir.copy(axes[k]);
        const joint = Math.round(t);
        if (joint === 1 || joint === 2) {
          // Spread rotation over the broader base of the thumb to keep
          // the skin on the inside of the joint from folding into itself.
          const blend = i === 0 && joint === 1 ? .5 : .3;
          dir.copy(axes[joint - 1]).lerp(axes[joint], MathUtils.smoothstep(t, joint - blend, joint + blend)).normalize();
        }
        if (i === 0 && t < 1) {
          dir.y -= 1.6 * (1 - t);
          dir.normalize();
        }
        if (i === 0) side.crossVectors(up, dir).normalize();
        else side.copy(hinge);
        dorsal.crossVectors(dir, side);
        for (let s = 0; s < arc.length; s++) {
          const [u, v] = arc[s];
          const p = vertices[fingers[i][j][s]];
          const mound = i === 0 ? 1 - MathUtils.smoothstep(t, .3, 1.15) : 0;
          const thickness = (t < 2.5 ? .98 : 1) + .28 * mound;
          p.copy(centre).addScaledVector(side, u * r * width * (1 + .3 * mound))
            .addScaledVector(dorsal, v * r * width * thickness);
        }
      }
    }
    update();
  }
  return { geometry, pose };
}
