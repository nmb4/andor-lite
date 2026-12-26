import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AP_PER_ROUND,
  CARRY_LIMIT,
  ENEMY_TYPES,
  advanceRound,
  attackEnemy,
  createGame,
  deliveredCount,
  moveHero,
  reviveHero,
  runEnemyPhase,
  switchHero,
  useSpecial
} from '../src/game.js';
import { parseSave, validateGameState } from '../src/storage.js';

function randomGenerator(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function independentInvariants(state) {
  const errors = [];
  const shardIds = new Set(state.shards.map(shard => shard.id));
  if (state.shards.length !== 3 || shardIds.size !== 3) errors.push('Kristallerhaltung');
  if (state.stats.delivered !== deliveredCount(state)) errors.push('Lieferstatistik');
  if (state.status === 'won' && deliveredCount(state) !== 3) errors.push('Sieg ohne drei Kristalle');
  for (const hero of state.heroes) {
    if (hero.ap < 0 || hero.ap > AP_PER_ROUND) errors.push('AP-Bereich');
    if (hero.hp < 0 || hero.hp > hero.maxHp) errors.push('Helden-LP');
    const carried = state.shards.filter(shard => shard.state === 'carried' && shard.carrier === hero.id).length;
    if (carried > CARRY_LIMIT) errors.push('Traglast');
    if (!hero.alive && (hero.x !== null || hero.y !== null || hero.hp !== 0)) errors.push('Sturzstatus');
  }
  const enemyPositions = new Set(state.enemies.map(enemy => `${enemy.x},${enemy.y}`));
  if (enemyPositions.size !== state.enemies.length) errors.push('Gegnerüberlagerung');
  for (const enemy of state.enemies) {
    if (!Object.hasOwn(ENEMY_TYPES, enemy.type)) errors.push('Gegnertyp');
    if (enemy.hp <= 0 || enemy.hp > enemy.maxHp) errors.push('Gegner-LP');
    if (state.heroes.some(hero => hero.alive && hero.x === enemy.x && hero.y === enemy.y)) errors.push('Held/Gegner-Überlagerung');
  }
  const living = state.heroes.filter(hero => hero.alive);
  for (let first = 0; first < living.length; first += 1) {
    for (let second = first + 1; second < living.length; second += 1) {
      const a = living[first];
      const b = living[second];
      if (a.x === b.x && a.y === b.y && state.terrain[a.y][a.x] !== 'castle') errors.push('Heldenüberlagerung');
    }
  }
  return errors;
}

test('Deterministischer Fuzz-Lauf verletzt keine Regel- oder Save-Invarianten', () => {
  const totalActions = { value: 0 };
  for (let gameIndex = 0; gameIndex < 750; gameIndex += 1) {
    const seed = 0xa4d0 + gameIndex;
    const random = randomGenerator(seed);
    const state = createGame(gameIndex % 3 === 0 ? 'relaxed' : 'standard');
    const history = [];
    for (let actionIndex = 0; actionIndex < 150 && state.status === 'playing'; actionIndex += 1) {
      const action = Math.floor(random() * 10);
      const hero = state.heroes[state.activeHero] || state.heroes[0];
      const enemy = state.enemies[Math.floor(random() * state.enemies.length)];
      const targetHero = state.heroes[Math.floor(random() * state.heroes.length)];
      const x = Math.floor(random() * 13) - 1;
      const y = Math.floor(random() * 10) - 1;
      let result;
      let label;
      if (action === 0 || action === 1 || action === 2) {
        label = `move ${hero.id} ${x},${y}`;
        result = moveHero(state, hero.id, x, y);
      } else if (action === 3) {
        label = `attack ${hero.id} ${enemy?.id || 'missing'}`;
        result = attackEnemy(state, hero.id, enemy?.id || 'missing');
      } else if (action === 4) {
        label = `special ${hero.id} ${enemy?.id || 'missing'}`;
        result = useSpecial(state, hero.id, enemy?.id || null);
      } else if (action === 5) {
        label = `switch ${targetHero.id}`;
        result = switchHero(state, targetHero.id);
      } else if (action === 6) {
        label = `revive ${hero.id} ${targetHero.id}`;
        result = reviveHero(state, hero.id, targetHero.id);
      } else if (action === 7 || action === 8) {
        label = 'enemy-phase';
        result = runEnemyPhase(state);
      } else {
        label = `invalid ${x},${y}`;
        result = moveHero(state, 'not-a-hero', x, y);
      }
      history.push(`${actionIndex}:${label}:${result?.ok}:${result?.reason || ''}`);
      if (history.length > 12) history.shift();
      totalActions.value += 1;
      const context = `Seed ${seed}, Aktion ${actionIndex} (${label})\n${history.join('\n')}`;
      let validation;
      assert.doesNotThrow(() => {
        validation = validateGameState(state);
      }, context);
      assert.equal(validation.valid, true, `${context}\n${validation.errors.join(', ')}`);
      assert.deepEqual(independentInvariants(state), [], context);
      const parsed = parseSave(JSON.stringify(state));
      assert.equal(parsed.state !== null, true, `${context}\n${parsed.errors.join(', ')}`);
      if (actionIndex % 30 === 0 && state.status === 'playing') {
        const phaseBefore = state.phase;
        const invalid = advanceRound(state);
        if (phaseBefore !== 'enemies') assert.equal(invalid.ok, false, context);
      }
    }
  }
  assert.ok(totalActions.value > 25000, `Nur ${totalActions.value} Aktionen erreicht`);
  console.log(`Fuzz: ${totalActions.value} Aktionen in 750 Partien ohne Invariantenverletzung.`);
});
