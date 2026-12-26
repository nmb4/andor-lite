import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, moveHero } from '../src/game.js';
import {
  RECOVERY_KEY,
  SAVE_KEY,
  clearSave,
  loadGame,
  parseSave,
  saveGame,
  validateGameState
} from '../src/storage.js';

class MemoryStorage {
  constructor() {
    this.values = new Map();
  }
  getItem(key) {
    return this.values.get(key) ?? null;
  }
  setItem(key, value) {
    this.values.set(key, String(value));
  }
  removeItem(key) {
    this.values.delete(key);
  }
}

function validMidgame() {
  const state = createGame('relaxed');
  state.enemies = [];
  state.heroes[0].x = 5;
  state.heroes[0].y = 6;
  Object.assign(state.shards[0], { state: 'carried', carrier: 'ardan', x: null, y: null });
  return state;
}

test('Valide Spielstände überstehen einen vollständigen Save-Roundtrip', () => {
  for (const state of [createGame(), createGame('relaxed'), validMidgame()]) {
    const parsed = parseSave(JSON.stringify(state));
    assert.deepEqual(parsed.errors, []);
    assert.deepEqual(parsed.state, state);
    assert.equal(validateGameState(parsed.state).valid, true);
  }
});

test('Beschädigtes JSON und fehlerhafte Strukturen werden ohne Absturz abgelehnt', () => {
  for (const value of ['{', 'null', '[]', '"save"', '{"version":3,"terrain":"kaputt"}', '{"version":3,"heroes":null}']) {
    const parsed = parseSave(value);
    assert.equal(parsed.state, null);
    assert.ok(parsed.errors.length > 0);
  }
});

test('Manipulierte Werte und verletzte Invarianten werden verworfen', () => {
  const mutations = [
    ['negative AP', state => { state.heroes[0].ap = -1; }],
    ['zu viele AP', state => { state.heroes[0].ap = 99; }],
    ['doppelte Kristalle', state => { state.shards[1].id = state.shards[0].id; }],
    ['fehlender Kristall', state => { state.shards.pop(); }],
    ['ungültiges Terrain', state => { state.terrain[0][0] = 'lava'; }],
    ['fehlende Terrainzeile', state => { state.terrain.pop(); }],
    ['überlappende Gegner', state => {
      state.enemies[1].x = state.enemies[0].x;
      state.enemies[1].y = state.enemies[0].y;
    }],
    ['Gegner auf Held', state => {
      state.enemies[0].x = state.heroes[0].x;
      state.enemies[0].y = state.heroes[0].y;
    }],
    ['negative Burg-LP', state => { state.castle.hp = -4; }],
    ['falsche Burgwerte', state => { state.castle.maxHp = 999; state.castle.hp = 999; }],
    ['Getragener Kristall mit Position', state => { Object.assign(state.shards[0], { state: 'carried', carrier: 'ardan', x: 2, y: 1 }); }],
    ['Kristall bei totem Träger', state => {
      state.heroes[0].alive = false;
      state.heroes[0].hp = 0;
      state.heroes[0].x = null;
      state.heroes[0].y = null;
      Object.assign(state.shards[0], { state: 'carried', carrier: 'ardan', x: null, y: null });
    }],
    ['doppelte Helden-ID', state => { state.heroes[1].id = 'ardan'; }],
    ['Held außerhalb der Karte', state => { state.heroes[0].x = 99; }],
    ['gefallen mit Position', state => {
      state.heroes[0].alive = false;
      state.heroes[0].hp = 0;
    }],
    ['Sieg ohne Kristalle', state => { state.status = 'won'; state.phase = 'ended'; }],
    ['Endphase im laufenden Spiel', state => { state.phase = 'ended'; }],
    ['Instabile Gegnerphase im Save', state => { state.phase = 'enemies'; }],
    ['Runde außerhalb des Limits', state => { state.round = 9; }],
    ['Statistik passt nicht', state => { state.stats.delivered = 2; }],
    ['zu lange Chronik', state => { state.log = Array.from({ length: 41 }, () => ({ round: 1, text: 'x', type: 'info' })); }],
    ['ungültige Chronikrunde', state => { state.log[0].round = 0; }],
    ['zu langer Chroniktext', state => { state.log[0].text = 'x'.repeat(301); }],
    ['ungültiger Chroniktyp', state => { state.log[0].type = 'script'; }]
  ];
  for (const [name, mutate] of mutations) {
    const state = createGame();
    mutate(state);
    const parsed = parseSave(JSON.stringify(state));
    assert.equal(parsed.state, null, name);
    assert.ok(parsed.errors.length > 0, name);
  }
});

test('Mehr als zwei getragene Kristalle und Heldenstapel außerhalb der Burg werden abgelehnt', () => {
  const carrying = createGame();
  carrying.enemies = [];
  for (const shard of carrying.shards) Object.assign(shard, { state: 'carried', carrier: 'ardan', x: null, y: null });
  assert.equal(parseSave(JSON.stringify(carrying)).state, null);
  const stacked = createGame();
  stacked.enemies = [];
  stacked.heroes[0].x = 4;
  stacked.heroes[0].y = 7;
  stacked.heroes[1].x = 4;
  stacked.heroes[1].y = 7;
  assert.equal(parseSave(JSON.stringify(stacked)).state, null);
  stacked.heroes[0].x = 5;
  stacked.heroes[1].x = 5;
  stacked.heroes[0].y = 7;
  stacked.heroes[1].y = 7;
  assert.equal(parseSave(JSON.stringify(stacked)).state !== null, true);
});

test('Load sichert korrupte Daten als Wiederherstellungskopie und meldet den Vorfall', () => {
  const storage = new MemoryStorage();
  storage.setItem(SAVE_KEY, '{kaputt');
  const loaded = loadGame(storage);
  assert.equal(loaded.state, null);
  assert.match(loaded.warning, /beschädigt/);
  assert.equal(storage.getItem(RECOVERY_KEY), '{kaputt');
  assert.equal(storage.getItem(SAVE_KEY), null);
});

test('Storage-Fehler werden sichtbar statt still zu scheitern', () => {
  const readFailure = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('denied'); },
    removeItem() { throw new Error('denied'); }
  };
  assert.match(loadGame(readFailure).warning, /nicht verfügbar/);
  assert.match(saveGame(readFailure, createGame()).warning, /nicht gespeichert/);
  assert.equal(clearSave(readFailure), false);
  const storage = new MemoryStorage();
  const state = createGame();
  assert.equal(saveGame(storage, state).ok, true);
  assert.equal(loadGame(storage).state.round, state.round);
  state.heroes[0].ap = -10;
  const before = storage.getItem(SAVE_KEY);
  assert.equal(saveGame(storage, state).ok, false);
  assert.equal(storage.getItem(SAVE_KEY), before);
  assert.equal(clearSave(storage), true);
  assert.equal(storage.getItem(SAVE_KEY), null);
});

test('Ein realer Spielzug bleibt nach dem Speichern valide', () => {
  const storage = new MemoryStorage();
  const state = createGame('relaxed');
  state.enemies = [];
  state.heroes[0].x = 5;
  state.heroes[0].y = 5;
  state.activeHero = 0;
  assert.equal(moveHero(state, 'ardan', 5, 6).ok, true);
  assert.equal(saveGame(storage, state).ok, true);
  assert.deepEqual(loadGame(storage).state, state);
});
