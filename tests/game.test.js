import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AP_PER_ROUND,
  COLS,
  ENEMY_TYPES,
  ROWS,
  TERRAIN,
  advanceRound,
  attackEnemy,
  createGame,
  createTerrain,
  deliveredCount,
  executeEnemyTurn,
  findHeroPath,
  getHero,
  hasLineOfSight,
  moveHero,
  planEnemy,
  reviveHero,
  runEnemyPhase,
  spawnEnemy,
  switchHero,
  useSpecial
} from '../src/game.js';
import { validateGameState } from '../src/storage.js';

let enemyCounter = 0;

function cleanGame(difficulty = 'standard') {
  const state = createGame(difficulty);
  state.enemies = [];
  state.log = [];
  state.nextEnemyId = 1;
  return state;
}

function placeHero(state, id, x, y, ap = AP_PER_ROUND) {
  const hero = getHero(state, id);
  hero.x = x;
  hero.y = y;
  hero.ap = ap;
  hero.alive = true;
  hero.hp = hero.maxHp;
  hero.specialUsed = false;
  state.activeHero = state.heroes.indexOf(hero);
  return hero;
}

function fallHero(state, id) {
  const hero = getHero(state, id);
  hero.alive = false;
  hero.hp = 0;
  hero.ap = 0;
  hero.x = null;
  hero.y = null;
}

function putEnemy(state, type, x, y, hp = ENEMY_TYPES[type].maxHp) {
  const enemy = {
    id: `test-enemy-${++enemyCounter}`,
    type,
    x,
    y,
    hp,
    maxHp: ENEMY_TYPES[type].maxHp
  };
  state.enemies.push(enemy);
  return enemy;
}

function assertValid(state) {
  const validation = validateGameState(state);
  assert.deepEqual(validation.errors, []);
  assert.equal(validation.valid, true);
}

test('Karte und Startzustände sind vollständig und valide', () => {
  const terrain = createTerrain();
  assert.equal(terrain.length, ROWS);
  assert.ok(terrain.every(row => row.length === COLS));
  for (const difficulty of ['standard', 'relaxed']) {
    const state = createGame(difficulty);
    assert.equal(state.heroes.length, 2);
    assert.equal(state.shards.length, 3);
    assert.equal(state.castle.maxHp, difficulty === 'standard' ? 12 : 16);
    assert.ok(state.heroes.every(hero => hero.ap === AP_PER_ROUND));
    assert.deepEqual(state.shards.map(shard => [shard.x, shard.y]), [[1, 3], [9, 3], [5, 1]]);
    assertValid(state);
  }
  assert.throws(() => createGame('nightmare'));
});

test('Bewegung berücksichtigt Wege, Wald und AP', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'ardan', 5, 5);
  let result = moveHero(state, 'ardan', 5, 6);
  assert.equal(result.ok, true);
  assert.equal(result.cost, 1);
  assert.equal(hero.ap, 4);
  result = moveHero(state, 'ardan', 5, 5);
  assert.equal(result.ok, true);
  result = moveHero(state, 'ardan', 5, 4);
  assert.equal(result.ok, true);
  assert.equal(result.cost, 2);
  assert.equal(hero.ap, 1);
  assertValid(state);
});

test('Ungültige Bewegungen verändern den Zustand nicht', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'ardan', 2, 2);
  placeHero(state, 'lyra', 10, 7);
  state.activeHero = 0;
  putEnemy(state, 'raider', 3, 2);
  for (const [x, y] of [[1, 6], [3, 2], [-1, 2], [2, 99], [2, 2]]) {
    const before = structuredClone(state);
    const result = moveHero(state, 'ardan', x, y);
    assert.equal(result.ok, false);
    assert.deepEqual(state, before);
  }
  const before = structuredClone(state);
  assert.equal(moveHero(state, 'lyra', 9, 7).ok, false);
  assert.deepEqual(state, before);
  assert.equal(hero.ap, AP_PER_ROUND);
});

test('Kristalle werden auf Zwischenfeldern aufgenommen und in der Burg abgeliefert', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'ardan', 5, 5);
  placeHero(state, 'lyra', 10, 7);
  state.activeHero = 0;
  const shard = state.shards[0];
  shard.x = 5;
  shard.y = 6;
  const result = moveHero(state, 'ardan', 5, 7);
  assert.equal(result.ok, true);
  assert.equal(result.cost, 2);
  assert.equal(shard.state, 'delivered');
  assert.equal(deliveredCount(state), 1);
  assert.equal(hero.ap, 3);
  assertValid(state);
});

test('Die Traglast von zwei Kristallen wird exakt eingehalten', () => {
  const state = cleanGame();
  placeHero(state, 'ardan', 5, 5);
  placeHero(state, 'lyra', 10, 7);
  state.activeHero = 0;
  for (const shard of state.shards) {
    shard.x = 5;
    shard.y = 6;
    shard.state = 'field';
    shard.carrier = null;
  }
  assert.equal(moveHero(state, 'ardan', 5, 6).ok, true);
  assert.equal(state.shards.filter(shard => shard.state === 'carried' && shard.carrier === 'ardan').length, 2);
  assert.equal(state.shards.filter(shard => shard.state === 'field').length, 1);
  assertValid(state);
});

test('Der dritte abgelieferte Kristall beendet das Spiel sofort und final', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'ardan', 5, 6, 1);
  placeHero(state, 'lyra', 10, 7);
  state.activeHero = 0;
  for (const shard of state.shards.slice(0, 2)) {
    shard.state = 'delivered';
    shard.x = null;
    shard.y = null;
  }
  state.stats.delivered = 2;
  Object.assign(state.shards[2], { state: 'carried', carrier: 'ardan', x: null, y: null });
  const result = moveHero(state, 'ardan', 5, 7);
  assert.equal(result.ok, true);
  assert.equal(state.status, 'won');
  assert.equal(state.phase, 'ended');
  assert.equal(deliveredCount(state), 3);
  const before = structuredClone(state);
  assert.equal(moveHero(state, 'ardan', 5, 6).ok, false);
  assert.deepEqual(state, before);
  assert.equal(hero.ap, 0);
  assertValid(state);
});

test('Nur das Burgfeld erlaubt das Stapeln von Helden', () => {
  const castleState = cleanGame();
  placeHero(castleState, 'ardan', 4, 7);
  placeHero(castleState, 'lyra', 5, 7);
  castleState.activeHero = 0;
  assert.equal(moveHero(castleState, 'ardan', 5, 7).ok, true);
  assert.equal(castleState.heroes[0].x, castleState.heroes[1].x);
  assertValid(castleState);
  const fieldState = cleanGame();
  placeHero(fieldState, 'ardan', 5, 5);
  placeHero(fieldState, 'lyra', 5, 6);
  fieldState.activeHero = 0;
  const before = structuredClone(fieldState);
  assert.equal(moveHero(fieldState, 'ardan', 5, 6).ok, false);
  assert.deepEqual(fieldState, before);
});

test('Nahkampf kostet AP, verursacht Schaden und entfernt besiegte Gegner', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'ardan', 5, 5);
  placeHero(state, 'lyra', 10, 7);
  state.activeHero = 0;
  const enemy = putEnemy(state, 'raider', 5, 6, 3);
  assert.equal(attackEnemy(state, 'ardan', enemy.id).ok, true);
  assert.equal(enemy.hp, 1);
  assert.equal(hero.ap, 4);
  assert.equal(attackEnemy(state, 'ardan', enemy.id).ok, true);
  assert.equal(state.enemies.length, 0);
  assert.equal(state.stats.kills, 1);
  assert.equal(hero.ap, 3);
  const before = structuredClone(state);
  assert.equal(attackEnemy(state, 'ardan', enemy.id).ok, false);
  assert.deepEqual(state, before);
  assertValid(state);
});

test('Fels blockiert Fernschüsse, Wasser und Wald nicht', () => {
  const state = cleanGame();
  const lyra = placeHero(state, 'lyra', 2, 2);
  placeHero(state, 'ardan', 10, 7);
  state.activeHero = 1;
  const blocked = putEnemy(state, 'raider', 4, 2);
  assert.equal(hasLineOfSight(state, lyra, blocked), false);
  const before = structuredClone(state);
  assert.equal(attackEnemy(state, 'lyra', blocked.id).reason, 'out-of-range');
  assert.deepEqual(state, before);
  blocked.x = 2;
  blocked.y = 4;
  assert.equal(attackEnemy(state, 'lyra', blocked.id).ok, true);
  const waterState = cleanGame();
  const archer = placeHero(waterState, 'lyra', 0, 6);
  placeHero(waterState, 'ardan', 10, 7);
  waterState.activeHero = 1;
  const waterTarget = putEnemy(waterState, 'raider', 2, 6);
  assert.equal(terrainAtForTest(waterState, 1, 6), TERRAIN.WATER);
  assert.equal(hasLineOfSight(waterState, archer, waterTarget), true);
  assert.equal(attackEnemy(waterState, 'lyra', waterTarget.id).ok, true);
  const forestState = cleanGame();
  const forestArcher = placeHero(forestState, 'lyra', 0, 1);
  const forestTarget = putEnemy(forestState, 'raider', 2, 1);
  assert.equal(terrainAtForTest(forestState, 1, 1), TERRAIN.FOREST);
  assert.equal(hasLineOfSight(forestState, forestArcher, forestTarget), true);
});

function terrainAtForTest(state, x, y) {
  return state.terrain[y][x];
}

test('Wirbelwind trifft alle Nachbarfelder nur einmal pro Runde', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'ardan', 5, 5);
  placeHero(state, 'lyra', 10, 7);
  state.activeHero = 0;
  const targets = [putEnemy(state, 'raider', 4, 5), putEnemy(state, 'raider', 6, 5), putEnemy(state, 'brute', 5, 4)];
  const distant = putEnemy(state, 'raider', 5, 2);
  const result = useSpecial(state, 'ardan');
  assert.equal(result.ok, true);
  assert.equal(hero.ap, 3);
  assert.equal(hero.specialUsed, true);
  assert.deepEqual(targets.map(enemy => enemy.hp), [1, 1, 3]);
  assert.equal(distant.hp, distant.maxHp);
  const before = structuredClone(state);
  assert.equal(useSpecial(state, 'ardan').reason, 'special-used');
  assert.deepEqual(state, before);
  assertValid(state);
});

test('Feuerpfeil nutzt Reichweite vier, Sichtlinie und zwei AP', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'lyra', 0, 1);
  placeHero(state, 'ardan', 10, 7);
  state.activeHero = 1;
  const enemy = putEnemy(state, 'brute', 4, 1);
  const result = useSpecial(state, 'lyra', enemy.id);
  assert.equal(result.ok, true);
  assert.equal(result.damage, 2);
  assert.equal(enemy.hp, 3);
  assert.equal(hero.ap, 3);
  assert.equal(hero.specialUsed, true);
  assertValid(state);
});

test('Heldenwechsel ist kostenlos und gefallene Helden können nicht gewählt werden', () => {
  const state = cleanGame();
  placeHero(state, 'ardan', 4, 7);
  placeHero(state, 'lyra', 6, 7);
  state.activeHero = 0;
  assert.equal(switchHero(state, 'lyra').ok, true);
  assert.equal(state.activeHero, 1);
  assert.equal(state.heroes[1].ap, AP_PER_ROUND);
  fallHero(state, 'ardan');
  const before = structuredClone(state);
  assert.equal(switchHero(state, 'ardan').ok, false);
  assert.deepEqual(state, before);
});

test('Wald reduziert eingehenden Schaden um eins', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'ardan', 1, 1);
  hero.hp = 3;
  placeHero(state, 'lyra', 10, 7);
  state.activeHero = 0;
  const enemy = putEnemy(state, 'raider', 0, 1);
  const plan = planEnemy(state, enemy.id);
  assert.equal(plan.attack.target.id, 'ardan');
  assert.equal(executeEnemyTurn(state, enemy.id).ok, true);
  assert.equal(hero.hp, 3);
  assertValid(state);
});

test('Ein Sturz lässt getragene Kristalle fallen und wechselt den aktiven Helden', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'ardan', 5, 5);
  hero.hp = 1;
  placeHero(state, 'lyra', 10, 7);
  state.activeHero = 0;
  Object.assign(state.shards[0], { state: 'carried', carrier: 'ardan', x: null, y: null });
  const enemy = putEnemy(state, 'raider', 5, 6);
  assert.equal(executeEnemyTurn(state, enemy.id).ok, true);
  assert.equal(hero.alive, false);
  assert.equal(hero.x, null);
  assert.equal(state.activeHero, 1);
  assert.deepEqual(
    { state: state.shards[0].state, x: state.shards[0].x, y: state.shards[0].y, carrier: state.shards[0].carrier },
    { state: 'field', x: 5, y: 5, carrier: null }
  );
  assertValid(state);
});

test('Revive funktioniert nur auf der Burg und erlaubt gemeinsames Burgfeld', () => {
  const state = cleanGame();
  const ardan = placeHero(state, 'ardan', 5, 7);
  fallHero(state, 'lyra');
  state.activeHero = 0;
  const result = reviveHero(state, 'ardan', 'lyra');
  assert.equal(result.ok, true);
  assert.equal(ardan.ap, 3);
  assert.equal(state.heroes[1].alive, true);
  assert.equal(state.heroes[1].hp, 2);
  assert.equal(state.heroes[1].ap, 0);
  assert.equal(state.heroes[1].x, 5);
  assert.equal(state.heroes[1].y, 7);
  assertValid(state);
  const away = cleanGame();
  placeHero(away, 'ardan', 4, 7);
  fallHero(away, 'lyra');
  away.activeHero = 0;
  const before = structuredClone(away);
  assert.equal(reviveHero(away, 'ardan', 'lyra').reason, 'castle-required');
  assert.deepEqual(away, before);
});

test('Gegnerabsichten und Ausführung verwenden denselben Angriff', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'ardan', 5, 5);
  placeHero(state, 'lyra', 10, 7);
  state.activeHero = 0;
  const enemy = putEnemy(state, 'raider', 5, 6);
  const plan = planEnemy(state, enemy.id);
  assert.equal(plan.path.length, 0);
  assert.deepEqual(plan.attack, { target: { type: 'hero', id: 'ardan' }, damage: 1 });
  executeEnemyTurn(state, enemy.id);
  assert.equal(hero.hp, hero.maxHp - plan.attack.damage);
  assertValid(state);
});

test('Ein blockierter Held führt nicht zu einem Schritt auf die Burg statt eines Burgangriffs', () => {
  const state = cleanGame();
  placeHero(state, 'ardan', 5, 4);
  placeHero(state, 'lyra', 10, 7);
  state.activeHero = 0;
  for (const [x, y] of [[4, 4], [6, 4], [5, 3], [5, 5]]) putEnemy(state, 'raider', x, y);
  const attacker = putEnemy(state, 'raider', 5, 6);
  const plan = planEnemy(state, attacker.id);
  assert.deepEqual(plan.target, { type: 'castle' });
  assert.equal(plan.path.length, 0);
  assert.ok(plan.attack);
  const hp = state.castle.hp;
  assert.equal(executeEnemyTurn(state, attacker.id).ok, true);
  assert.equal(state.castle.hp, hp - 1);
  assert.equal(attacker.x, 5);
  assert.equal(attacker.y, 6);
  assertValid(state);
});

test('Spawns vermeiden Kristalle, Helden, Burg und andere Gegner', () => {
  const state = cleanGame();
  placeHero(state, 'ardan', 0, 1);
  placeHero(state, 'lyra', 10, 7);
  Object.assign(state.shards[0], { x: 5, y: 0, state: 'field', carrier: null });
  const enemy = spawnEnemy(state, 'raider', 2);
  assert.ok(enemy);
  assert.notDeepEqual({ x: enemy.x, y: enemy.y }, { x: 5, y: 0 });
  assert.notDeepEqual({ x: enemy.x, y: enemy.y }, { x: 0, y: 1 });
  const second = spawnEnemy(state, 'raider', 2);
  assert.ok(second);
  assert.notEqual(second.id, enemy.id);
  assert.notDeepEqual({ x: second.x, y: second.y }, { x: enemy.x, y: enemy.y });
  assertValid(state);
});

test('Rundenwechsel setzt AP zurück, spawnt nach Schwierigkeit und sperrt Doppelphasen', () => {
  const state = cleanGame();
  state.heroes[0].ap = 0;
  state.heroes[0].specialUsed = true;
  assert.equal(runEnemyPhase(state).ok, true);
  assert.equal(state.round, 2);
  assert.equal(state.heroes[0].ap, AP_PER_ROUND);
  assert.equal(state.heroes[0].specialUsed, false);
  assert.equal(state.enemies[0].type, 'hexer');
  assertValid(state);
  state.phase = 'enemies';
  const before = structuredClone(state);
  assert.equal(runEnemyPhase(state).ok, false);
  assert.deepEqual(state, before);
  const relaxed = cleanGame('relaxed');
  runEnemyPhase(relaxed);
  assert.equal(relaxed.round, 2);
  assert.equal(relaxed.enemies.length, 0);
  assertValid(relaxed);
});

test('Die Burg heilt genau 1 LP beim Rundenbeginn und nie über das Maximum', () => {
  const state = cleanGame();
  const ardan = placeHero(state, 'ardan', 5, 7);
  ardan.hp = 3;
  const lyra = placeHero(state, 'lyra', 5, 7);
  state.activeHero = 0;
  state.phase = 'enemies';
  assert.equal(advanceRound(state).ok, true);
  assert.equal(ardan.hp, 4);
  assert.equal(ardan.ap, AP_PER_ROUND);
  assert.equal(lyra.hp, lyra.maxHp);
  assertValid(state);
});

test('Zeitablauf, Burgfall und zwei gefallene Helden sind klare Niederlagen', () => {
  const timeout = cleanGame();
  timeout.round = 8;
  runEnemyPhase(timeout);
  assert.equal(timeout.status, 'lost');
  assertValid(timeout);
  const castle = cleanGame();
  placeHero(castle, 'ardan', 0, 1);
  placeHero(castle, 'lyra', 10, 1);
  castle.castle.hp = 1;
  const brute = putEnemy(castle, 'brute', 5, 6);
  executeEnemyTurn(castle, brute.id);
  assert.equal(castle.status, 'lost');
  assert.equal(castle.castle.hp, 0);
  assertValid(castle);
  const heroes = cleanGame();
  const ardan = placeHero(heroes, 'ardan', 5, 5);
  ardan.hp = 1;
  fallHero(heroes, 'lyra');
  heroes.activeHero = 0;
  const raider = putEnemy(heroes, 'raider', 5, 6);
  executeEnemyTurn(heroes, raider.id);
  assert.equal(heroes.status, 'lost');
  assert.ok(heroes.heroes.every(hero => !hero.alive));
  assertValid(heroes);
});

test('Pfadfindung meldet Waldkosten und unerreichbare Ziele zuverlässig', () => {
  const state = cleanGame();
  const hero = placeHero(state, 'ardan', 5, 5);
  const forest = findHeroPath(state, hero, 5, 4, 4);
  assert.equal(forest.cost, 2);
  assert.equal(findHeroPath(state, hero, 1, 6, 4), null);
  assert.equal(findHeroPath(state, hero, 99, 99, 4), null);
});
