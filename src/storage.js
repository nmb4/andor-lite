import {
  AP_PER_ROUND,
  CARRY_LIMIT,
  COLS,
  DIFFICULTIES,
  ENEMY_TYPES,
  HERO_TYPES,
  ROWS,
  SAVE_VERSION,
  TERRAIN,
  createTerrain,
  inBounds,
  isPassable,
  key,
  terrainAt
} from './game.js';

export const SAVE_KEY = 'andor-lite.save.v3';
export const RECOVERY_KEY = 'andor-lite.recovered-save';

function validPosition(value, allowNull = false) {
  if (allowNull && value.x === null && value.y === null) return true;
  return inBounds(value.x, value.y);
}

export function validateGameState(state) {
  const errors = [];
  const check = (condition, message) => {
    if (!condition) errors.push(message);
  };
  if (!state || typeof state !== 'object' || Array.isArray(state)) return { valid: false, errors: ['Spielstand ist kein Objekt.'] };
  check(state.version === SAVE_VERSION, 'Versionskonflikt');
  check(['playing', 'won', 'lost'].includes(state.status), 'Ungültiger Spielstatus');
  check(['heroes', 'enemies', 'ended'].includes(state.phase), 'Ungültige Phase');
  check(Object.hasOwn(DIFFICULTIES, state.difficulty), 'Ungültiger Schwierigkeitsgrad');
  check(Number.isInteger(state.round) && state.round >= 1 && state.round <= 8, 'Ungültige Runde');
  check(state.maxRounds === 8, 'Ungültiges Rundenlimit');
  check(Number.isInteger(state.activeHero) && state.activeHero >= 0 && state.activeHero <= 1, 'Ungültiger aktiver Held');
  check(JSON.stringify(state.terrain) === JSON.stringify(createTerrain()), 'Terrain wurde verändert');
  if (!state.castle || !validPosition(state.castle) || state.castle.x !== 5 || state.castle.y !== 7) {
    errors.push('Ungültige Burgposition');
  } else {
    check(Number.isInteger(state.castle.maxHp) && state.castle.maxHp > 0, 'Ungültige Burg-LP');
    check(Number.isInteger(state.castle.hp) && state.castle.hp >= 0 && state.castle.hp <= state.castle.maxHp, 'Burg-LP außerhalb des Bereichs');
    check(state.castle.maxHp === DIFFICULTIES[state.difficulty]?.castleHp, 'Burgwerte passen nicht zum Schwierigkeitsgrad');
  }
  check(Array.isArray(state.heroes) && state.heroes.length === 2, 'Es müssen zwei Helden vorhanden sein');
  if (Array.isArray(state.heroes)) {
    const ids = new Set();
    for (const hero of state.heroes) {
      check(hero && typeof hero === 'object', 'Ungültiger Held');
      if (!hero || typeof hero !== 'object') continue;
      check(!ids.has(hero.id), 'Doppelte Helden-ID');
      ids.add(hero.id);
      check(Object.hasOwn(HERO_TYPES, hero.id) && hero.type === hero.id, 'Unbekannter Held');
      check(typeof hero.alive === 'boolean', 'Ungültiger Heldenstatus');
      check(validPosition(hero, true), 'Ungültige Heldenposition');
      check(hero.alive ? hero.x !== null : hero.x === null && hero.y === null, 'Position passt nicht zum Heldenstatus');
      if (hero.x !== null && inBounds(hero.x, hero.y)) {
        check(isPassable(terrainAt(state, hero.x, hero.y)), 'Held auf unpassierbarem Terrain');
      }
      check(Number.isInteger(hero.maxHp) && hero.maxHp === HERO_TYPES[hero.type]?.maxHp, 'Ungültige maximale Helden-LP');
      check(Number.isInteger(hero.hp) && hero.hp >= 0 && hero.hp <= hero.maxHp, 'Helden-LP außerhalb des Bereichs');
      check(hero.alive ? hero.hp > 0 : hero.hp === 0, 'LP passen nicht zum Heldenstatus');
      check(Number.isInteger(hero.ap) && hero.ap >= 0 && hero.ap <= AP_PER_ROUND, 'Ungültige AP');
      check(typeof hero.specialUsed === 'boolean', 'Ungültiger Fähigkeitsstatus');
    }
    const living = state.heroes.filter(hero => hero?.alive);
    for (let first = 0; first < living.length; first += 1) {
      for (let second = first + 1; second < living.length; second += 1) {
        const a = living[first];
        const b = living[second];
        if (a.x === b.x && a.y === b.y) check(terrainAt(state, a.x, a.y) === TERRAIN.CASTLE, 'Helden überlagern sich außerhalb der Burg');
      }
    }
    check(living.some(hero => hero.id === state.heroes[state.activeHero]?.id) || state.status !== 'playing', 'Aktiver Held ist nicht spielbar');
  }
  check(Array.isArray(state.shards) && state.shards.length === 3, 'Es müssen drei Kristalle vorhanden sein');
  if (Array.isArray(state.shards)) {
    const ids = new Set();
    const carryCounts = new Map();
    for (const shard of state.shards) {
      check(shard && typeof shard === 'object', 'Ungültiger Kristall');
      if (!shard || typeof shard !== 'object') continue;
      check(!ids.has(shard.id), 'Doppelte Kristall-ID');
      ids.add(shard.id);
      check(['shard-west', 'shard-east', 'shard-crown'].includes(shard.id), 'Unbekannte Kristall-ID');
      check(['field', 'carried', 'delivered'].includes(shard.state), 'Ungültiger Kristallstatus');
      if (shard.state === 'field') {
        check(shard.carrier === null && validPosition(shard), 'Ungültiger liegender Kristall');
        if (validPosition(shard)) check(isPassable(terrainAt(state, shard.x, shard.y)), 'Kristall auf unpassierbarem Terrain');
      } else if (shard.state === 'carried') {
        check(shard.x === null && shard.y === null, 'Getragener Kristall hat eine Feldposition');
        const carrier = state.heroes?.find(hero => hero.id === shard.carrier);
        check(carrier?.alive === true, 'Ungültiger Kristallträger');
        carryCounts.set(shard.carrier, (carryCounts.get(shard.carrier) || 0) + 1);
      } else {
        check(shard.carrier === null && shard.x === null && shard.y === null, 'Ungültiger abgelieferter Kristall');
      }
    }
    check(ids.size === 3, 'Kristalle fehlen oder sind doppelte');
    for (const count of carryCounts.values()) check(count <= CARRY_LIMIT, 'Ein Held trägt zu viele Kristalle');
    const delivered = state.shards.filter(shard => shard.state === 'delivered').length;
    check(state.status === 'won' ? delivered === 3 : delivered < 3, 'Sieg und Kristallzahl widersprechen sich');
  }
  check(Array.isArray(state.enemies), 'Ungültige Gegnerliste');
  if (Array.isArray(state.enemies)) {
    const ids = new Set();
    const positions = new Set();
    for (const enemy of state.enemies) {
      check(enemy && typeof enemy === 'object', 'Ungültiger Gegner');
      if (!enemy || typeof enemy !== 'object') continue;
      check(!ids.has(enemy.id), 'Doppelte Gegner-ID');
      ids.add(enemy.id);
      check(Object.hasOwn(ENEMY_TYPES, enemy.type), 'Unbekannter Gegnertyp');
      check(validPosition(enemy), 'Ungültige Gegnerposition');
      if (validPosition(enemy)) {
        const terrain = terrainAt(state, enemy.x, enemy.y);
        check(isPassable(terrain) && terrain !== TERRAIN.CASTLE, 'Gegner auf unpassierbarem Terrain');
        check(!positions.has(key(enemy.x, enemy.y)), 'Gegner überlagern sich');
        positions.add(key(enemy.x, enemy.y));
        check(!state.heroes?.some(hero => hero.alive && hero.x === enemy.x && hero.y === enemy.y), 'Gegner und Held überlagern sich');
      }
      check(Number.isInteger(enemy.maxHp) && enemy.maxHp === ENEMY_TYPES[enemy.type]?.maxHp, 'Ungültige maximale Gegner-LP');
      check(Number.isInteger(enemy.hp) && enemy.hp > 0 && enemy.hp <= enemy.maxHp, 'Gegner-LP außerhalb des Bereichs');
    }
  }
  check(Number.isInteger(state.nextEnemyId) && state.nextEnemyId > 0, 'Ungültiger ID-Zähler');
  check(Array.isArray(state.log) && state.log.length <= 40, 'Ungültige Chronik');
  if (Array.isArray(state.log)) {
    for (const entry of state.log) {
      check(entry && Number.isInteger(entry.round) && entry.round >= 1 && entry.round <= 8 && typeof entry.text === 'string' && entry.text.length <= 300 && ['info', 'goal', 'shard', 'combat', 'danger', 'heal', 'round', 'move'].includes(entry.type), 'Ungültiger Chronikeintrag');
    }
  }
  check(state.stats && ['kills', 'moves', 'damage', 'delivered'].every(field => Number.isInteger(state.stats?.[field]) && state.stats[field] >= 0), 'Ungültige Statistik');
  if (state.stats && Array.isArray(state.shards)) {
    check(state.stats.delivered === state.shards.filter(shard => shard.state === 'delivered').length, 'Statistik und Kristalle widersprechen sich');
  }
  if (state.status === 'playing') check(state.phase === 'heroes', 'Laufender Spielstand muss in der Heldenphase sein');
  if (state.status !== 'playing') check(state.phase === 'ended', 'Endstatus ohne Endphase');
  if (state.status === 'lost') check(state.castle?.hp === 0 || state.heroes?.every(hero => !hero.alive) || state.round > state.maxRounds || state.round === state.maxRounds, 'Unplausibler Niederlagenstatus');
  return { valid: errors.length === 0, errors };
}

export function parseSave(serialized) {
  try {
    const state = JSON.parse(serialized);
    const validation = validateGameState(state);
    return validation.valid ? { state, errors: [] } : { state: null, errors: validation.errors };
  } catch {
    return { state: null, errors: ['Das Speicherformat ist beschädigt.'] };
  }
}

export function loadGame(storage) {
  try {
    const serialized = storage.getItem(SAVE_KEY);
    if (!serialized) return { state: null, warning: '' };
    const parsed = parseSave(serialized);
    if (parsed.state) return { state: parsed.state, warning: '' };
    try {
      storage.setItem(RECOVERY_KEY, serialized);
      storage.removeItem(SAVE_KEY);
    } catch {}
    return { state: null, warning: 'Der Spielstand war beschädigt und wurde sicher beiseitegelegt. Eine neue Reise kann beginnen.' };
  } catch {
    return { state: null, warning: 'Der lokale Speicher ist nicht verfügbar. Die Partie läuft, aber kann nicht dauerhaft gespeichert werden.' };
  }
}

export function saveGame(storage, state) {
  const validation = validateGameState(state);
  if (!validation.valid) return { ok: false, warning: `Spielstand nicht gespeichert: ${validation.errors[0]}` };
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(state));
    return { ok: true, warning: '' };
  } catch {
    return { ok: false, warning: 'Spielstand konnte nicht gespeichert werden. Prüfe den Browserspeicher.' };
  }
}

export function clearSave(storage) {
  try {
    storage.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}
