import {
  COLS,
  ROWS,
  TERRAIN,
  HERO_TYPES,
  carriedShards,
  hasLineOfSight,
  manhattan,
  terrainAt
} from './game.js';
import { drawSprite } from './sprites.js';

export const TILE = 64;
const tileCache = new Map();

const TILE_COLORS = {
  [TERRAIN.GRASS]: ['#35563f', '#3d6246', '#294634'],
  [TERRAIN.ROAD]: ['#75664f', '#85745a', '#5c5142'],
  [TERRAIN.FOREST]: ['#304d3b', '#3b5d42', `#1d352b`],
  [TERRAIN.WATER]: ['#24516d', '#2d627e', '#183d56'],
  [TERRAIN.ROCK]: ['#4b555d', '#5d6870', '#343e47'],
  [TERRAIN.CASTLE]: ['#625c50', '#746c5d', '#45443e']
};

function noise(x, y, salt = 0) {
  let value = Math.imul(x + 17 + salt * 31, 374761393) + Math.imul(y + 31, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return (value ^ (value >>> 16)) >>> 0;
}

function rect(context, color, x, y, width = 1, height = 1) {
  context.fillStyle = color;
  context.fillRect(x, y, width, height);
}

function createTile(terrain, variant) {
  const cacheKey = `${terrain}:${variant}`;
  if (tileCache.has(cacheKey)) return tileCache.get(cacheKey);
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const context = canvas.getContext('2d');
  const colors = TILE_COLORS[terrain] || TILE_COLORS[TERRAIN.GRASS];
  rect(context, colors[0], 0, 0, 16, 16);
  for (let index = 0; index < 24; index += 1) {
    const x = noise(index, variant, 1) % 16;
    const y = noise(index, variant, 2) % 16;
    rect(context, index % 3 ? colors[1] : colors[2], x, y, index % 4 === 0 ? 2 : 1, 1);
  }
  if (terrain === TERRAIN.GRASS) {
    for (let index = 0; index < 5; index += 1) {
      const x = 1 + noise(index, variant, 3) % 14;
      const y = 2 + noise(index, variant, 4) % 12;
      rect(context, '#72905a', x, y, 1, 2);
      rect(context, '#72905a', x - 1, y + 1, 1, 1);
      if (index === variant) rect(context, '#d7c66d', x + 1, y, 1, 1);
    }
  }
  if (terrain === TERRAIN.ROAD) {
    for (let y = 2; y < 16; y += 5) {
      for (let x = (y % 2) + 1; x < 16; x += 6) {
        rect(context, colors[2], x, y, 4, 2);
        rect(context, colors[1], x + 1, y, 2, 1);
      }
    }
  }
  if (terrain === TERRAIN.FOREST) {
    const trees = [{ x: 2, y: 2 }, { x: 9, y: 1 }, { x: 5, y: 8 }, { x: 11, y: 9 }];
    for (const [index, tree] of trees.entries()) {
      const x = tree.x + (variant % 2);
      const y = tree.y;
      rect(context, '#17291f', x - 1, y + 4, 7, 5);
      rect(context, '#4a3528', x + 2, y + 6, 2, 4);
      rect(context, index % 2 ? '#2f5b3d' : '#386b45', x, y + 1, 5, 5);
      rect(context, '#4f7d4d', x + 1, y, 3, 3);
      rect(context, '#78a95c', x + 1, y + 1, 2, 1);
    }
  }
  if (terrain === TERRAIN.WATER) {
    for (let y = 2; y < 16; y += 4) {
      const offset = (y + variant) % 3;
      rect(context, '#4b8ca0', offset, y, 5, 1);
      rect(context, '#3b7892', offset + 7, y + 1, 4, 1);
      rect(context, '#183d56', offset + 2, y + 2, 5, 1);
    }
  }
  if (terrain === TERRAIN.ROCK) {
    rect(context, '#2d363e', 2, 5, 12, 9);
    rect(context, '#69737a', 3, 3, 9, 9);
    rect(context, '#858d8f', 4, 3, 6, 3);
    rect(context, '#4a545c', 10, 6, 4, 7);
    rect(context, '#343e47', 4, 11, 9, 3);
    rect(context, '#9aa09d', 5, 4, 3, 1);
  }
  if (terrain === TERRAIN.CASTLE) {
    for (let y = 0; y < 16; y += 4) {
      rect(context, colors[2], 0, y, 16, 1);
      for (let x = (y / 4) % 2 ? 3 : 7; x < 16; x += 8) rect(context, colors[2], x, y, 1, 4);
    }
  }
  tileCache.set(cacheKey, canvas);
  return canvas;
}

function drawCorners(context, x, y, size, color, inset = 3, length = 12, lineWidth = 3) {
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.beginPath();
  context.moveTo(x + inset, y + inset + length);
  context.lineTo(x + inset, y + inset);
  context.lineTo(x + inset + length, y + inset);
  context.moveTo(x + size - inset - length, y + inset);
  context.lineTo(x + size - inset, y + inset);
  context.lineTo(x + size - inset, y + inset + length);
  context.moveTo(x + inset, y + size - inset - length);
  context.lineTo(x + inset, y + size - inset);
  context.lineTo(x + inset + length, y + size - inset);
  context.moveTo(x + size - inset - length, y + size - inset);
  context.lineTo(x + size - inset, y + size - inset);
  context.lineTo(x + size - inset, y + size - inset - length);
  context.stroke();
}

function drawBar(context, x, y, width, value, maxValue, color) {
  rect(context, '#0a1118', x - 2, y - 2, width + 4, 8);
  rect(context, '#35414a', x, y, width, 4);
  rect(context, color, x, y, Math.ceil(width * Math.max(0, value) / maxValue), 4);
}

export class BoardRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.context.imageSmoothingEnabled = false;
    this.effects = [];
    this.reducedMotion = false;
  }

  addEffect(type, x, y, text, color = '#f4ecd8') {
    if (this.reducedMotion || !Number.isInteger(x) || !Number.isInteger(y)) return;
    this.effects.push({ type, x, y, text, color, start: performance.now(), duration: type === 'shard' ? 1000 : 750 });
  }

  render(state, view) {
    const context = this.context;
    this.reducedMotion = view.reducedMotion;
    const time = view.reducedMotion ? 0 : view.time || 0;
    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const terrain = terrainAt(state, x, y);
        const variant = noise(x, y, 7) % 3;
        context.drawImage(createTile(terrain, variant), x * TILE, y * TILE, TILE, TILE);
      }
    }
    context.strokeStyle = 'rgba(8, 13, 19, 0.16)';
    context.lineWidth = 1;
    for (let x = 1; x < COLS; x += 1) {
      context.beginPath();
      context.moveTo(x * TILE + 0.5, 0);
      context.lineTo(x * TILE + 0.5, ROWS * TILE);
      context.stroke();
    }
    for (let y = 1; y < ROWS; y += 1) {
      context.beginPath();
      context.moveTo(0, y * TILE + 0.5);
      context.lineTo(COLS * TILE, y * TILE + 0.5);
      context.stroke();
    }
    this.drawActionTiles(state, view);
    if (view.showIntents) this.drawIntents(state, view.intents || []);
    this.drawShards(state, time);
    drawSprite(context, 'castle', state.castle.x * TILE, state.castle.y * TILE - 8, 4);
    this.drawUnits(state, view, time);
    this.drawCursor(view);
    this.drawEffects(time);
  }

  drawActionTiles(state, view) {
    const context = this.context;
    const hero = state.heroes[state.activeHero];
    if (!hero?.alive || state.status !== 'playing') return;
    if (view.mode === 'move' && view.reachable) {
      for (const node of view.reachable.values()) {
        rect(context, 'rgba(99, 180, 165, 0.16)', node.x * TILE + 4, node.y * TILE + 4, TILE - 8, TILE - 8);
        drawCorners(context, node.x * TILE, node.y * TILE, TILE, 'rgba(99, 180, 165, 0.42)', 7, 7, 2);
      }
    }
    if (view.mode === 'attack' || view.mode === 'special') {
      const range = view.mode === 'special' && hero.type === 'lyra' ? 4 : HERO_TYPES[hero.type].range;
      for (const enemy of state.enemies) {
        const distance = manhattan(hero, enemy);
        if (distance < 1 || distance > range) continue;
        if (range > 1 && !hasLineOfSight(state, hero, enemy)) continue;
        const color = view.mode === 'special' ? 'rgba(168, 123, 194, 0.34)' : 'rgba(224, 107, 93, 0.32)';
        rect(context, color, enemy.x * TILE + 3, enemy.y * TILE + 3, TILE - 6, TILE - 6);
        drawCorners(context, enemy.x * TILE, enemy.y * TILE, TILE, view.mode === 'special' ? '#a87bc2' : '#e06b5d', 4, 14, 3);
      }
    }
  }

  drawIntents(state, intents) {
    const context = this.context;
    for (const intent of intents) {
      const enemy = state.enemies.find(candidate => candidate.id === intent.enemyId);
      if (!enemy) continue;
      const target = intent.target.type === 'castle' ? state.castle : state.heroes.find(hero => hero.id === intent.target.id);
      if (!target) continue;
      const points = [{ x: enemy.x, y: enemy.y }, ...intent.path];
      context.save();
      context.strokeStyle = intent.attack ? 'rgba(224, 107, 93, 0.72)' : 'rgba(224, 107, 93, 0.42)';
      context.lineWidth = 4;
      context.setLineDash([7, 7]);
      context.beginPath();
      points.forEach((point, index) => {
        const x = point.x * TILE + TILE / 2;
        const y = point.y * TILE + TILE / 2;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      if (intent.path.length) context.lineTo(target.x * TILE + TILE / 2, target.y * TILE + TILE / 2);
      context.stroke();
      context.setLineDash([]);
      for (const point of intent.path) {
        rect(context, '#e06b5d', point.x * TILE + TILE / 2 - 3, point.y * TILE + TILE / 2 - 3, 6, 6);
      }
      drawCorners(context, target.x * TILE, target.y * TILE, TILE, intent.attack ? '#e06b5d' : '#a94442', 2, 16, 3);
      context.restore();
    }
  }

  drawShards(state, time) {
    const bob = Math.floor(time / 300) % 2 === 0 ? 0 : -4;
    const groups = new Map();
    for (const shard of state.shards) {
      if (shard.state !== 'field') continue;
      const id = `${shard.x},${shard.y}`;
      if (!groups.has(id)) groups.set(id, { x: shard.x, y: shard.y, count: 0 });
      groups.get(id).count += 1;
    }
    for (const group of groups.values()) {
      const x = group.x * TILE;
      const y = group.y * TILE;
      rect(this.context, 'rgba(231, 196, 106, 0.12)', x + 12, y + 12, 40, 40);
      drawSprite(this.context, 'shard', x + 16, y + 12 + bob, 2);
      if (group.count > 1) {
        drawSprite(this.context, 'shard', x + 34, y + 24 - bob, 1);
        this.context.fillStyle = '#fff0a6';
        this.context.font = 'bold 10px "Courier New"';
        this.context.textAlign = 'left';
        this.context.fillText(`×${group.count}`, x + 43, y + 22);
      }
    }
  }

  drawUnits(state, view, time) {
    const units = [
      ...state.enemies.map(enemy => ({ kind: 'enemy', unit: enemy })),
      ...state.heroes.filter(hero => hero.alive).map(hero => ({ kind: 'hero', unit: hero }))
    ].sort((a, b) => a.unit.y - b.unit.y || a.unit.x - b.unit.x);
    const castleHeroes = state.heroes.filter(hero => hero.alive && hero.x === state.castle.x && hero.y === state.castle.y);
    for (const entry of units) {
      if (entry.kind === 'hero' && castleHeroes.length > 1 && entry.unit.x === state.castle.x && entry.unit.y === state.castle.y) continue;
      this.drawUnit(state, entry, view, time, 4, 0, 0);
    }
    if (castleHeroes.length > 1) {
      castleHeroes.sort((a, b) => (a.id === state.heroes[state.activeHero]?.id ? 1 : -1) - (b.id === state.heroes[state.activeHero]?.id ? 1 : -1));
      castleHeroes.forEach((hero, index) => {
        this.drawUnit(state, { kind: 'hero', unit: hero }, view, time, 3, index === 0 ? -10 : 26, 14);
      });
    }
  }

  drawUnit(state, entry, view, time, scale, offsetX, offsetY) {
    const { kind, unit } = entry;
    const context = this.context;
    const size = 16 * scale;
    const x = unit.x * TILE + (TILE - size) / 2 + offsetX;
    const y = unit.y * TILE + (TILE - size) / 2 + offsetY;
    const active = kind === 'hero' && state.heroes[state.activeHero]?.id === unit.id && state.status === 'playing';
    rect(context, 'rgba(5, 9, 13, 0.38)', x + 8, y + size - 9, size - 16, 7);
    if (active) drawCorners(context, unit.x * TILE + offsetX, unit.y * TILE + offsetY, TILE, '#e7c46a', 2, 13, 3);
    const idle = view.reducedMotion ? 0 : (Math.floor(time / 450 + unit.x) % 2 === 0 ? 0 : -2);
    drawSprite(context, unit.type, Math.round(x), Math.round(y + idle), scale, kind === 'enemy' && unit.x > 5);
    const barWidth = scale === 4 ? 44 : 34;
    const barX = unit.x * TILE + (TILE - barWidth) / 2 + offsetX;
    const barY = unit.y * TILE + 5 + offsetY;
    if (kind === 'enemy') {
      drawBar(context, barX, barY, barWidth, unit.hp, unit.maxHp, '#e06b5d');
      const intent = view.showIntents ? view.intents?.find(candidate => candidate.enemyId === unit.id) : null;
      if (intent?.attack) {
        rect(context, '#0a1118', unit.x * TILE + 25 + offsetX, unit.y * TILE + 13 + offsetY, 16, 18);
        context.fillStyle = '#e06b5d';
        context.font = 'bold 16px "Courier New"';
        context.textAlign = 'center';
        context.fillText('!', unit.x * TILE + 33 + offsetX, unit.y * TILE + 27 + offsetY);
      }
    } else {
      if (unit.hp < unit.maxHp || scale < 4) drawBar(context, barX, barY, barWidth, unit.hp, unit.maxHp, '#63b4a5');
      const carried = carriedShards(state, unit.id).length;
      if (carried) {
        drawSprite(context, 'shard', x + size - 13, y + 4, 1);
        context.fillStyle = '#fff0a6';
        context.font = 'bold 10px "Courier New"';
        context.textAlign = 'left';
        context.fillText(String(carried), x + size - 2, y + 15);
      }
    }
  }

  drawCursor(view) {
    const tile = view.hover || view.cursor;
    if (!tile) return;
    drawCorners(this.context, tile.x * TILE, tile.y * TILE, TILE, view.hover ? '#f4ecd8' : '#e7c46a', 1, 10, 2);
  }

  drawEffects(time) {
    const context = this.context;
    this.effects = this.effects.filter(effect => time - effect.start < effect.duration);
    for (const effect of this.effects) {
      const progress = Math.max(0, Math.min(1, (time - effect.start) / effect.duration));
      const rise = Math.floor(progress * 28 / 4) * 4;
      context.save();
      context.globalAlpha = 1 - progress;
      context.font = 'bold 18px "Courier New"';
      context.textAlign = 'center';
      context.lineWidth = 4;
      context.strokeStyle = '#080d13';
      context.strokeText(effect.text, effect.x * TILE + TILE / 2, effect.y * TILE + 22 - rise);
      context.fillStyle = effect.color;
      context.fillText(effect.text, effect.x * TILE + TILE / 2, effect.y * TILE + 22 - rise);
      context.restore();
    }
  }
}

export function tileFromPointer(canvas, event) {
  const bounds = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - bounds.left) * canvas.width / bounds.width / TILE);
  const y = Math.floor((event.clientY - bounds.top) * canvas.height / bounds.height / TILE);
  if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return null;
  return { x, y };
}
