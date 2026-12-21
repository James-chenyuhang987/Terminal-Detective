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
});

test('the office uses clean scene art and keeps the envelope and motion layers together', () => {
  const office = read('src/components/game/gameLanding.css');
  assert.doesNotMatch(landing + opening + css + office, /landing-rain-office\.png/);
  assert.doesNotMatch(landing, /LandingDetectiveModel|td-cinematic-character-art/);
  const stage = read('src/components/game/office/stage.js');
  const canvas = read('src/components/game/office/OfficeStage.jsx');
  assert.match(stage, /WebGLRenderer/);
  assert.match(stage, /requestAnimationFrame/);
  for (const layer of ['td-office-letter', 'td-office-canvas', 'td-office-seal']) {
    assert.ok((landing + canvas).includes(layer));
    assert.ok(office.includes('.' + layer));
  }
  assert.match(office, /data-motion-reduced="true"[^{]+\{\s*animation: none;/);
  assert.match(office, /data-motion-paused="true"[^{]+\{ animation-play-state: paused;/);
  assert.match(app, /preview === 'landing'/);
  const paper = read('src/components/game/theater/officePaper.css');
  const assets = new Set([...(stage + office + paper).matchAll(/'([^']+?\.webp)'/g)]
    .map(([, url]) => url.split('/').pop()));
  assert.ok(assets.has('rain-bureau.webp') && assets.has('rain-bureau-portrait.webp'));
  assert.ok(assets.has('neon-blood-photos.webp'));
  assert.ok(assets.has('title-zh.webp') && assets.has('title-en.webp'));
  for (const asset of assets) {
    const data = readFileSync(new URL('../public/assets/home/' + asset, import.meta.url));
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
  }
});
