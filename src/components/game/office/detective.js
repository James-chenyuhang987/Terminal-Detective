import {
  Bone, BufferGeometry, DoubleSide, Float32BufferAttribute, MathUtils, Quaternion,
  ShaderMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3,
} from 'three';
import { makeGrasp } from './grasp.js';
import { makeHand } from './hand.js';

const { smoothstep, lerp } = MathUtils;

// Cross sections in the original camera's pixel coordinates. A joint drives
// a volume, with a transition between adjoining bones around each joint.
function tailor() {
  const position = [], uv = [], skin = [], weight = [], indices = [];
  function loft(rows, z, depth, horizontal, influences, lining = false) {
    const sides = 32;
    const ring = (at, lo, hi) => {
      const start = position.length / 3;
      const radius = (hi - lo) / 2;
      for (let i = 0; i < sides; i++) {
        const angle = i * 2 * Math.PI / sides;
        const across = lo + radius * (1 + Math.cos(angle));
        const x = horizontal ? at : across;
        const y = horizontal ? across : at;
        position.push(x, -y, z + radius * depth * Math.sin(angle));
        if (lining) uv.push((x - 47) / 1672, 1 - (y - 28) / 941);
        else uv.push(x / 1672, 1 - Math.abs(y > 941 ? 941 - (y - 941) * .45 : y) / 941);
        const [a, b = a, mix = 0] = influences(x, y);
        skin.push(a, b, 0, 0);
        weight.push(1 - mix, mix, 0, 0);
        if (at !== rows[0][0]) {
          const v = start + i, next = start + (i + 1) % sides;
          indices.push(v - sides, v, next, v - sides, next, next - sides);
        }
      }
    };
    ring(...rows[0]);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i];
      const n = Math.ceil((b[0] - a[0]) / 9);
      for (let j = 1; j <= n; j++) {
        ring(lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n), lerp(a[2], b[2], j / n));
      }
    }
  }

  function finish() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(skin, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weight, 4));
    geometry.setIndex(indices);
    return geometry;
  }
  return { loft, finish };
}

export function makeDetective(photo, light) {
  const { loft, finish } = tailor();
  const bones = [];
  function joint(name, parent, x, y, z) {
    const bone = new Bone();
    bone.name = name;
    bone.position.set(x, -y, z);
    if (parent != null) {
      const base = bones[parent];
      base.worldToLocal(bone.position);
      base.add(bone);
    }
    bone.updateWorldMatrix(true, false);
    return bones.push(bone) - 1;
  }
  const root = joint('Hips', null, 452, 865, 0);
  const chest = joint('Spine', root, 477, 615, 0);
  const head = joint('Neck', chest, 588, 187, 4);
  const satchel = joint('Satchel', root, 325, 620, 92);
  const arm = joint('Shoulder', chest, 530, 288, -98);
  const elbow = joint('Elbow', arm, 665, 562, -98);
  const wrist = joint('Wrist', elbow, 837, 661, -73);

  // Coat, upturned collar and satchel.
  loft([
    [121,505,512],[139,487,540],[164,467,557],[187,449,588],[195,400,596],
    [212,367,613],[235,343,623],[258,315,650],[276,305,643],[311,295,632],
    [340,283,654],[377,261,644],[463,246,655],[520,233,665],[552,241,668],
    [595,266,675],[627,292,679],[665,319,680],[696,308,682],[725,275,683],
    [826,232,697],[941,185,702],[1280,156,708],
  ], 2, .66, false, (_, y) => [chest, root, smoothstep(y, 405, 882)]);
  loft([
    [626,230,241],[637,211,253],[649,201,285],[680,183,345],[712,162,377],
    [730,158,382],[754,162,381],[801,144,370],[839,134,353],[850,137,343],
    [875,185,322],[900,259,305],[908,287,295],
  ], 128, .72, false, (_, y) => [root, satchel, smoothstep(y, 625, 739)]);
  // The strap bridges the soft leather bag and the shoulder.
  loft([[201,625,654],[211,609,640],[223,581,632],[244,544,584],[251,546,552]], 91, .22, true, () => [root]);

  // Side profile, including the bridge of the nose, lips and chin.
  loft([
    [-10,646,718],[-6,624,747],[0,611,749],[14,590,765],[32,574,780],
    [52,566,789],[80,560,798],[105,559,801],[122,551,795],[138,551,794],
    [153,548,782],[164,553,764],[171,557,748],[183,568,744],[191,577,743],
    [204,594,742],[210,600,740],[212,605,734],[212.5,606,724],
    [222,610,718],[225,614,715],[227,619,709],[232,625,706],[235,643,700],
    [248,660,692],[253,670,685],[254,674,681],
  ], 60, .86, false, (x, y) => [chest, head, smoothstep(x - y * .57, 454, 523)]);

  // Far arm runs behind the coat. Separate wrist and digits let the hand
  // close round the edge of the paper instead of sliding with the torso.
  loft([
    [500,310,316],[547,295,457],[605,305,622],[636,315,659],[678,331,677],
    [685,336,682],[687,485,682],[706,508,691],[724,515,706],[736,540,711],
    [755,553,725],[766,559,729],[782,572,714],[803,581,694],[811,599,690],
    [838,615,674],[853,630,662],[856,641,651],
  ], -102, .52, true, (x, y) => [arm, elbow, smoothstep(x + y * .43, 851, 975)]);
  // A rolled hem wraps around the wrist. It follows the forearm when
  // the hand tilts away, keeping the end of the mesh inside the coat.
  loft([
    [775,605,654],[803,606,677],[817,608,691],[821,612,691],
    [823,609,694],[828,612,695],[830,619,692],[831,623,687],
  ], -74, 1.04, true, () => [elbow], true);
  const material = new ShaderMaterial({
    uniforms: { ...light, photo: { value: photo } },
    side: DoubleSide,
    vertexShader: `
      #include <skinning_pars_vertex>
      varying vec2 tex;
      varying vec3 world;
      void main() {
        tex = uv;
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        world = (modelMatrix * vec4(transformed, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D photo;
      uniform vec2 lamp;
      uniform float power, sky;
      varying vec2 tex;
      varying vec3 world;
      void main() {
        vec3 color = texture2D(photo, tex).rgb;
        vec3 normal = normalize(cross(dFdx(world), dFdy(world)));
        vec3 toLight = vec3(lamp.x, -lamp.y, 240.) - world;
        float side = max(0., dot(normal, normalize(toLight)));
        float warm = (0.22 + side) * min(1., 520. / length(toLight));
        float edge = 1. - abs(normal.z);
        color *= 1. + (power - 1.) * vec3(.87, .68, .52) * warm;
        color += vec3(.12,.22,.35) * (edge + .13) * sky;
        color += vec3(.042,.024,.009) * warm * edge * power;
        gl_FragColor = vec4(color, 1.);
      }`,
  });
  const mesh = new SkinnedMesh(finish(), material);
  mesh.add(bones[root]);
  mesh.bind(new Skeleton(bones));
  mesh.frustumCulled = false;
  const palm = new Vector3(), shoulder = new Vector3(), jointPoint = new Vector3();
  const grasp = makeGrasp();
  const hand = makeHand(bones[wrist], light, photo);
  const goal = new Vector3(), axis = new Vector3(), pole = new Vector3(), from = new Vector3();
  const rotation = new Quaternion(), parent = new Quaternion(), delta = new Quaternion();
  const handAngle = new Quaternion();

  function pointBone(bone, end, direction) {
    bone.getWorldPosition(from);
    delta.setFromUnitVectors(from.subVectors(end, from).normalize(), direction.normalize());
    bone.getWorldQuaternion(rotation);
    bone.parent.getWorldQuaternion(parent);
    bone.quaternion.copy(parent.invert()).multiply(delta).multiply(rotation);
    bone.updateWorldMatrix(false, true);
  }

  // Two rigid segments and a downward elbow pole solve the wrist in 3D.
  // Keep the wrist's rotation independent of elbow flexion at contact.
  function guideHand({ goal: target, angle }, { reach, lift }, scale) {
    bones[arm].getWorldPosition(shoulder);
    bones[wrist].getWorldPosition(palm);
    bones[wrist].getWorldQuaternion(handAngle);
    goal.copy(palm).lerp(target, reach);
    // Arc outside the short edge before descending, including when
    // idle sway has brought the wrist close to the paper in portrait.
    const arc = scale * reach * (1 - reach);
    goal.x -= 26 * arc;
    goal.y += 68 * arc;
    axis.subVectors(goal, shoulder);
    const a = bones[elbow].position.length() * scale;
    const b = bones[wrist].position.length() * scale;
    const distance = axis.length();
    axis.normalize();
    const along = (a * a - b * b + distance * distance) / (2 * distance);
    bones[elbow].getWorldPosition(jointPoint);
    pole.subVectors(jointPoint, shoulder).addScaledVector(axis, -pole.dot(axis)).normalize();
    pole.lerp(from.set(-.85, -.6, -.12 - .43 * lift * lift), reach);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    pole.multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along))).addScaledVector(axis, along);
    pointBone(bones[arm], jointPoint, pole);
    bones[wrist].getWorldPosition(palm);
    bones[elbow].getWorldPosition(jointPoint);
    pointBone(bones[elbow], palm, axis.subVectors(goal, jointPoint));
    bones[elbow].getWorldQuaternion(parent);
    bones[wrist].quaternion.copy(parent.invert()).multiply(handAngle.slerp(angle, reach));
  }

  function pose(time, approach, inspect, portrait, action) {
    const { reach: grip, lift } = action;
    approach += (1 - approach) * grip;
    const take = grip - lift;
    const breath = Math.sin(time * 1.55);
    const pause = (1 - Math.cos(time * .77)) / 2;
    const glance = Math.pow(.5 + .5 * Math.cos(time * .69), 6) * (1 - inspect);
    const back = (1 - approach) * (portrait ? .28 : .51);
    const lean = inspect * .28 + take * .62;
    const step = Math.sin(approach * Math.PI * 2);
    bones[root].position.x = 452 - 129 * back + 5 * breath + 25 * take;
    bones[root].position.y = -865 + 10 * back - 7 * step * step - 4 * take;
    bones[root].rotation.y = -.09 * back - .018 * pause;
    bones[chest].rotation.z = .122 * back + .026 * pause - .043 * lean;
    bones[chest].rotation.x = -.03 * breath;
    bones[chest].position.y = 250 + 4 * breath;
    bones[head].rotation.set(.013 * breath, -.086 * glance + .08 * back,
      .07 * back + .09 * glance - .058 * lean + .045 * lift + .014 * breath);
    bones[satchel].rotation.z = -.08 * back + .048 * step + .015 * Math.sin(time * 1.55 - .6);
    // The desk is closer in the tall composition. Rest the elbow farther
    // back so the wrist reaches forward to the edge in both layouts.
    const tuck = portrait ? .34 : .215;
    bones[arm].rotation.set(0, .08 * back - .045 * lean, -.47 * back - .11 * pause + .105 * lean + .032 * take - tuck);
    bones[elbow].rotation.set(0, 0, .85 * back + .26 * pause * (1 - lean) - .145 * lean + .19 * lift + tuck + .19);
    bones[wrist].rotation.set(.22, 0, -.24 * back - .13 * pause + .034 * breath + .12 * take + .1 * lift - .23);
    const pinch = grasp(action, mesh.scale.x, time);
    if (grip > 0) guideHand(pinch, action, mesh.scale.x);
    bones[wrist].getWorldPosition(palm);
    hand.pose(pinch.joints);
    return palm;
  }
  return { mesh, pose, fingers: hand.mesh };
}
