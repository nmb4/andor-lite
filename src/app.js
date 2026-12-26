import {
  AP_PER_ROUND,
  CARRY_LIMIT,
  DIFFICULTIES,
  ENEMY_TYPES,
  HERO_TYPES,
  TERRAIN,
  advanceRound,
  attackEnemy,
  canAct,
  cloneState,
  createGame,
  deliveredCount,
  enemyAt,
  executeEnemyTurn,
  findHeroPath,
  getEnemy,
  getHero,
  getIntents,
  getReachableTiles,
  hasLineOfSight,
  heroAt,
  inBounds,
  livingHeroes,
  manhattan,
  moveHero,
  reviveHero,
  scoreGame,
  switchHero,
  terrainAt,
  useSpecial
} from './game.js';
import { clearSave, loadGame, saveGame } from './storage.js';
import { BoardRenderer, tileFromPointer } from './renderer.js';
import { drawPortrait } from './sprites.js';
import { SoundEngine } from './audio.js';

const $ = id => document.getElementById(id);
const canvas = $('board');
const renderer = new BoardRenderer(canvas);
const sound = new SoundEngine();
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const terrainNames = {
  [TERRAIN.GRASS]: 'Gras',
  [TERRAIN.ROAD]: 'Weg',
  [TERRAIN.FOREST]: 'Wald · 2 AP · −1 eingehender Schaden',
  [TERRAIN.WATER]: 'Wasser · unpassierbar',
  [TERRAIN.ROCK]: 'Fels · unpassierbar · blockiert Fernschüsse',
  [TERRAIN.CASTLE]: 'Burg · gemeinsamer Sammelpunkt'
};
const reasonMessages = {
  'not-your-turn': 'Dieser Held kann gerade nicht handeln.',
  unreachable: 'Das Feld ist nicht erreichbar.',
  'not-enough-ap': 'Dafür reichen die AP nicht aus.',
  'invalid-target': 'Das ist kein gültiges Ziel.',
  'out-of-range': 'Das Ziel ist außer Reichweite oder die Sichtlinie ist blockiert.',
  'special-used': 'Die Fähigkeit wurde in dieser Runde bereits genutzt.',
  'no-target': 'Kein Gegner steht in Reichweite der Fähigkeit.',
  'hero-fallen': 'Dieser Held ist gefallen.',
  'already-active': 'Dieser Held ist bereits aktiv.',
  'castle-required': 'Zum Beleben muss der aktive Held auf dem Burgfeld stehen.',
  'blocked-path': 'Der geplante Gegnerweg ist blockiert.'
};

let storage = null;
let state = null;
let savedState = null;
let mode = 'move';
let hover = null;
let cursor = { x: 4, y: 7 };
let showIntents = true;
let locked = false;
let revision = 0;
let intentCacheRevision = -1;
let reachableCacheKey = '';
let intents = [];
let reachable = new Map();
let toastTimer = null;
let activeModal = null;
let previousFocus = null;
let reducedMotion = motionQuery.matches;
let lastFrame = 0;
let resultShown = false;

try {
  storage = window.localStorage;
} catch {}

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, reducedMotion ? Math.min(30, milliseconds) : milliseconds));
}

function showToast(message, error = false) {
  const toast = $('toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle('error', error);
  toast.hidden = false;
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, error ? 4200 : 2600);
}

function loadSettings() {
  try {
    const settings = JSON.parse(storage?.getItem('andor-lite.settings') || '{}');
    if (typeof settings.sound === 'boolean') sound.enabled = settings.sound;
    if (typeof settings.intents === 'boolean') showIntents = settings.intents;
  } catch {}
  updateToggleButtons();
}

function saveSettings() {
  try {
    storage?.setItem('andor-lite.settings', JSON.stringify({ sound: sound.enabled, intents: showIntents }));
  } catch {}
}

function updateToggleButtons() {
  $('sound-toggle').setAttribute('aria-pressed', String(sound.enabled));
  $('sound-toggle').querySelector('span').textContent = sound.enabled ? '♪' : '×';
  $('intent-toggle').setAttribute('aria-pressed', String(showIntents));
}

function persist() {
  if (!state || locked || !storage) return;
  const result = saveGame(storage, state);
  if (result.ok) savedState = cloneState(state);
  if (result.warning) showToast(result.warning, true);
}

function updateStartScreen() {
  const continueButton = $('continue-button');
  continueButton.hidden = !savedState;
  if (savedState) {
    const difficulty = DIFFICULTIES[savedState.difficulty]?.label || 'Standard';
    const status = savedState.status === 'playing' ? `Runde ${savedState.round} · ${difficulty}` : `Ergebnis ansehen · ${difficulty}`;
    $('save-note').textContent = `Gespeicherte Reise: ${status} · ${deliveredCount(savedState)}/3 Kristalle`;
    continueButton.innerHTML = `${savedState.status === 'playing' ? 'REISE FORTSETZEN' : 'ERGEBNIS ANSEHEN'} <span>↗</span>`;
  } else {
    $('save-note').textContent = storage ? 'Dein Spielstand bleibt nur auf diesem Gerät.' : 'Lokaler Speicher ist nicht verfügbar. Die Partie läuft nur in diesem Tab.';
  }
}

function hideOverlays() {
  for (const id of ['start-screen', 'help-modal', 'menu-modal', 'result-modal']) $(id).hidden = true;
  activeModal = null;
  document.body.classList.remove('modal-open');
}

function startNew(difficulty = 'standard') {
  sound.unlock();
  state = createGame(DIFFICULTIES[difficulty] ? difficulty : 'standard');
  savedState = null;
  locked = false;
  resultShown = false;
  mode = 'move';
  hover = null;
  cursor = { x: state.heroes[0].x, y: state.heroes[0].y };
  revision += 1;
  if (storage) clearSave(storage);
  hideOverlays();
  persist();
  renderAll();
  sound.play('click');
  showToast(`${DIFFICULTIES[state.difficulty].label}: Bringt alle drei Kristalle in die Burg.`);
  canvas.focus({ preventScroll: true });
}

function continueSaved() {
  if (!savedState) return;
  state = cloneState(savedState);
  locked = false;
  resultShown = false;
  mode = 'move';
  hover = null;
  const active = state.heroes[state.activeHero] || livingHeroes(state)[0];
  cursor = active?.alive ? { x: active.x, y: active.y } : { x: state.castle.x, y: state.castle.y };
  revision += 1;
  hideOverlays();
  renderAll();
  if (state.status !== 'playing') showResult();
  else canvas.focus({ preventScroll: true });
}

function showStartScreen() {
  hideOverlays();
  $('start-screen').hidden = false;
  updateStartScreen();
  $('new-game-button').focus({ preventScroll: true });
}

function openModal(id, closable = true) {
  if (activeModal && activeModal !== id) $(activeModal).hidden = true;
  previousFocus = document.activeElement;
  activeModal = id;
  $(id).hidden = false;
  $(id).dataset.closable = String(closable);
  document.body.classList.add('modal-open');
  const focusTarget = $(id).querySelector('.modal-close:not([hidden])') || $(id).querySelector('button');
  focusTarget?.focus({ preventScroll: true });
}

function closeModal(id = activeModal) {
  if (!id || $(id).dataset.closable === 'false') return;
  $(id).hidden = true;
  if (activeModal === id) activeModal = null;
  if (!document.querySelector('.modal-overlay:not([hidden])')) document.body.classList.remove('modal-open');
  if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
}

function invalidate() {
  revision += 1;
}

function renderAll() {
  if (!state) return;
  if (intentCacheRevision !== revision) {
    intents = showIntents && state.status === 'playing' ? getIntents(state) : [];
    intentCacheRevision = revision;
  }
  const active = state.heroes[state.activeHero];
  const reachableKey = `${revision}:${state.activeHero}:${mode}:${locked}`;
  if (reachableCacheKey !== reachableKey) {
    reachable = mode === 'move' && active && canAct(state, active.id) && !locked ? getReachableTiles(state, active) : new Map();
    reachableCacheKey = reachableKey;
  }
  renderHeader();
  renderHeroCards();
  renderActions();
  renderIntentList();
  renderChronicle();
  updateInspector();
  renderer.render(state, view(performance.now()));
}

function view(time) {
  return {
    mode,
    hover,
    cursor,
    reachable,
    intents,
    showIntents,
    reducedMotion,
    time
  };
}

function renderHeader() {
  $('round-value').textContent = `${Math.min(state.round, state.maxRounds)} / ${state.maxRounds}`;
  $('castle-value').textContent = `${state.castle.hp} / ${state.castle.maxHp}`;
  $('castle-meter').style.width = `${Math.max(0, state.castle.hp / state.castle.maxHp * 100)}%`;
  $('castle-meter').style.background = state.castle.hp / state.castle.maxHp < 0.34 ? '#e06b5d' : '#63b4a5';
  const delivered = deliveredCount(state);
  $('shard-value').textContent = `${delivered} / 3`;
  $('objective-text').textContent = `${delivered} von 3 Kristallen`;
  $('phase-banner').hidden = !locked && state.phase !== 'enemies';
}

function renderHeroCards() {
  const container = $('hero-cards');
  container.replaceChildren();
  for (const [index, hero] of state.heroes.entries()) {
    const type = HERO_TYPES[hero.type];
    const carried = state.shards.filter(shard => shard.state === 'carried' && shard.carrier === hero.id).length;
    const button = document.createElement('button');
    button.className = `hero-card${index === state.activeHero ? ' active' : ''}${hero.alive ? '' : ' fallen'}`;
    button.dataset.heroId = hero.id;
    button.setAttribute('aria-pressed', String(index === state.activeHero));
    button.setAttribute('aria-label', `${type.name}, ${type.role}, ${hero.hp} von ${hero.maxHp} LP, ${hero.ap} AP${hero.alive ? '' : ', gefallen'}`);
    button.disabled = !hero.alive || locked || state.phase !== 'heroes' || state.status !== 'playing';
    button.innerHTML = `
      <canvas class="hero-portrait" width="64" height="64" aria-hidden="true"></canvas>
      <span class="hero-card-content">
        <span class="hero-card-header"><strong>${type.name}</strong><span>${hero.alive ? type.role : 'GEFALLEN'}</span></span>
        <span class="hero-vitals"><span>LP ${hero.hp}/${hero.maxHp}</span><span>AP ${hero.ap}/${AP_PER_ROUND}</span></span>
        <span class="hp-pips" aria-hidden="true">${Array.from({ length: hero.maxHp }, (_, pip) => `<i class="${pip < hero.hp ? 'full' : ''}"></i>`).join('')}</span>
        <span class="ap-pips" aria-hidden="true">${Array.from({ length: AP_PER_ROUND }, (_, pip) => `<i class="${pip < hero.ap ? 'full' : ''}"></i>`).join('')}</span>
        <span class="hero-card-footer"><span>${hero.specialUsed ? 'Fähigkeit verbraucht' : type.special}</span><span class="carrying">${carried ? `◆ ${carried}/${CARRY_LIMIT}` : `◆ 0/${CARRY_LIMIT}`}</span></span>
      </span>`;
    button.addEventListener('click', () => {
      sound.unlock();
      if (index === state.activeHero) return;
      const result = switchHero(state, hero.id);
      if (!result.ok) return showToast(reasonMessages[result.reason] || 'Held kann nicht gewechselt werden.', true);
      invalidate();
      const active = getHero(state, hero.id);
      cursor = { x: active.x, y: active.y };
      mode = 'move';
      persist();
      renderAll();
      sound.play('click');
    });
    container.append(button);
    drawPortrait(button.querySelector('canvas'), hero.type);
  }
  $('ap-hint').textContent = `${AP_PER_ROUND} AP pro Runde`;
}

function renderActions() {
  const active = state.heroes[state.activeHero];
  const acting = active?.alive ? active : livingHeroes(state)[0];
  $('active-name').textContent = acting ? HERO_TYPES[acting.type].name : '—';
  $('active-ap').textContent = acting ? `${acting.ap} AP` : 'Kein Held';
  const enabled = acting && canAct(state, acting.id) && !locked;
  $('action-move').disabled = !enabled;
  $('action-attack').disabled = !enabled || acting.ap < 1;
  $('action-special').disabled = !enabled || acting.ap < 2 || acting.specialUsed;
  $('action-switch').disabled = locked || state.status !== 'playing' || livingHeroes(state).length < 2;
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.classList.toggle('selected', button.dataset.mode === mode);
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  }
  if (acting) {
    $('special-label').innerHTML = `${HERO_TYPES[acting.type].special} <small>2 AP</small>`;
    $('action-special').title = HERO_TYPES[acting.type].specialDescription;
  }
  const fallen = state.heroes.find(hero => !hero.alive);
  const canAttemptRevive = acting?.alive && fallen && acting.x === state.castle.x && acting.y === state.castle.y;
  $('action-revive').hidden = !canAttemptRevive;
  $('action-revive').disabled = !enabled || acting.ap < 2;
  $('end-round').disabled = locked || state.status !== 'playing' || state.phase !== 'heroes';
  $('end-round').querySelector('span').textContent = locked ? 'GEGNER ZIEHEN …' : 'RUNDE BEENDEN';
}

function targetName(target) {
  if (target.type === 'castle') return 'die Burg';
  const hero = getHero(state, target.id);
  return hero ? HERO_TYPES[hero.type].name : 'ein Held';
}

function renderIntentList() {
  const container = $('intent-list');
  container.replaceChildren();
  if (!showIntents) {
    container.innerHTML = '<div class="empty-state">Absichten sind ausgeblendet.<br>Mit M oder ◎ einblenden.</div>';
    return;
  }
  if (!intents.length) {
    container.innerHTML = '<div class="empty-state">Keine Gegner auf dem Feld.<br>Nutze die Ruhe für die Erkundung.</div>';
    return;
  }
  for (const intent of intents) {
    const enemy = state.enemies.find(candidate => candidate.id === intent.enemyId);
    if (!enemy) continue;
    const item = document.createElement('div');
    item.className = 'intent-item';
    const icon = document.createElement('span');
    icon.className = 'intent-icon';
    icon.textContent = intent.attack ? '⚔' : '➜';
    const copy = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = ENEMY_TYPES[enemy.type].name;
    const description = document.createElement('small');
    const movement = intent.path.length ? `${intent.path.length} ${intent.path.length === 1 ? 'Feld' : 'Felder'} · ` : 'Position halten · ';
    description.textContent = `${movement}${intent.attack ? `greift ${targetName(intent.target)} an (${intent.attack.damage} Schaden)` : `rückt auf ${targetName(intent.target)} zu`}`;
    copy.append(title, description);
    item.append(icon, copy);
    container.append(item);
  }
}

function renderChronicle() {
  const container = $('chronicle');
  container.replaceChildren();
  for (const entry of state.log.slice(-7).reverse()) {
    const item = document.createElement('li');
    item.className = entry.type;
    const time = document.createElement('time');
    time.textContent = `RUNDE ${entry.round}`;
    const text = document.createElement('span');
    text.textContent = entry.text;
    item.append(time, text);
    container.append(item);
  }
}

function updateInspector() {
  const element = $('inspector-text');
  if (!state) return;
  const tile = hover || (document.activeElement === canvas ? cursor : null);
  if (!tile || !inBounds(tile.x, tile.y)) {
    element.textContent = 'Wähle ein Feld für Informationen oder einen Helden für eine Aktion.';
    return;
  }
  const terrain = terrainAt(state, tile.x, tile.y);
  const parts = [`${String.fromCharCode(65 + tile.x)}${tile.y + 1} · ${terrainNames[terrain]}`];
  const hero = heroAt(state, tile.x, tile.y);
  const enemy = enemyAt(state, tile.x, tile.y);
  const shards = state.shards.filter(shard => shard.state === 'field' && shard.x === tile.x && shard.y === tile.y);
  if (hero) parts.push(`${HERO_TYPES[hero.type].name}: ${hero.hp} LP, ${hero.ap} AP`);
  if (enemy) parts.push(`${ENEMY_TYPES[enemy.type].name}: ${enemy.hp}/${enemy.maxHp} LP`);
  if (shards.length) parts.push(`${shards.length} ${shards.length === 1 ? 'Kristall' : 'Kristalle'} auf dem Feld`);
  const active = state.heroes[state.activeHero];
  if (active?.alive && state.status === 'playing') {
    if (mode === 'move' && !hero && !enemy) {
      if (tile.x === active.x && tile.y === active.y) parts.push('Aktuelles Feld');
      else {
        const route = findHeroPath(state, active, tile.x, tile.y);
        if (route && route.cost > 0) parts.push(`Bewegung kostet ${route.cost} AP`);
        else if (active.ap <= 0) parts.push('Keine AP für eine Bewegung');
        else parts.push('Außer Reichweite oder blockiert');
      }
    }
    if (enemy && (mode === 'attack' || mode === 'special')) {
      const range = mode === 'special' && active.type === 'lyra' ? 4 : HERO_TYPES[active.type].range;
      const distance = manhattan(active, enemy);
      const sight = range === 1 || hasLineOfSight(state, active, enemy);
      if (active.specialUsed && mode === 'special') parts.push('Fähigkeit bereits genutzt');
      else if (active.ap < (mode === 'special' ? 2 : 1)) parts.push('Keine AP für diese Aktion');
      else if (distance < 1 || distance > range || !sight) parts.push('Außer Reichweite oder Sicht blockiert');
      else parts.push(`Ziel gültig · ${mode === 'special' ? 2 : HERO_TYPES[active.type].damage} Schaden`);
    }
  }
  const intent = intents.find(candidate => {
    const source = state.enemies.find(enemy => enemy.id === candidate.enemyId);
    return (source?.x === tile.x && source?.y === tile.y) || (candidate.target.type === 'castle' ? state.castle.x === tile.x && state.castle.y === tile.y : getHero(state, candidate.target.id)?.x === tile.x && getHero(state, candidate.target.id)?.y === tile.y);
  });
  if (intent && showIntents) parts.push(intent.attack ? 'Rotes Ziel: Angriff angekündigt' : 'Rote Markierung: Gegnerbewegung');
  element.textContent = parts.join(' · ');
}

function finishAction(result, soundName = 'click') {
  if (!result.ok) {
    showToast(reasonMessages[result.reason] || 'Die Aktion ist nicht möglich.', true);
    return false;
  }
  invalidate();
  persist();
  renderAll();
  sound.play(soundName);
  if (state.status !== 'playing') setTimeout(showResult, reducedMotion ? 0 : 450);
  return true;
}

function performMove(tile) {
  const active = state.heroes[state.activeHero];
  const beforeCarried = state.shards.filter(shard => shard.state === 'carried').length;
  const beforeDelivered = deliveredCount(state);
  const result = moveHero(state, active.id, tile.x, tile.y);
  if (result.ok) {
    const afterCarried = state.shards.filter(shard => shard.state === 'carried').length;
    const afterDelivered = deliveredCount(state);
    if (afterCarried > beforeCarried || afterDelivered > beforeDelivered) {
      renderer.addEffect('shard', tile.x, tile.y, afterDelivered > beforeDelivered ? 'GERETTET!' : '◆ KRISTALL', '#fff0a6');
      finishAction(result, 'shard');
      return;
    }
  }
  finishAction(result, 'move');
}

function performAttack(enemyId, special = false) {
  const enemy = getEnemy(state, enemyId);
  const position = enemy ? { x: enemy.x, y: enemy.y } : null;
  const result = special ? useSpecial(state, state.heroes[state.activeHero].id, enemyId) : attackEnemy(state, state.heroes[state.activeHero].id, enemyId);
  if (result.ok && position) renderer.addEffect('damage', position.x, position.y, `−${result.damage || 2}`, special ? '#a87bc2' : '#e06b5d');
  if (finishAction(result, special ? 'special' : 'attack') && special) mode = 'move';
  if (special && result.ok) renderAll();
}

function performWhirlwind() {
  const active = state.heroes[state.activeHero];
  const targets = state.enemies.filter(enemy => manhattan(active, enemy) === 1).map(enemy => ({ id: enemy.id, x: enemy.x, y: enemy.y }));
  const result = useSpecial(state, active.id);
  if (result.ok) {
    for (const target of targets) renderer.addEffect('damage', target.x, target.y, '−2', '#e7c46a');
  }
  finishAction(result, 'special');
}

function performRevive() {
  const active = state.heroes[state.activeHero];
  const fallen = state.heroes.find(hero => !hero.alive);
  if (!fallen) return;
  const result = reviveHero(state, active.id, fallen.id);
  if (result.ok) renderer.addEffect('heal', state.castle.x, state.castle.y, '+2 LP', '#63b4a5');
  finishAction(result, 'heal');
}

function setMode(nextMode) {
  if (!state || locked || state.status !== 'playing') return;
  const active = state.heroes[state.activeHero];
  if (!canAct(state, active.id)) return showToast(reasonMessages['not-your-turn'], true);
  sound.unlock();
  if (nextMode === 'special' && active.type === 'ardan') {
    performWhirlwind();
    return;
  }
  mode = nextMode;
  renderAll();
  sound.play('click');
  canvas.focus({ preventScroll: true });
}

function switchActive() {
  if (!state || locked) return;
  const current = state.heroes[state.activeHero];
  const next = state.heroes.find(hero => hero.alive && hero.id !== current?.id);
  if (!next) return showToast('Kein anderer Held ist einsatzbereit.', true);
  const result = switchHero(state, next.id);
  if (result.ok) {
    invalidate();
    mode = 'move';
    cursor = { x: next.x, y: next.y };
    persist();
    renderAll();
    sound.play('click');
  } else finishAction(result);
}

function handleBoardActivate(tile) {
  if (!state || locked || state.status !== 'playing' || !tile) return;
  sound.unlock();
  cursor = { x: tile.x, y: tile.y };
  const clickedHero = heroAt(state, tile.x, tile.y);
  const active = state.heroes[state.activeHero];
  if (mode === 'move' && clickedHero && clickedHero.id !== active?.id) {
    switchActive();
    return;
  }
  const enemy = enemyAt(state, tile.x, tile.y);
  if (mode === 'attack') {
    if (enemy) performAttack(enemy.id);
    else showToast('Wähle einen Gegner als Angriffsziel.', true);
  } else if (mode === 'special') {
    if (enemy) performAttack(enemy.id, true);
    else showToast('Wähle ein gegnerisches Ziel für den Feuerpfeil.', true);
  } else {
    performMove(tile);
  }
  updateInspector();
}

function emitEnemyEffects(before, after) {
  let danger = false;
  if (before.castle.hp !== after.castle.hp) {
    renderer.addEffect('damage', after.castle.x, after.castle.y, `−${before.castle.hp - after.castle.hp}`, '#e06b5d');
    danger = true;
  }
  for (const oldHero of before.heroes) {
    const hero = getHero(after, oldHero.id);
    if (hero.hp !== oldHero.hp && oldHero.x !== null) {
      renderer.addEffect('damage', oldHero.x, oldHero.y, hero.alive ? `−${oldHero.hp - hero.hp}` : 'GEFALLEN', '#e06b5d');
      danger = true;
    }
  }
  return danger;
}

async function endRound() {
  if (!state || locked || state.status !== 'playing' || state.phase !== 'heroes') return;
  locked = true;
  mode = 'move';
  hover = null;
  invalidate();
  renderAll();
  sound.play('click');
  await wait(220);
  const enemyIds = state.enemies.map(enemy => enemy.id);
  for (const enemyId of enemyIds) {
    if (state.status !== 'playing') break;
    const before = cloneState(state);
    const result = executeEnemyTurn(state, enemyId);
    if (!result.ok) {
      showToast(`${reasonMessages[result.reason] || 'Ein Gegnerzug konnte nicht ausgeführt werden.'}`, true);
      break;
    }
    invalidate();
    if (emitEnemyEffects(before, state)) sound.play('danger');
    renderAll();
    await wait(300);
  }
  if (state.status === 'playing') {
    state.phase = 'enemies';
    const result = advanceRound(state);
    if (!result.ok) showToast('Der Rundenwechsel konnte nicht abgeschlossen werden.', true);
  }
  invalidate();
  locked = false;
  persist();
  renderAll();
  if (state.status !== 'playing') showResult();
  else {
    const active = state.heroes[state.activeHero];
    if (active?.alive) cursor = { x: active.x, y: active.y };
    showToast(`Runde ${state.round} · Die Helden sind wieder bereit.`);
    canvas.focus({ preventScroll: true });
  }
}

function showResult() {
  if (!state || resultShown) return;
  resultShown = true;
  const won = state.status === 'won';
  const card = $('result-modal').querySelector('.result-card');
  card.classList.toggle('lost', !won);
  $('result-emblem').textContent = won ? '✦' : '×';
  $('result-eyebrow').textContent = won ? 'DIE BASTION LEBT' : 'DIE NACHT GEWINNT';
  $('result-title').textContent = won ? 'Licht siegt!' : state.castle.hp <= 0 ? 'Die Burg ist gefallen.' : state.heroes.every(hero => !hero.alive) ? 'Beide Helden sind gefallen.' : 'Die Zeit ist abgelaufen.';
  $('result-copy').textContent = won ? `Die Helden haben das Licht in Runde ${state.round} zurückgebracht. Die Bastion wird noch viele Nächte sehen.` : 'Jede Reise hinterlässt eine Spur. Prüfe die Gegnerabsichten, nutze den Wald und versuche einen neuen Weg.';
  $('result-stats').replaceChildren();
  const stats = [
    [deliveredCount(state), 'KRISTALLE'],
    [state.stats.kills, 'GEGNER'],
    [scoreGame(state), 'PUNKTE']
  ];
  for (const [value, label] of stats) {
    const box = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = value;
    const span = document.createElement('span');
    span.textContent = label;
    box.append(strong, span);
    $('result-stats').append(box);
  }
  openModal('result-modal', false);
  sound.play(won ? 'win' : 'lose');
}

function armButton(button, confirmationLabel, action) {
  if (button.dataset.armed === 'true') {
    delete button.dataset.armed;
    button.textContent = button.dataset.originalLabel;
    action();
    return;
  }
  button.dataset.originalLabel = button.textContent;
  button.dataset.armed = 'true';
  button.textContent = confirmationLabel;
  setTimeout(() => {
    if (button.dataset.armed === 'true') {
      delete button.dataset.armed;
      button.textContent = button.dataset.originalLabel;
    }
  }, 3500);
}

function trapFocus(event, containerId = activeModal) {
  const modal = $(containerId);
  const focusable = [...modal.querySelectorAll('button:not(:disabled):not([hidden]), input:not(:disabled), [tabindex="0"]')].filter(element => element.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function bindEvents() {
  $('new-game-button').addEventListener('click', event => {
    const start = () => startNew(document.querySelector('input[name="difficulty"]:checked').value);
    if (savedState) armButton(event.currentTarget, 'SPIELSTAND ÜBERSCHREIBEN?', start);
    else start();
  });
  $('continue-button').addEventListener('click', continueSaved);
  $('start-help-button').addEventListener('click', () => openModal('help-modal'));
  $('help-button').addEventListener('click', () => openModal('help-modal'));
  $('menu-button').addEventListener('click', () => openModal('menu-modal'));
  $('brand-button').addEventListener('click', () => state ? openModal('menu-modal') : showStartScreen());
  for (const button of document.querySelectorAll('[data-close]')) button.addEventListener('click', () => closeModal(button.dataset.close));
  for (const input of document.querySelectorAll('input[name="difficulty"]')) {
    input.addEventListener('change', () => {
      for (const label of document.querySelectorAll('.difficulty-option')) label.classList.toggle('selected', label.querySelector('input').checked);
      sound.play('click');
    });
  }
  $('intent-toggle').addEventListener('click', () => {
    showIntents = !showIntents;
    intentCacheRevision = -1;
    saveSettings();
    updateToggleButtons();
    renderAll();
    sound.play('click');
  });
  $('sound-toggle').addEventListener('click', () => {
    sound.setEnabled(!sound.enabled);
    saveSettings();
    updateToggleButtons();
    sound.play('click');
  });
  $('action-move').addEventListener('click', () => setMode('move'));
  $('action-attack').addEventListener('click', () => setMode('attack'));
  $('action-special').addEventListener('click', () => setMode('special'));
  $('action-switch').addEventListener('click', switchActive);
  $('action-revive').addEventListener('click', performRevive);
  $('end-round').addEventListener('click', endRound);
  $('menu-restart').addEventListener('click', event => armButton(event.currentTarget, 'WIRKLICH NEU STARTEN?', () => startNew(state.difficulty)));
  $('menu-start').addEventListener('click', () => {
    persist();
    savedState = cloneState(state);
    showStartScreen();
  });
  $('menu-delete').addEventListener('click', event => armButton(event.currentTarget, 'WIRKLICH ENDGÜLTIG LÖSCHEN?', () => {
    if (storage) clearSave(storage);
    savedState = null;
    state = null;
    showStartScreen();
  }));
  $('result-restart').addEventListener('click', () => startNew(state.difficulty));
  $('result-start').addEventListener('click', showStartScreen);
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const tile = tileFromPointer(canvas, event);
    if (tile?.x === hover?.x && tile?.y === hover?.y) return;
    hover = tile;
    updateInspector();
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    updateInspector();
  });
  canvas.addEventListener('click', event => {
    const tile = tileFromPointer(canvas, event);
    if (tile) {
      hover = tile;
      handleBoardActivate(tile);
    }
  });
  canvas.addEventListener('contextmenu', event => {
    event.preventDefault();
    mode = 'move';
    hover = null;
    renderAll();
  });
  canvas.addEventListener('focus', () => updateInspector());
  canvas.addEventListener('blur', () => updateInspector());
  document.addEventListener('keydown', event => {
    if (activeModal) {
      if (event.key === 'Tab') trapFocus(event);
      if (event.key === 'Escape') closeModal();
      return;
    }
    if (!$('start-screen').hidden) {
      if (event.key === 'Tab') trapFocus(event, 'start-screen');
      return;
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    const keyName = event.key.toLowerCase();
    const focusedButton = document.activeElement?.tagName === 'BUTTON';
    if (focusedButton && ['enter', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(keyName)) return;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'enter', ' '].includes(keyName)) event.preventDefault();
    if (keyName === 'arrowup' || keyName === 'w') cursor = { x: cursor.x, y: Math.max(0, cursor.y - 1) };
    else if (keyName === 'arrowdown' || keyName === 's') cursor = { x: cursor.x, y: Math.min(7, cursor.y + 1) };
    else if (keyName === 'arrowleft' || keyName === 'a') cursor = { x: Math.max(0, cursor.x - 1), y: cursor.y };
    else if (keyName === 'arrowright' || keyName === 'd') cursor = { x: Math.min(10, cursor.x + 1), y: cursor.y };
    else if (keyName === 'enter' || keyName === ' ') handleBoardActivate(cursor);
    else if (keyName === '1') setMode('move');
    else if (keyName === '2') setMode('attack');
    else if (keyName === '3') setMode('special');
    else if (keyName === '4') switchActive();
    else if (keyName === '5') endRound();
    else if (keyName === 'r') performRevive();
    else if (keyName === 'm') $('intent-toggle').click();
    else if (keyName === 'h') openModal('help-modal');
    else if (keyName === 'escape') {
      mode = 'move';
      hover = null;
      renderAll();
    }
    if (keyName.startsWith('arrow') || ['w', 'a', 's', 'd'].includes(keyName)) {
      hover = null;
      updateInspector();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state) renderAll();
  });
  window.addEventListener('beforeunload', persist);
  motionQuery.addEventListener('change', event => {
    reducedMotion = event.matches;
    renderer.effects = [];
    renderAll();
  });
}

function frame(time) {
  const covered = activeModal || !$('start-screen').hidden;
  const interval = renderer.effects.length ? 32 : reducedMotion ? 250 : 100;
  if (state && !document.hidden && !covered && time - lastFrame >= interval) {
    renderer.render(state, view(time));
    lastFrame = time;
  }
  requestAnimationFrame(frame);
}

function init() {
  bindEvents();
  loadSettings();
  const loaded = loadGame(storage || {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {}
  });
  savedState = loaded.state;
  updateStartScreen();
  updateToggleButtons();
  if (loaded.warning) showToast(loaded.warning, true);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
  requestAnimationFrame(frame);
}

init();
