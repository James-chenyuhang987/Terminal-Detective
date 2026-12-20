import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const landing = read('src/components/game/GameLanding.jsx');
const showcase = read('src/components/game/HomeStyleShowcase.jsx');
const opening = read('src/components/game/OpeningVariantShowcase.jsx');
const app = read('src/App.jsx');
const css = read('src/index.css');

test('homepage directions are four live scene candidates with scene-native investigation entries', () => {
  for (const id of ['desk', 'wall', 'street', 'lab']) assert.match(showcase, new RegExp(`td-home-style-${id}`));
  for (const entry of ['打开案件夹', '解锁档案', '进入现场', '启动案件重建']) assert.match(showcase, new RegExp(entry));
  assert.match(app, /preview === 'home-styles'/);
  assert.doesNotMatch(landing, /td-cinematic-examine|检查信封|EXAMINE LETTER/);
  assert.match(landing, /td-cinematic-character-art/);
  assert.match(landing, /td-cinematic-letter-seal/);
  assert.match(landing, /td-character-arm-right/);
});

test('landing and opening scenes do not depend on the supplied image background', () => {
  assert.doesNotMatch(landing, /landing-rain-office\.png/);
  assert.doesNotMatch(opening, /landing-rain-office\.png/);
  assert.doesNotMatch(css, /landing-rain-office\.png/);
  for (const layer of ['td-cinematic-character', 'td-cinematic-lamp', 'td-cinematic-window-rain', 'td-cinematic-evidence']) assert.match(landing, new RegExp(layer));
  for (const keyframe of ['td-cinematic-walk-in', 'td-cinematic-light-breathe', 'td-cinematic-arm-a']) assert.match(css, new RegExp(`@keyframes ${keyframe}`));
});
