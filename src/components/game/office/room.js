import {
  BufferGeometry, Float32BufferAttribute, Mesh, Points, ShaderMaterial,
  Shape, ShapeGeometry, DoubleSide, Vector2,
} from 'three';

export const views = {
  wide: {
    width: 1672, height: 941, lamp: [1308, 503], seal: [1087, 762], scanner: [1498, 610],
    actor: [0, 0], window: [[394,0],[875,0],[875,530],[480,530],[480,465],[394,465]],
    pane: [[934,144],[1223,163],[1223,224],[1122,328],[1110,468],[934,460]],
    desk: [[688,753],[1318,704],[1672,702],[1672,941],[688,941]],
  },
  tall: {
    width: 959, height: 1640, lamp: [748, 991], seal: [606, 1270], scanner: [819, 1080],
    actor: [-286, 610], window: [[111,472],[433,511],[433,989],[253,989],[253,938],[191,938],[191,777],[111,777]],
    pane: [[482,608],[718,622],[718,750],[616,839],[601,955],[482,944]],
    desk: [[150,1225],[755,1200],[959,1214],[959,1640],[150,1640]],
  },
};

// All surfaces share a camera projection. Glass is behind the furniture,
// so rain, headlamps and reflections are occluded by the moving figure.
const vertexShader = `
  varying vec2 p;
  void main(){
    p = vec2(position.x, -position.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

const fragmentShader = `
  varying vec2 p;
  uniform sampler2D room;
  uniform vec2 resolution, lamp, scanner, seal, wrist, paperAt, paperAxis;
  uniform float t, power, sky, focus, lift, roll;
  float spot(vec2 offset, vec2 radii) {
    vec2 d = offset / radii;
    return exp(-dot(d,d));
  }
  float hash(vec2 p) { return fract(sin(dot(p,vec2(87.3,191.1)))*4375.5453); }
  vec2 rain(vec2 at, float speed) {
    vec2 cell = at / vec2(12.,101.);
    float seed = hash(vec2(floor(cell.x), 1.));
    float phase = t * speed * (.4 + .7 * seed);
    cell.y -= phase + .095 * sin(phase * 6. + seed * 21.);
    cell.y += seed * 7.;
    float n = hash(floor(cell));
    vec2 d = (fract(cell) - vec2(.15 + n * .7,.5)) * vec2(12.,101.);
    d.x += .44 * sin(.09 * at.y + 42. * seed);
    float head = spot(d, vec2(1.24, 2. + n * 3.));
    float tail = spot(d + vec2(0., 10.), vec2(.63, 7. + n * 10.));
    return d * (head + .26 * tail) * smoothstep(.19, .69, n);
  }
  void main() {
    vec2 uv = vec2(p.x, resolution.y - p.y) / resolution;
    vec2 rel = p - lamp;
    vec3 color = texture2D(room, uv).rgb;
    #ifdef RAIN
      vec2 drip = rain(p, 3.8) + rain(p * 1.47 + 21., 1.2);
      color = texture2D(room, uv + drip * .00085).rgb + vec3(.13,.18,.28)*abs(drip.y)*.23;
      vec2 passing = vec2(mod(t * 210., 1690.) - 1260. - rel.x, rel.y + 122.);
      float headlights = spot(passing,vec2(30.,18.)) + spot(passing - vec2(51.,0.),vec2(26.,16.));
      color += headlights * vec3(.34,.22,.13);
      color += spot(passing + vec2(22., 0.), vec2(119.,52.)) * vec3(.072,.13,.19);
      color += (vec3(.25,.34,.46) + color) * sky;
    #else
      float glow = spot(rel,vec2(292.,234.));
      float falloff = spot(rel - vec2(-90.,165.),vec2(398.,315.));
      color *= 1. + (power - 1.) * falloff * .94;
      color += vec3(.44,.22,.069) * glow * (power - .91);
      color += sky * vec3(.09,.14,.19) * (1. - glow);
      vec2 scan = p - scanner;
      color += vec3(.08,.65,.69)*spot(scan,vec2(23.,28.))*spot(vec2(0.,scan.y+33.-mod(t*25.,70.)),vec2(1.,2.));
      #ifdef DESK
        vec2 corner = p - seal;
        // The lamp is to the right: both shadows travel left and soften as
        // the letter and hand move away from the surface of the desk.
        vec2 shadow = p - paperAt;
        // Undo desk perspective before rotating into the moving paper frame.
        vec2 desk = mat2(.992, .215, 1.026, -2.616) * shadow;
        vec2 local = vec2(dot(desk, paperAxis), dot(desk, vec2(-paperAxis.y, paperAxis.x)));
        float blur = 6. + 15. * roll * clamp(.5 - local.x / 230., 0., 1.) + 74. * lift;
        vec2 margin = abs(local) - vec2(117., 68.5);
        float contact = 1. - smoothstep(-blur, blur, max(margin.x, margin.y));
        float ambient = spot(local, vec2(148., 95.) + lift * 40.);
        color *= 1. - (.54 * contact + .52 * ambient) * (1. - .85 * lift);
        float height = clamp((seal.y-wrist.y-52.) / 105., 0., 1.);
        vec2 hand = p - vec2(wrist.x + 74.-height*97.,seal.y-3.);
        color *= 1. - (.62 - .41 * height) * spot(hand, vec2(117.,15. + height*18.));
        color += (.2*focus+.14*(power-1.)) * vec3(.94,.56,.21)*spot(corner,vec2(191.,47.));
      #endif
    #endif
    gl_FragColor = vec4(color, 1.);
  }`;

export function makeRoom(scene, photo, view, lights) {
  const { width, height } = view;
  const uniforms = {
    ...lights, room: { value: photo }, resolution: { value: new Vector2(width, height) },
    scanner: { value: new Vector2(...view.scanner) },
  };
  const surface = (vertices, z, defines) => {
    const shape = new Shape(vertices.map(([x, y]) => new Vector2(x, -y)));
    const geometry = new ShapeGeometry(shape);
    const mesh = new Mesh(geometry, new ShaderMaterial({
      uniforms, defines, vertexShader, fragmentShader, side: DoubleSide,
    }));
    mesh.position.z = z;
    scene.add(mesh);
  };
  surface([[0,0],[width,0],[width,height],[0,height]], -700, {});
  surface(view.window, -680, { RAIN: 1 });
  surface(view.pane, -680, { RAIN: 1 });
  surface(view.desk, -302, { DESK: 1 });

  // Specks of dust pass through the light cone at different depths.
  const dust = new BufferGeometry();
  const points = [];
  for (let i = 0; i < 85; i++) {
    points.push(view.lamp[0] - 260 + Math.random() * 400,
      -view.lamp[1] - Math.random() * 226, -410 + Math.random() * 445);
  }
  dust.setAttribute('position', new Float32BufferAttribute(points, 3));
  scene.add(new Points(dust, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: `
      uniform float t, power;
      uniform vec2 lamp;
      varying float alpha;
      void main() {
        vec3 v = position;
        float seed = position.x;
        v.x += 18. * sin(seed + t * .41);
        v.y += 27. * cos(seed * .4 + t * .36);
        vec2 d = (v.xy - vec2(lamp.x-50., -lamp.y-117.))/vec2(125.,78.);
        alpha = power * .6 * exp(-dot(d,d));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(v, 1.);
        gl_PointSize = 1.7 + .8 * sin(t + seed);
      }`,
    fragmentShader: `
      varying float alpha;
      void main() {
        gl_FragColor = vec4(1.,.81,.54, alpha * (1. - smoothstep(.1,.5,length(gl_PointCoord-.5))));
      }`,
  })));
}
