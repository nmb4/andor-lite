import { pathToFileURL } from 'node:url';
import {
  HERO_TYPES,
  TERRAIN,
  attackEnemy,
  carriedShards,
  createGame,
  findHeroPath,
  getHero,
  hasLineOfSight,
  livingHeroes,
  manhattan,
  moveHero,
  reviveHero,
  runEnemyPhase,
  switchHero,
  terrainAt,
  useSpecial
} from '../src/game.js';
import { validateGameState } from '../src/storage.js';

function randomGenerator(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function canShoot(state, hero, enemy, range) {
  const distance = manhattan(hero, enemy);
  return distance >= 1 && distance <= range && (range === 1 || hasLineOfSight(state, hero, enemy));
}

function combatAction(state, hero) {
  const type = HERO_TYPES[hero.type];
  const targets = state.enemies.filter(enemy => canShoot(state, hero, enemy, type.range)).sort((a, b) => {
    return a.hp - b.hp || manhattan(hero, a) - manhattan(hero, b) || a.id.localeCompare(b.id);
  });
  if (!targets.length) return false;
  if (hero.type === 'ardan') {
    const adjacent = state.enemies.filter(enemy => manhattan(hero, enemy) === 1);
    if (adjacent.length >= 2 && hero.ap >= 2 && !hero.specialUsed) return useSpecial(state, hero.id).ok;
  } else if (hero.ap >= 2 && !hero.specialUsed) {
    const specialTarget = state.enemies.filter(enemy => canShoot(state, hero, enemy, 4)).sort((a, b) => {
      const scoreA = (a.type === 'boss' ? -20 : a.type === 'brute' ? -8 : 0) + a.hp;
      const scoreB = (b.type === 'boss' ? -20 : b.type === 'brute' ? -8 : 0) + b.hp;
      return scoreA - scoreB || manhattan(hero, a) - manhattan(hero, b);
    })[0];
    if (specialTarget && (specialTarget.hp > 1 || specialTarget.type === 'boss' || specialTarget.type === 'brute')) {
      return useSpecial(state, hero.id, specialTarget.id).ok;
    }
  }
  return attackEnemy(state, hero.id, targets[0].id).ok;
}

function nearestShard(state, hero, excludedId, random) {
  const candidates = state.shards.filter(shard => shard.state === 'field' && shard.id !== excludedId).map(shard => ({ shard, tie: random() }));
  candidates.sort((a, b) => {
    return manhattan(hero, a.shard) - manhattan(hero, b.shard) || a.tie - b.tie || a.shard.id.localeCompare(b.shard.id);
  });
  return candidates[0]?.shard || null;
}

function moveToward(state, hero, target, random) {
  if (!target) return false;
  const route = findHeroPath(state, hero, target.x, target.y, 999);
  if (route && route.cost > 0) {
    let cost = 0;
    let destination = null;
    for (const step of route.path.slice(1)) {
      cost += terrainAt(state, step.x, step.y) === TERRAIN.FOREST ? 2 : 1;
      if (cost > hero.ap) break;
      destination = step;
    }
    if (destination) return moveHero(state, hero.id, destination.x, destination.y).ok;
  }
  const enemies = [...state.enemies].sort((a, b) => manhattan(hero, a) - manhattan(hero, b) || a.id.localeCompare(b.id));
  for (const enemy of enemies) {
    const neighbors = [
      { x: enemy.x + 1, y: enemy.y },
      { x: enemy.x - 1, y: enemy.y },
      { x: enemy.x, y: enemy.y + 1 },
      { x: enemy.x, y: enemy.y - 1 }
    ].sort(() => random() - 0.5);
    for (const neighbor of neighbors) {
      const enemyRoute = findHeroPath(state, hero, neighbor.x, neighbor.y, 999);
      if (!enemyRoute || enemyRoute.cost === 0) continue;
      let cost = 0;
      let destination = null;
      for (const step of enemyRoute.path.slice(1)) {
        cost += terrainAt(state, step.x, step.y) === TERRAIN.FOREST ? 2 : 1;
        if (cost > hero.ap) break;
        destination = step;
      }
      if (destination) return moveHero(state, hero.id, destination.x, destination.y).ok;
    }
  }
  return false;
}

function heroAction(state, hero, random) {
  if (!hero.alive || hero.ap <= 0 || state.status !== 'playing') return false;
  const fallen = state.heroes.find(candidate => !candidate.alive);
  if (fallen && hero.x === state.castle.x && hero.y === state.castle.y && hero.ap >= 2) {
    return reviveHero(state, hero.id, fallen.id).ok;
  }
  const carried = carriedShards(state, hero.id).length;
  if (carried > 0) {
    if (moveToward(state, hero, state.castle, random)) return true;
    return combatAction(state, hero);
  }
  const other = state.heroes.find(candidate => candidate.id !== hero.id && candidate.alive && candidate.ap > 0);
  const otherClaim = other && carriedShards(state, other.id).length === 0 ? nearestShard(state, other, null, random) : null;
  let shard = nearestShard(state, hero, null, random);
  if (shard && otherClaim?.id === shard.id) shard = nearestShard(state, hero, shard.id, random) || shard;
  if (shard && moveToward(state, hero, shard, random)) return true;
  if (combatAction(state, hero)) return true;
  return moveToward(state, hero, state.castle, random);
}

export function playBot(difficulty = 'standard', seed = 1) {
  const state = createGame(difficulty);
  const random = randomGenerator(seed);
  let skipped = new Set();
  let skippedRound = state.round;
  for (let step = 0; step < 500 && state.status === 'playing'; step += 1) {
    if (skippedRound !== state.round) {
      skipped = new Set();
      skippedRound = state.round;
    }
    let hero = state.heroes[state.activeHero];
    if (!hero?.alive || hero.ap <= 0 || skipped.has(hero.id)) {
      const next = state.heroes.find(candidate => candidate.alive && candidate.ap > 0 && !skipped.has(candidate.id));
      if (next) {
        switchHero(state, next.id);
        continue;
      }
      const result = runEnemyPhase(state);
      if (!result.ok) throw new Error(`Bot-Rundenphase fehlgeschlagen: ${result.reason}`);
      skipped = new Set();
      skippedRound = state.round;
      continue;
    }
    if (heroAction(state, hero, random)) continue;
    skipped.add(hero.id);
    const next = state.heroes.find(candidate => candidate.alive && candidate.ap > 0 && !skipped.has(candidate.id));
    if (next) switchHero(state, next.id);
    else {
      const result = runEnemyPhase(state);
      if (!result.ok) throw new Error(`Bot-Rundenphase fehlgeschlagen: ${result.reason}`);
      skipped = new Set();
      skippedRound = state.round;
    }
  }
  const validation = validateGameState(state);
  if (!validation.valid) throw new Error(`Bot erzeugte ungültigen Spielstand: ${validation.errors.join(', ')}`);
  return state;
}

export function simulateBalance(difficulty, games = 100) {
  const states = Array.from({ length: games }, (_, index) => playBot(difficulty, 0x51f0 + index * 97));
  const wins = states.filter(state => state.status === 'won').length;
  return {
    difficulty,
    games,
    wins,
    winRate: wins / games,
    averageRound: states.reduce((total, state) => total + state.round, 0) / games,
    averageCastleHp: states.reduce((total, state) => total + state.castle.hp, 0) / games,
    averageKills: states.reduce((total, state) => total + state.stats.kills, 0) / games
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const difficulty of ['standard', 'relaxed']) {
    const result = simulateBalance(difficulty, 100);
    console.log(`${difficulty}: ${result.wins}/${result.games} Siege (${(result.winRate * 100).toFixed(1)} %), Ø Runde ${result.averageRound.toFixed(2)}, Ø Burg ${result.averageCastleHp.toFixed(1)} LP, Ø ${result.averageKills.toFixed(1)} besiegte Gegner`);
  }
}
