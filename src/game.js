export const SAVE_VERSION = 3;
export const COLS = 11;
export const ROWS = 8;
export const MAX_ROUNDS = 8;
export const AP_PER_ROUND = 5;
export const CARRY_LIMIT = 2;

export const TERRAIN = Object.freeze({
  GRASS: 'grass',
  ROAD: 'road',
  FOREST: 'forest',
  WATER: 'water',
  ROCK: 'rock',
  CASTLE: 'castle'
});

export const DIFFICULTIES = Object.freeze({
  standard: { castleHp: 12, label: 'Standard' },
  relaxed: { castleHp: 16, label: 'Entspannt' }
});

export const HERO_TYPES = Object.freeze({
  ardan: {
    name: 'Ardan',
    role: 'Wächter',
    maxHp: 7,
    range: 1,
    damage: 2,
    special: 'Wirbelwind',
    specialDescription: 'Trifft alle angrenzenden Gegner für 2 Schaden.'
  },
  lyra: {
    name: 'Lyra',
    role: 'Späherin',
    maxHp: 6,
    range: 3,
    damage: 1,
    special: 'Feuerpfeil',
    specialDescription: 'Ein gezielter Schuss bis Reichweite 4 für 2 Schaden.'
  }
});

export const ENEMY_TYPES = Object.freeze({
  raider: { name: 'Plünderer', maxHp: 3, move: 2, range: 1, damage: 1 },
  brute: { name: 'Brutalo', maxHp: 5, move: 2, range: 1, damage: 2 },
  hexer: { name: 'Runenmagier', maxHp: 2, move: 1, range: 2, damage: 1 },
  boss: { name: 'Schattentitan', maxHp: 6, move: 4, range: 1, damage: 2 }
});

const MAP = [
  'RggfgggfggR',
  'gfrrrrrrrfg',
  'gfgRgggRfgf',
  'ggrrgggrrgg',
  'gfgRffgffgf',
  'gfrrrrrrrfg',
  'gwfggrggfgg',
  'gwgggCggggg'
];

const TERRAIN_CHARS = Object.freeze({
  g: TERRAIN.GRASS,
  r: TERRAIN.ROAD,
  f: TERRAIN.FOREST,
  w: TERRAIN.WATER,
  R: TERRAIN.ROCK,
  C: TERRAIN.CASTLE
});

const SPAWNS = [
  { x: 0, y: 1 },
  { x: 10, y: 1 },
  { x: 5, y: 0 },
  { x: 0, y: 5 },
  { x: 10, y: 5 },
  { x: 2, y: 0 },
  { x: 8, y: 0 }
];

const SCHEDULES = Object.freeze({
  standard: [
    { round: 1, type: 'raider', spawn: 0 },
    { round: 1, type: 'raider', spawn: 1 },
    { round: 2, type: 'hexer', spawn: 2 },
    { round: 3, type: 'raider', spawn: 3 },
    { round: 4, type: 'brute', spawn: 4 },
    { round: 6, type: 'boss', spawn: 2 }
  ],
  relaxed: [
    { round: 1, type: 'raider', spawn: 0 },
    { round: 3, type: 'hexer', spawn: 2 },
    { round: 5, type: 'brute', spawn: 4 },
    { round: 7, type: 'boss', spawn: 2 }
  ]
});

const DIRECTIONS = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 }
];

export function createTerrain() {
  return MAP.map(row => [...row].map(char => TERRAIN_CHARS[char]));
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function key(x, y) {
  return `${x},${y}`;
}

export function inBounds(x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

export function terrainAt(state, x, y) {
  return inBounds(x, y) ? state.terrain[y][x] : null;
}

export function isPassable(terrain) {
  return terrain !== TERRAIN.WATER && terrain !== TERRAIN.ROCK && terrain !== null;
}

export function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function getHero(state, heroId) {
  return state.heroes.find(hero => hero.id === heroId) || null;
}

export function getEnemy(state, enemyId) {
  return state.enemies.find(enemy => enemy.id === enemyId) || null;
}

export function livingHeroes(state) {
  return state.heroes.filter(hero => hero.alive);
}

export function carriedShards(state, heroId) {
  return state.shards.filter(shard => shard.state === 'carried' && shard.carrier === heroId);
}

export function heroAt(state, x, y) {
  return state.heroes.find(hero => hero.alive && hero.x === x && hero.y === y) || null;
}

export function enemyAt(state, x, y) {
  return state.enemies.find(enemy => enemy.x === x && enemy.y === y) || null;
}

export function addLog(state, text, type = 'info') {
  state.log.push({ round: state.round, text, type });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

function failure(reason) {
  return { ok: false, reason };
}

function success(extra = {}) {
  return { ok: true, ...extra };
}

export function createGame(difficulty = 'standard') {
  if (!Object.hasOwn(DIFFICULTIES, difficulty)) throw new Error('Unbekannter Schwierigkeitsgrad');
  const settings = DIFFICULTIES[difficulty];
  const state = {
    version: SAVE_VERSION,
    status: 'playing',
    phase: 'heroes',
    difficulty,
    round: 1,
    maxRounds: MAX_ROUNDS,
    activeHero: 0,
    terrain: createTerrain(),
    castle: { x: 5, y: 7, hp: settings.castleHp, maxHp: settings.castleHp },
    heroes: [
      {
        id: 'ardan',
        type: 'ardan',
        x: 4,
        y: 7,
        hp: HERO_TYPES.ardan.maxHp,
        maxHp: HERO_TYPES.ardan.maxHp,
        ap: AP_PER_ROUND,
        alive: true,
        specialUsed: false
      },
      {
        id: 'lyra',
        type: 'lyra',
        x: 6,
        y: 7,
        hp: HERO_TYPES.lyra.maxHp,
        maxHp: HERO_TYPES.lyra.maxHp,
        ap: AP_PER_ROUND,
        alive: true,
        specialUsed: false
      }
    ],
    shards: [
      { id: 'shard-west', x: 1, y: 3, state: 'field', carrier: null },
      { id: 'shard-east', x: 9, y: 3, state: 'field', carrier: null },
      { id: 'shard-crown', x: 5, y: 1, state: 'field', carrier: null }
    ],
    enemies: [],
    nextEnemyId: 1,
    log: [],
    stats: { kills: 0, moves: 0, damage: 0, delivered: 0 }
  };
  addLog(state, 'Drei Bergkristalle müssen innerhalb von acht Runden in die Burg.', 'goal');
  spawnForRound(state, 1);
  addLog(state, 'Ardan und Lyra betreten die letzte Bastion.', 'info');
  return state;
}

export function canAct(state, heroId) {
  const hero = getHero(state, heroId);
  if (!hero || state.status !== 'playing' || state.phase !== 'heroes') return false;
  if (state.heroes[state.activeHero]?.id !== heroId || !hero.alive || hero.ap <= 0) return false;
  return true;
}

function movementCost(terrain) {
  return terrain === TERRAIN.FOREST ? 2 : 1;
}

function canHeroEnter(state, hero, x, y) {
  const terrain = terrainAt(state, x, y);
  if (!isPassable(terrain) || enemyAt(state, x, y)) return false;
  const other = heroAt(state, x, y);
  if (other && other.id !== hero.id && terrain !== TERRAIN.CASTLE) return false;
  return true;
}

function canEnemyEnter(state, enemy, x, y) {
  const terrain = terrainAt(state, x, y);
  if (!isPassable(terrain) || terrain === TERRAIN.CASTLE) return false;
  const occupant = enemyAt(state, x, y);
  if (occupant && occupant.id !== enemy.id) return false;
  if (heroAt(state, x, y)) return false;
  return true;
}

function explore(state, start, maxCost, canEnter, costAt = movementCost) {
  const startKey = key(start.x, start.y);
  const nodes = new Map([[startKey, { x: start.x, y: start.y, cost: 0, previous: null }]]);
  const open = [{ x: start.x, y: start.y, cost: 0 }];
  const visited = new Set();
  while (open.length) {
    let bestIndex = 0;
    for (let index = 1; index < open.length; index += 1) {
      if (open[index].cost < open[bestIndex].cost) bestIndex = index;
    }
    const current = open.splice(bestIndex, 1)[0];
    const currentKey = key(current.x, current.y);
    if (visited.has(currentKey)) continue;
    visited.add(currentKey);
    for (const direction of DIRECTIONS) {
      const x = current.x + direction.x;
      const y = current.y + direction.y;
      const nextKey = key(x, y);
      if (visited.has(nextKey)) continue;
      const terrain = terrainAt(state, x, y);
      if (!canEnter(x, y, terrain)) continue;
      const cost = current.cost + costAt(terrain, x, y);
      if (cost > maxCost) continue;
      const previous = nodes.get(nextKey);
      if (!previous || cost < previous.cost) {
        nodes.set(nextKey, { x, y, cost, previous: currentKey });
        open.push({ x, y, cost });
      }
    }
  }
  return nodes;
}

function pathTo(nodes, targetKey) {
  if (!nodes.has(targetKey)) return null;
  const path = [];
  let currentKey = targetKey;
  while (currentKey) {
    const node = nodes.get(currentKey);
    path.push({ x: node.x, y: node.y });
    currentKey = node.previous;
  }
  path.reverse();
  return { path, cost: nodes.get(targetKey).cost };
}

export function findHeroPath(state, hero, targetX, targetY, maxCost = hero.ap) {
  if (!hero.alive || !inBounds(targetX, targetY)) return null;
  const nodes = explore(
    state,
    hero,
    maxCost,
    (x, y) => canHeroEnter(state, hero, x, y)
  );
  return pathTo(nodes, key(targetX, targetY));
}

export function getReachableTiles(state, hero) {
  if (!hero?.alive) return new Map();
  const nodes = explore(
    state,
    hero,
    hero.ap,
    (x, y) => canHeroEnter(state, hero, x, y)
  );
  nodes.delete(key(hero.x, hero.y));
  return nodes;
}

function collectAt(state, hero) {
  const capacity = CARRY_LIMIT - carriedShards(state, hero.id).length;
  if (capacity <= 0) return;
  const available = state.shards.filter(shard => shard.state === 'field' && shard.x === hero.x && shard.y === hero.y);
  for (const shard of available.slice(0, capacity)) {
    shard.state = 'carried';
    shard.carrier = hero.id;
    shard.x = null;
    shard.y = null;
    addLog(state, `${HERO_TYPES[hero.type].name} nimmt ${shard.id === 'shard-crown' ? 'den Kronensplitter' : 'einen Bergkristall'} auf.`, 'shard');
  }
}

function deliverAt(state, hero) {
  if (hero.x !== state.castle.x || hero.y !== state.castle.y) return;
  const carried = carriedShards(state, hero.id);
  for (const shard of carried) {
    shard.state = 'delivered';
    shard.carrier = null;
    state.stats.delivered += 1;
  }
  if (carried.length) {
    addLog(state, `${carried.length} ${carried.length === 1 ? 'Kristall' : 'Kristalle'} sicher in der Burg verwahrt.`, 'shard');
  }
  if (state.shards.every(shard => shard.state === 'delivered')) {
    state.status = 'won';
    state.phase = 'ended';
    addLog(state, 'Das Licht der Bastion ist wiederhergestellt!', 'goal');
  }
}

export function moveHero(state, heroId, targetX, targetY) {
  const hero = getHero(state, heroId);
  if (!canAct(state, heroId)) return failure('not-your-turn');
  const route = findHeroPath(state, hero, targetX, targetY);
  if (!route || route.cost <= 0) return failure('unreachable');
  if (route.cost > hero.ap) return failure('not-enough-ap');
  const travelled = [route.path[0]];
  let spent = 0;
  for (const step of route.path.slice(1)) {
    const cost = movementCost(terrainAt(state, step.x, step.y));
    hero.x = step.x;
    hero.y = step.y;
    hero.ap -= cost;
    spent += cost;
    state.stats.moves += 1;
    travelled.push(step);
    collectAt(state, hero);
    deliverAt(state, hero);
    if (state.status !== 'playing') break;
  }
  return success({ cost: spent, path: travelled });
}

export function hasLineOfSight(state, from, to) {
  let x = from.x;
  let y = from.y;
  const dx = Math.abs(to.x - x);
  const dy = Math.abs(to.y - y);
  const sx = x < to.x ? 1 : -1;
  const sy = y < to.y ? 1 : -1;
  let error = dx - dy;
  while (!(x === to.x && y === to.y)) {
    const doubled = 2 * error;
    if (doubled > -dy) {
      error -= dy;
      x += sx;
    }
    if (doubled < dx) {
      error += dx;
      y += sy;
    }
    if (x === to.x && y === to.y) break;
    if (terrainAt(state, x, y) === TERRAIN.ROCK) return false;
  }
  return true;
}

function inAttackRange(state, attacker, target, range) {
  const distance = manhattan(attacker, target);
  if (distance < 1 || distance > range) return false;
  return range === 1 || hasLineOfSight(state, attacker, target);
}

function damageEnemy(state, enemy, amount, source) {
  const index = state.enemies.findIndex(candidate => candidate.id === enemy.id);
  if (index < 0) return 0;
  const dealt = Math.min(enemy.hp, amount);
  enemy.hp -= amount;
  state.stats.damage += dealt;
  if (enemy.hp <= 0) {
    state.enemies.splice(index, 1);
    state.stats.kills += 1;
    addLog(state, `${ENEMY_TYPES[enemy.type].name} wird von ${HERO_TYPES[source].name} besiegt.`, 'combat');
  }
  return dealt;
}

export function attackEnemy(state, heroId, enemyId) {
  const hero = getHero(state, heroId);
  const enemy = getEnemy(state, enemyId);
  if (!canAct(state, heroId)) return failure('not-your-turn');
  if (!enemy) return failure('invalid-target');
  if (hero.ap < 1) return failure('not-enough-ap');
  const type = HERO_TYPES[hero.type];
  if (!inAttackRange(state, hero, enemy, type.range)) return failure('out-of-range');
  hero.ap -= 1;
  const dealt = damageEnemy(state, enemy, type.damage, hero.type);
  if (dealt > 0 && getEnemy(state, enemyId)) {
    addLog(state, `${type.name} trifft ${ENEMY_TYPES[enemy.type].name} für ${dealt} Schaden.`, 'combat');
  }
  return success({ damage: dealt });
}

export function useSpecial(state, heroId, targetId = null) {
  const hero = getHero(state, heroId);
  if (!canAct(state, heroId)) return failure('not-your-turn');
  if (hero.specialUsed) return failure('special-used');
  if (hero.ap < 2) return failure('not-enough-ap');
  if (hero.type === 'ardan') {
    const targets = state.enemies.filter(enemy => manhattan(hero, enemy) === 1);
    if (!targets.length) return failure('no-target');
    hero.ap -= 2;
    hero.specialUsed = true;
    for (const enemy of [...targets]) damageEnemy(state, enemy, 2, hero.type);
    addLog(state, `Ardans Wirbelwind trifft ${targets.length} ${targets.length === 1 ? 'Gegner' : 'Gegner'}.`, 'combat');
    return success({ targets: targets.map(enemy => enemy.id) });
  }
  const enemy = getEnemy(state, targetId);
  if (!enemy) return failure('invalid-target');
  if (!inAttackRange(state, hero, enemy, 4)) return failure('out-of-range');
  hero.ap -= 2;
  hero.specialUsed = true;
  const dealt = damageEnemy(state, enemy, 2, hero.type);
  if (getEnemy(state, targetId)) {
    addLog(state, `Lyras Feuerpfeil trifft ${ENEMY_TYPES[enemy.type].name} für ${dealt} Schaden.`, 'combat');
  } else {
    addLog(state, `Lyras Feuerpfeil vernichtet ${ENEMY_TYPES[enemy.type].name}.`, 'combat');
  }
  return success({ damage: dealt });
}

export function switchHero(state, heroId) {
  const index = state.heroes.findIndex(hero => hero.id === heroId);
  if (state.status !== 'playing' || state.phase !== 'heroes' || index < 0) return failure('not-your-turn');
  if (!state.heroes[index].alive) return failure('hero-fallen');
  if (index === state.activeHero) return failure('already-active');
  state.activeHero = index;
  return success();
}

export function reviveHero(state, heroId, targetId) {
  const hero = getHero(state, heroId);
  const target = getHero(state, targetId);
  if (!canAct(state, heroId)) return failure('not-your-turn');
  if (!target || target.alive || target.id === hero.id) return failure('invalid-target');
  if (hero.x !== state.castle.x || hero.y !== state.castle.y) return failure('castle-required');
  if (hero.ap < 2) return failure('not-enough-ap');
  hero.ap -= 2;
  target.alive = true;
  target.hp = 2;
  target.ap = 0;
  target.x = state.castle.x;
  target.y = state.castle.y;
  target.specialUsed = false;
  addLog(state, `${HERO_TYPES[hero.type].name} belebt ${HERO_TYPES[target.type].name} in der Burg.`, 'heal');
  return success();
}

function checkDefeat(state) {
  if (state.status !== 'playing') return;
  if (!state.heroes[state.activeHero]?.alive) {
    const nextHero = state.heroes.findIndex(hero => hero.alive);
    if (nextHero >= 0) state.activeHero = nextHero;
  }
  if (state.castle.hp <= 0 || livingHeroes(state).length === 0) {
    state.castle.hp = Math.max(0, state.castle.hp);
    state.status = 'lost';
    state.phase = 'ended';
    addLog(state, state.castle.hp <= 0 ? 'Die Bastion ist gefallen.' : 'Beide Helden sind gefallen.', 'danger');
  }
}

function damageHero(state, hero, amount, source) {
  if (!hero.alive) return 0;
  const reduced = terrainAt(state, hero.x, hero.y) === TERRAIN.FOREST ? Math.max(0, amount - 1) : amount;
  if (reduced === 0) {
    addLog(state, `Der Wald blockt einen Angriff auf ${HERO_TYPES[hero.type].name} vollständig.`, 'info');
    return 0;
  }
  const dealt = Math.min(hero.hp, reduced);
  hero.hp = Math.max(0, hero.hp - reduced);
  if (reduced < amount) addLog(state, `Der Wald schirmt ${HERO_TYPES[hero.type].name} ab.`, 'info');
  if (hero.hp > 0) {
    addLog(state, `${ENEMY_TYPES[source].name} trifft ${HERO_TYPES[hero.type].name} für ${dealt} Schaden.`, 'danger');
    return dealt;
  }
  for (const shard of carriedShards(state, hero.id)) {
    shard.state = 'field';
    shard.carrier = null;
    shard.x = hero.x;
    shard.y = hero.y;
  }
  addLog(state, `${HERO_TYPES[hero.type].name} fällt. Getragene Kristalle liegen nun auf dem Feld.`, 'danger');
  hero.alive = false;
  hero.ap = 0;
  hero.x = null;
  hero.y = null;
  checkDefeat(state);
  return dealt;
}

function damageCastle(state, amount, source) {
  const dealt = Math.min(state.castle.hp, amount);
  state.castle.hp = Math.max(0, state.castle.hp - amount);
  addLog(state, `${ENEMY_TYPES[source].name} beschädigt die Burg für ${dealt} Schaden.`, 'danger');
  checkDefeat(state);
  return dealt;
}

function spawnFree(state, point) {
  const terrain = terrainAt(state, point.x, point.y);
  if (!isPassable(terrain) || terrain === TERRAIN.CASTLE) return false;
  if (heroAt(state, point.x, point.y) || enemyAt(state, point.x, point.y)) return false;
  return !state.shards.some(shard => shard.state === 'field' && shard.x === point.x && shard.y === point.y);
}

export function spawnEnemy(state, type, preferredSpawn = 0) {
  if (!Object.hasOwn(ENEMY_TYPES, type)) return null;
  const ordered = SPAWNS.map((spawn, index) => ({ spawn, index })).sort((a, b) => {
    const distanceA = manhattan(a.spawn, SPAWNS[preferredSpawn] || SPAWNS[0]);
    const distanceB = manhattan(b.spawn, SPAWNS[preferredSpawn] || SPAWNS[0]);
    return distanceA - distanceB || a.index - b.index;
  });
  const location = ordered.find(candidate => spawnFree(state, candidate.spawn))?.spawn;
  if (!location) return null;
  const stats = ENEMY_TYPES[type];
  const enemy = {
    id: `enemy-${state.nextEnemyId}`,
    type,
    x: location.x,
    y: location.y,
    hp: stats.maxHp,
    maxHp: stats.maxHp
  };
  state.nextEnemyId += 1;
  state.enemies.push(enemy);
  addLog(state, `${stats.name} erscheint am Rand der Karte.`, 'danger');
  return enemy;
}

export function spawnForRound(state, round) {
  const schedule = SCHEDULES[state.difficulty] || SCHEDULES.standard;
  for (const entry of schedule.filter(item => item.round === round)) {
    spawnEnemy(state, entry.type, entry.spawn);
  }
}

function terrainDistances(state, target, avoidCastle = false) {
  const distances = new Map([[key(target.x, target.y), 0]]);
  const queue = [{ x: target.x, y: target.y }];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    const distance = distances.get(key(current.x, current.y));
    for (const direction of DIRECTIONS) {
      const x = current.x + direction.x;
      const y = current.y + direction.y;
      const nextKey = key(x, y);
      const terrain = terrainAt(state, x, y);
      if (!isPassable(terrain) || distances.has(nextKey)) continue;
      if (avoidCastle && terrain === TERRAIN.CASTLE) continue;
      distances.set(nextKey, distance + 1);
      queue.push({ x, y });
    }
  }
  return distances;
}

function targetPosition(state, target) {
  if (target.type === 'castle') return state.castle;
  return getHero(state, target.id);
}

function planAgainstTarget(state, enemy, target) {
  const stats = ENEMY_TYPES[enemy.type];
  const position = targetPosition(state, target);
  if (!position) return null;
  const distances = terrainDistances(state, position, target.type === 'hero');
  const canAttackFrom = (x, y) => inAttackRange(state, { x, y }, position, stats.range);
  const nodes = explore(
    state,
    enemy,
    stats.move,
    (x, y) => canEnemyEnter(state, enemy, x, y)
  );
  const attacking = [...nodes.values()].filter(node => canAttackFrom(node.x, node.y)).sort((a, b) => {
    return a.cost - b.cost || manhattan(a, position) - manhattan(b, position) || a.y - b.y || a.x - b.x;
  });
  let chosen;
  let attack = null;
  if (attacking.length) {
    chosen = attacking[0];
    attack = { target, damage: stats.damage };
  } else {
    chosen = [...nodes.values()].sort((a, b) => {
      const distanceA = distances.get(key(a.x, a.y)) ?? Number.POSITIVE_INFINITY;
      const distanceB = distances.get(key(b.x, b.y)) ?? Number.POSITIVE_INFINITY;
      return distanceA - distanceB || manhattan(a, position) - manhattan(b, position) || a.cost - b.cost || a.y - b.y || a.x - b.x;
    })[0];
  }
  const route = pathTo(nodes, key(chosen.x, chosen.y));
  return {
    enemyId: enemy.id,
    target,
    path: route.path.slice(1),
    attack,
    cost: route.cost
  };
}

export function planEnemy(state, enemyId) {
  const enemy = getEnemy(state, enemyId);
  if (!enemy || state.status !== 'playing') return null;
  const heroes = livingHeroes(state).map(hero => {
    const distances = terrainDistances(state, hero, true);
    return { target: { type: 'hero', id: hero.id }, distance: distances.get(key(enemy.x, enemy.y)) ?? Number.POSITIVE_INFINITY };
  }).sort((a, b) => a.distance - b.distance);
  let target = heroes[0]?.distance === Number.POSITIVE_INFINITY ? { type: 'castle' } : heroes[0]?.target || { type: 'castle' };
  if (enemy.type === 'brute' || enemy.type === 'boss') target = { type: 'castle' };
  let plan = planAgainstTarget(state, enemy, target);
  if (target.type === 'hero' && plan && !plan.attack) {
    const castlePlan = planAgainstTarget(state, enemy, { type: 'castle' });
    if (castlePlan?.attack || (castlePlan?.path.length > 0 && plan.path.length === 0)) plan = castlePlan;
  }
  return plan;
}

export function getIntents(state) {
  return state.enemies.map(enemy => planEnemy(state, enemy.id)).filter(Boolean);
}

export function executeEnemyTurn(state, enemyId) {
  const enemy = getEnemy(state, enemyId);
  if (!enemy || state.status !== 'playing') return failure('invalid-target');
  const plan = planEnemy(state, enemyId);
  if (!plan) return failure('invalid-target');
  for (const step of plan.path) {
    if (!canEnemyEnter(state, enemy, step.x, step.y)) return failure('blocked-path');
  }
  for (const step of plan.path) {
    enemy.x = step.x;
    enemy.y = step.y;
  }
  if (plan.attack && state.status === 'playing') {
    const position = targetPosition(state, plan.attack.target);
    const stats = ENEMY_TYPES[enemy.type];
    if (position && inAttackRange(state, enemy, position, stats.range)) {
      if (plan.attack.target.type === 'castle') {
        damageCastle(state, stats.damage, enemy.type);
      } else {
        const hero = getHero(state, plan.attack.target.id);
        if (hero?.alive) damageHero(state, hero, stats.damage, enemy.type);
      }
    }
  }
  return success({ plan });
}

export function advanceRound(state) {
  if (state.status !== 'playing' || state.phase !== 'enemies') return failure('not-your-turn');
  if (state.round >= state.maxRounds) {
    state.status = 'lost';
    state.phase = 'ended';
    addLog(state, 'Die Zeit ist abgelaufen. Die Kristalle bleiben unvollendet.', 'danger');
    return success();
  }
  state.round += 1;
  state.phase = 'heroes';
  for (const hero of state.heroes) {
    if (hero.alive) {
      hero.ap = AP_PER_ROUND;
      hero.specialUsed = false;
      if (hero.x === state.castle.x && hero.y === state.castle.y && hero.hp < hero.maxHp) {
        hero.hp += 1;
        addLog(state, `${HERO_TYPES[hero.type].name} erholt sich in der Burg um 1 LP.`, 'heal');
      }
    }
  }
  const nextHero = state.heroes.findIndex(hero => hero.alive);
  state.activeHero = Math.max(0, nextHero);
  spawnForRound(state, state.round);
  addLog(state, `Runde ${state.round}: Die Helden haben wieder ${AP_PER_ROUND} AP.`, 'round');
  return success();
}

export function runEnemyPhase(state) {
  if (state.status !== 'playing' || state.phase !== 'heroes') return failure('not-your-turn');
  state.phase = 'enemies';
  const enemyIds = state.enemies.map(enemy => enemy.id);
  for (const enemyId of enemyIds) {
    if (state.status !== 'playing') break;
    const result = executeEnemyTurn(state, enemyId);
    if (!result.ok && result.reason !== 'invalid-target') return result;
  }
  if (state.status === 'playing') advanceRound(state);
  return success();
}

export function deliveredCount(state) {
  return state.shards.filter(shard => shard.state === 'delivered').length;
}

export function scoreGame(state) {
  const roundsLeft = state.status === 'won' ? Math.max(0, state.maxRounds - state.round) : 0;
  const heroHp = state.heroes.reduce((total, hero) => total + hero.hp, 0);
  return roundsLeft * 100 + state.castle.hp * 20 + heroHp * 10 + state.stats.kills * 15 + state.stats.delivered * 50;
}
