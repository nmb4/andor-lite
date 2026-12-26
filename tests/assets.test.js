import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTE, SPRITE_MAPS } from '../src/sprites.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('Alle Sprites bleiben auf einem validen 16×16-Pixelraster', () => {
  assert.deepEqual(Object.keys(SPRITE_MAPS).sort(), ['ardan', 'brute', 'castle', 'hexer', 'lyra', 'raider', 'shard', 'boss'].sort());
  for (const [name, rows] of Object.entries(SPRITE_MAPS)) {
    assert.equal(rows.length, 16, `${name}: Zeilenanzahl`);
    for (const row of rows) {
      assert.equal(row.length, 16, `${name}: Zeilenbreite`);
      for (const pixel of row) assert.ok(pixel === '.' || Object.hasOwn(PALETTE, pixel), `${name}: ungültiges Pixel ${pixel}`);
    }
  }
});

test('Manifest und PNG-Icons haben die tatsächlichen Größen 192 und 512', () => {
  const manifest = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'), 'utf8'));
  assert.deepEqual(manifest.icons.map(icon => icon.sizes).sort(), ['192x192', '512x512']);
  for (const icon of manifest.icons) {
    const path = join(root, icon.src);
    assert.equal(existsSync(path), true, icon.src);
    const png = readFileSync(path);
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const [width, height] = icon.sizes.split('x').map(Number);
    assert.equal(png.readUInt32BE(16), width, icon.src);
    assert.equal(png.readUInt32BE(20), height, icon.src);
  }
});

test('Alle lokalen Referenzen und Service-Worker-Dateien existieren', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const reference = match[1];
    if (/^(?:https?:|#|data:)/.test(reference)) continue;
    assert.equal(existsSync(join(root, reference)), true, `HTML-Referenz fehlt: ${reference}`);
  }
  const worker = readFileSync(join(root, 'sw.js'), 'utf8');
  const precache = worker.match(/const PRECACHE = \[([\s\S]*?)\];/)[1];
  for (const match of precache.matchAll(/'\.\/([^']*)'/g)) {
    const reference = match[1] || 'index.html';
    assert.equal(existsSync(join(root, reference)), true, `Offline-Datei fehlt: ${reference}`);
  }
});

test('Das Laufzeitsystem bleibt ohne externe Pakete', () => {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(manifest.dependencies, undefined);
  assert.equal(manifest.devDependencies, undefined);
});
