import { Mesh, ShaderMaterial } from 'three';
import { handToCuff } from './grasp.js';
import { handModel } from './handModel.js';

export function makeHand(wrist, light, photo) {
  const { geometry, pose } = handModel();
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { ...light, photo: { value: photo } },
    vertexShader: `
      attribute vec4 detail;
      varying vec2 tex;
      varying vec4 finish;
      varying vec3 world, surface;
      void main() {
        tex = uv;
        finish = detail;
        surface = mat3(modelMatrix) * normal;
        world = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      varying vec2 tex;
      varying vec4 finish;
      varying vec3 world, surface;
      uniform sampler2D photo;
      uniform vec2 lamp;
      uniform float power, sky, lift;
      void main() {
        vec3 n = normalize(surface);
        vec3 l = normalize(vec3(lamp.x, -lamp.y, 18.) - world);
        float diffuse = max(0., (dot(n, l) + .28) / 1.28);
        float edge = max(0., dot(n, normalize(vec3(-.35,.81,-.6))));
        float spec = max(0., dot(n, normalize(l + vec3(0.,0.,1.))));
        float rim = pow(1. - max(0., n.z), 3.);
        float nail = length(vec2(finish.y * 1.46, (finish.z + .05) * 1.33));
        float plate = (1. - smoothstep(.83, 1.07, nail)) * smoothstep(.42,.63,finish.w);
        vec3 pigment = texture2D(photo, tex).rgb;
        vec3 skin = mix(vec3(.85,.48,.25), pigment, .58);
        skin *= vec3(.29,.28,.31) + vec3(.82,.93,1.02) * diffuse * power;
        skin += vec3(.11,.17,.26) * (edge + .32 * rim) * (1. + sky);
        skin += vec3(.1,.093,.089) * pow(spec, 18.);
        // Fold lines over the two joints, and a satin nail with a pale rim.
        float knuckle = min(abs(finish.z + 2.2), abs(finish.z + 4.4));
        skin *= 1. - .107 * (1. - smoothstep(.02, .16, knuckle)) * max(0., finish.w);
        skin = mix(skin, skin * vec3(.84,.8,.83) + vec3(.105,.078,.079), plate);
        skin += plate * (.12 * pow(spec, 36.) + .068 * smoothstep(.36,.65,finish.z));
        // Warm reflected light from the paper reaches the underside of
        // the fingers when the hand turns out of the direct lamp beam.
        skin += vec3(.13,.073,.043) * lift * (1. - diffuse) * max(0., 1. - n.y);
        skin *= finish.x;
        gl_FragColor = vec4(skin, 1.);
      }`,
  }));
  mesh.name = 'Detective left hand';
  mesh.quaternion.copy(handToCuff);
  mesh.frustumCulled = false;
  wrist.add(mesh);
  return { mesh, pose };
}
