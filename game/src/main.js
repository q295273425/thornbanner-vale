// Thornbanner Vale — game flow, input, animation, screenshot staging.
// Rules live in engine.js, painting in render.js, sound in audio.js.
import {
  W, H, SKILLS, createBattle, reachable, rangeTiles, targetsFrom, forecast,
  resolveAttack, resolveSelfSkill, startPhase, checkEnd, threatTiles,
  planEnemyAction, terrainAt, unitAt, key,
} from './engine.js';
import { draw, BOARD, PANEL, tileCenter, getButtons } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const params = new URLSearchParams(location.search);
function seedRng(seedStr) {
  let h = 2166136261;
  for (const ch of seedStr) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = seedRng(params.get('seed') ?? 'thornbanner');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const view = {
  battle: createBattle(0),
  screen: 'title',
  time: 0,
  selectedId: null,
  inspectId: null,
  hover: null,
  hoverButton: null,
  moveTiles: null,
  attackTiles: null,
  targetIds: new Set(),
  pathPreview: null,
  forecast: null,
  skillMode: false,
  threatOn: false,
  threatSet: null,
  anims: new Map(),
  particles: [],
  floaters: [],
  projectiles: [],
  log: [],
  banner: null,
  helpOn: false,
  muted: false,
  busy: false,
  canUndo: false,
  canSeize: false,
  actingId: null,
  hoverInfo: null,
  message: '',
  endText: '',
};
let roster = null;
let preMove = null; // {unitId, x, y} for undo
view.forecastArmed = false;
const frozen = params.has('shot');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, frozen ? 0 : ms));
const unitById = (id) => view.battle.units.find((u) => u.id === id);
const selected = () => unitById(view.selectedId);

function logLine(str) {
  view.log.push(str);
  if (view.log.length > 30) view.log.shift();
  statusEl.textContent = str;
}

function showBanner(title, sub = '', seconds = 1.6) {
  view.banner = { title, sub, alpha: 1, until: view.time + seconds };
}

function burst(px, py, colors, count = 16, speed = 130) {
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const v = speed * (0.35 + rng() * 0.85);
    view.particles.push({
      px, py, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 50,
      size: 2 + rng() * 3.4, color: colors[i % colors.length],
      life: 0.55 + rng() * 0.4, maxLife: 0.9,
    });
  }
}

function floater(px, py, str, color = '#ffffff', size = 24) {
  view.floaters.push({ px, py, str, color, size, life: 1.15 });
}

// ---------- selection & targeting ----------
function refreshTargeting() {
  const unit = selected();
  view.moveTiles = null;
  view.attackTiles = null;
  view.targetIds = new Set();
  view.canUndo = !!(preMove && unit && preMove.unitId === unit.id && !unit.acted);
  view.canSeize = !!(unit && !unit.acted && view.battle.level.kind === 'seize'
    && terrainAt(view.battle, unit.x, unit.y).shrine && view.battle.phase === 'player');
  if (!unit || unit.acted || view.battle.phase !== 'player' || view.screen !== 'play') return;
  if (!unit.moved) view.moveTiles = reachable(view.battle, unit);
  const targets = targetsFrom(view.battle, unit, unit.x, unit.y, view.skillMode);
  view.targetIds = new Set(targets.map((t) => t.id));
  view.attackTiles = new Set(rangeTiles(view.battle, unit, unit.x, unit.y).map(([x, y]) => key(x, y)));
  // Only paint attack tiles that hold a target or ring the unit's reach when moved.
  if (!unit.moved && !view.skillMode) {
    view.attackTiles = new Set(targets.map((t) => key(t.x, t.y)));
  }
}

function selectUnit(unit, { quiet = false } = {}) {
  view.selectedId = unit?.id ?? null;
  view.inspectId = unit?.id ?? null;
  view.forecast = null;
  view.forecastArmed = false;
  view.skillMode = false;
  if (unit && !quiet) sfx.select();
  refreshTargeting();
  if (unit) {
    view.message = unit.acted
      ? `${unit.name} has acted.`
      : unit.moved
        ? `${unit.name}: strike a ringed target, use a skill, or Wait.`
        : `${unit.name}: click a blue tile to move, or a ringed target to strike from here.`;
  }
}

function nextHero() {
  const next = view.battle.units.find((u) => u.alive && u.side === 'player' && !u.acted);
  if (next) selectUnit(next, { quiet: true });
  else {
    view.selectedId = null;
    refreshTargeting();
    view.message = 'All heroes have acted — press E or End Turn when ready.';
  }
}

function armForecast(target) {
  const unit = selected();
  if (!unit) return;
  view.forecast = {
    attacker: unit, defender: target, skill: view.skillMode,
    fc: forecast(view.battle, unit, target, { skill: view.skillMode }),
  };
  view.forecastArmed = true;
  sfx.ui();
}

// ---------- animation ----------
async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  const points = path.map(([x, y]) => tileCenter(x, y));
  const perTile = 130;
  const start = performance.now();
  const total = perTile * (points.length - 1);
  await new Promise((resolve) => {
    const step = (now) => {
      const t = frozen ? 1 : Math.max(0, Math.min(1, (now - start) / total));
      const seg = Math.min(points.length - 2, Math.floor(t * (points.length - 1)));
      const local = t * (points.length - 1) - seg;
      const a = points[seg], b = points[seg + 1];
      view.anims.set(unit.id, {
        px: a.px + (b.px - a.px) * local,
        py: a.py + (b.py - a.py) * local - Math.sin(local * Math.PI) * 5,
      });
      if (t < 1) requestAnimationFrame(step);
      else { view.anims.delete(unit.id); resolve(); }
    };
    requestAnimationFrame(step);
  });
}

async function animateEvents(events, snapshot) {
  for (const ev of events) {
    const defender = unitById(ev.defenderId);
    const attacker = ev.attackerId ? unitById(ev.attackerId) : null;
    if (ev.type === 'levelup') {
      const { px, py } = tileCenter(defender?.x ?? 0, defender?.y ?? 0);
      floater(px, py - 58, `LEVEL ${ev.lvl}!`, '#ffd34d', 24);
      burst(px, py - 20, ['#ffd34d', '#fff3c4', '#7fd4ff'], 22, 110);
      sfx.levelup();
      logLine(`${defender?.name} reaches level ${ev.lvl}!`);
      await sleep(420);
      continue;
    }
    if (!defender) continue;
    const to = tileCenter(ev.toX, ev.toY);
    // lunge or projectile
    if (attacker && ev.type !== 'heal' && ev.type !== 'guard' && ev.type !== 'burn') {
      const from = tileCenter(ev.fromX, ev.fromY);
      const ranged = Math.abs(ev.fromX - ev.toX) + Math.abs(ev.fromY - ev.toY) > 1;
      if (ranged) {
        if (attacker.weapon === 'bow') sfx.bow(); else sfx.magic();
        const kind = attacker.weapon === 'bow' ? 'arrow' : 'magic';
        const start = performance.now();
        await new Promise((resolve) => {
          const step = (now) => {
            const t = frozen ? 1 : Math.max(0, Math.min(1, (now - start) / 300));
            const px = from.px + (to.px - from.px) * t;
            const py = from.py - 24 + (to.py - 24 - (from.py - 24)) * t - Math.sin(t * Math.PI) * 46;
            view.projectiles = [{ px, py, kind, angle: Math.atan2(to.py - from.py, to.px - from.px) }];
            if (t < 1) requestAnimationFrame(step);
            else { view.projectiles = []; resolve(); }
          };
          requestAnimationFrame(step);
        });
      } else {
        sfx.swing();
        const dx = Math.sign(to.px - from.px) * 17;
        const dy = Math.sign(to.py - from.py) * 10;
        view.anims.set(attacker.id, { px: from.px + dx, py: from.py + dy });
        await sleep(130);
        view.anims.delete(attacker.id);
      }
    }
    // apply the snapshot delta now so bars move with the blow
    if (snapshot?.has(defender.id)) {
      const snap = snapshot.get(defender.id);
      defender.hp = snap.hp;
      defender.alive = snap.alive;
    }
    if (ev.type === 'heal') {
      floater(to.px, to.py - 52, `+${ev.dmg}`, '#8df0a8', 25);
      burst(to.px, to.py - 22, ['#8df0a8', '#fff3c4'], 14, 80);
      sfx.heal();
    } else if (ev.type === 'guard') {
      floater(to.px, to.py - 52, 'GUARD', '#7fd4ff', 18);
      sfx.guard();
    } else if (ev.type === 'burn') {
      floater(to.px, to.py - 52, `-${ev.dmg} 🔥`, '#ff9a4c', 22);
      burst(to.px, to.py - 24, ['#f6782c', '#ffd34d'], 12, 90);
    } else if (!ev.hit) {
      floater(to.px, to.py - 52, 'MISS', '#cfd6dc', 22);
      sfx.miss();
    } else {
      view.anims.set(defender.id, { flash: true });
      floater(to.px, to.py - 56, ev.crit ? `${ev.dmg} CRIT!` : `-${ev.dmg}`,
        ev.crit ? '#ffd34d' : defender.side === 'player' ? '#ff9a7a' : '#ffffff', ev.crit ? 30 : 26);
      burst(to.px, to.py - 24, ev.type === 'skill' || ev.type === 'splash'
        ? ['#ff9a4c', '#ffd34d', '#c94f38'] : ['#e8dcc0', '#c94f38'], ev.crit ? 24 : 15, 140);
      if (ev.crit) sfx.crit(); else sfx.hit();
      await sleep(170);
      view.anims.delete(defender.id);
    }
    if (ev.killed || (defender.hp === 0 && !defender.alive)) {
      floater(to.px, to.py - 82, '☠', '#ff9a7a', 28);
      burst(to.px, to.py - 20, ['#8d8a80', '#5a5a55', '#e8dcc0'], 26, 120);
      sfx.death();
      logLine(`${defender.name} falls!`);
      view.anims.set(defender.id, { alpha: 0.25 });
      await sleep(330);
      view.anims.delete(defender.id);
    }
    await sleep(ev.type === 'splash' ? 90 : 190);
  }
}

function snapshotUnits() {
  return new Map(view.battle.units.map((u) => [u.id, { hp: u.hp, alive: u.alive }]));
}

/** Run an attack/skill with animation; snapshot keeps HP bars honest. */
async function performAttack(attacker, defender, useSkill) {
  view.busy = true;
  view.forecast = null;
  view.forecastArmed = false;
  const before = snapshotUnits();
  const events = resolveAttack(view.battle, attacker, defender, { skill: useSkill, rng });
  const after = snapshotUnits();
  // rewind to before, then let animateEvents apply each blow
  for (const u of view.battle.units) { const s = before.get(u.id); u.hp = s.hp; u.alive = s.alive; }
  const perEvent = new Map();
  // compute intermediate states by replaying event damage
  const sim = new Map([...before].map(([id, s]) => [id, { ...s }]));
  for (const ev of events) {
    if (ev.defenderId && sim.has(ev.defenderId) && ev.type !== 'levelup' && ev.type !== 'guard') {
      const s = sim.get(ev.defenderId);
      const unit = unitById(ev.defenderId);
      if (ev.type === 'heal') s.hp = Math.min(unit.maxHp, s.hp + ev.dmg);
      else if (ev.hit) s.hp = Math.max(0, s.hp - ev.dmg);
      s.alive = s.hp > 0;
      perEvent.set(ev, { ...s });
    }
  }
  const wrapped = events.map((ev) => ({ ...ev, _snap: perEvent.get(ev) }));
  const origAnimate = animateEvents;
  // monkey-free approach: temporarily patch snapshot map per event via closure list
  await animateEventsWithSnaps(wrapped);
  for (const u of view.battle.units) { const s = after.get(u.id); u.hp = s.hp; u.alive = s.alive; }
  attacker.acted = true;
  preMove = null;
  view.skillMode = false;
  view.busy = false;
  const skillName = useSkill ? SKILLS[attacker.skill].name : null;
  logLine(skillName ? `${attacker.name} unleashes ${skillName} on ${defender.name}.`
    : attacker.cls === 'mender' && defender.side === attacker.side
      ? `${attacker.name} mends ${defender.name}.`
      : `${attacker.name} strikes ${defender.name}.`);
  afterAction();
}

async function animateEventsWithSnaps(events) {
  for (const ev of events) {
    const snap = ev._snap ? new Map([[ev.defenderId, ev._snap]]) : null;
    await animateEvents([ev], snap);
  }
}

function afterAction() {
  refreshThreat();
  const end = checkEnd(view.battle);
  if (end) { finishBattle(end); return; }
  if (view.battle.phase === 'player') nextHero();
}

function refreshThreat() {
  if (view.threatOn) view.threatSet = threatTiles(view.battle);
}

function finishBattle(result) {
  const battle = view.battle;
  if (result === 'lose') {
    view.screen = 'lose';
    view.endText = battle.level.roundLimit && battle.round > battle.level.roundLimit
      ? 'The shrine flame gutters out in the dark. The Court holds the vale — this time.'
      : 'The thorn banner sinks into the mud. The vale will remember the attempt.';
    sfx.defeat();
    return;
  }
  roster = battle.units.filter((u) => u.side === 'player')
    .map((u) => ({ name: u.name, lvl: u.lvl, xp: u.xp, hpFrac: u.alive ? u.hp / u.maxHp : 0.35 }));
  if (battle.levelIdx >= 2) {
    view.screen = 'win';
    view.endText = `Malachar's crown cracks on the keep stones in round ${battle.round}. The ford runs clear, the shrine flame stands tall, and the thorn banner flies over a free vale.`;
    sfx.victory();
  } else {
    view.screen = 'chapter';
    view.endText = battle.levelIdx === 0
      ? `The ford is yours in round ${battle.round}. Beyond the thornwood, the Shrine of Embers waits — and the Court is already marching.`
      : `The shrine flame roars back to life in round ${battle.round}. One march remains: the Cinder Keep, and Malachar himself.`;
    sfx.victory();
  }
}

function startChapter(idx) {
  view.battle = createBattle(idx, roster);
  view.screen = 'play';
  view.log = [];
  view.selectedId = null;
  preMove = null;
  logLine(view.battle.level.intro);
  showBanner(view.battle.level.name, view.battle.level.objective, 2.2);
  sfx.turn();
  nextHero();
  refreshThreat();
}

// ---------- player actions ----------
async function moveSelectedTo(node) {
  const unit = selected();
  if (!unit || view.busy) return;
  view.busy = true;
  preMove = { unitId: unit.id, x: unit.x, y: unit.y };
  unit.x = node.x;
  unit.y = node.y;
  unit.moved = true;
  unit.movedDist = node.path.length - 1;
  view.forecast = null;
  view.forecastArmed = false;
  await animateMove(unit, node.path);
  view.busy = false;
  refreshTargeting();
  const targets = targetsFrom(view.battle, unit, unit.x, unit.y, view.skillMode);
  view.message = targets.length
    ? `${unit.name}: click a ringed target to see the forecast, or Wait.`
    : `${unit.name}: no target in range — Wait, Undo, or use a skill.`;
}

async function useSkillButton() {
  const unit = selected();
  if (!unit || unit.acted || view.busy) return;
  const skill = SKILLS[unit.skill];
  if (unit.energy < skill.cost) { view.message = `${unit.name} needs ${skill.cost}⚡ for ${skill.name}.`; return; }
  if (skill.kind === 'self') {
    view.busy = true;
    const events = resolveSelfSkill(view.battle, unit);
    await animateEvents(events, null);
    unit.acted = true;
    preMove = null;
    view.busy = false;
    logLine(`${unit.name} raises the Shieldwall.`);
    afterAction();
    return;
  }
  view.skillMode = !view.skillMode;
  view.forecast = null;
  view.forecastArmed = false;
  sfx.ui();
  refreshTargeting();
  view.message = view.skillMode
    ? `${skill.name}: click a ringed target. ${skill.desc}`
    : 'Skill cancelled.';
}

async function endTurn() {
  if (view.battle.phase !== 'player' || view.busy || view.screen !== 'play') return;
  view.busy = true;
  view.selectedId = null;
  view.forecast = null;
  view.moveTiles = null;
  view.attackTiles = null;
  view.targetIds = new Set();
  preMove = null;
  showBanner('ENEMY PHASE', 'The Cinder Court moves…', 1.3);
  sfx.enemyTurn();
  await sleep(900);
  const battle = view.battle;
  const phaseEvents = startPhase(battle, 'enemy');
  await animateEvents(phaseEvents, null);
  if (checkEnd(battle)) { view.busy = false; finishBattle(checkEnd(battle)); return; }

  const order = battle.units.filter((u) => u.alive && u.side === 'enemy').sort((a, b) => b.spd - a.spd);
  for (const enemy of order) {
    if (!enemy.alive) continue;
    view.actingId = enemy.id;
    view.inspectId = enemy.id;
    const plan = planEnemyAction(battle, enemy);
    if (plan && (plan.dest.x !== enemy.x || plan.dest.y !== enemy.y)) {
      enemy.x = plan.dest.x;
      enemy.y = plan.dest.y;
      enemy.moved = true;
      enemy.movedDist = plan.path.length - 1;
      await animateMove(enemy, plan.path);
    }
    if (plan?.targetId) {
      const target = unitById(plan.targetId);
      if (target?.alive) {
        view.busy = false; // performAttack manages its own lock
        await performAttack(enemy, target, plan.skill);
        view.busy = true;
        if (view.screen !== 'play') { view.actingId = null; view.busy = false; return; }
      }
    } else {
      enemy.acted = true;
      await sleep(160);
    }
    refreshThreat();
  }
  view.actingId = null;
  battle.round += 1;
  if (checkEnd(battle)) { view.busy = false; finishBattle(checkEnd(battle)); return; }
  const playerEvents = startPhase(battle, 'player');
  showBanner(`ROUND ${battle.round}`, 'Your move, banner-bearer.', 1.3);
  sfx.turn();
  await animateEvents(playerEvents, null);
  view.busy = false;
  if (checkEnd(battle)) { finishBattle(checkEnd(battle)); return; }
  logLine(`— Round ${battle.round} —`);
  nextHero();
  refreshThreat();
}

// ---------- input ----------
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (1280 / rect.width),
    y: (event.clientY - rect.top) * (720 / rect.height),
  };
}

function tileAtPos(pos) {
  const x = Math.floor((pos.x - BOARD.x) / BOARD.tile);
  const y = Math.floor((pos.y - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < W && y < H ? { x, y } : null;
}

function buttonAt(pos) {
  return getButtons(view).find((b) => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) ?? null;
}

async function pressButton(id) {
  if (view.helpOn) { view.helpOn = false; return; }
  switch (id) {
    case 'start': roster = null; startChapter(0); break;
    case 'help': view.helpOn = true; sfx.ui(); break;
    case 'mute': view.muted = !view.muted; setMuted(view.muted); break;
    case 'continue':
      if (view.screen === 'lose') startChapter(view.battle.levelIdx);
      else if (view.screen === 'win') { roster = null; startChapter(0); }
      else startChapter(view.battle.levelIdx + 1);
      break;
    case 'skill': await useSkillButton(); break;
    case 'wait': {
      const unit = selected();
      if (unit && !unit.acted && !view.busy) {
        unit.acted = true;
        preMove = null;
        logLine(`${unit.name} waits, watching the field.`);
        sfx.ui();
        afterAction();
      }
      break;
    }
    case 'undo': {
      const unit = selected();
      if (unit && preMove && preMove.unitId === unit.id && !unit.acted && !view.busy) {
        unit.x = preMove.x;
        unit.y = preMove.y;
        unit.moved = false;
        unit.movedDist = 0;
        preMove = null;
        view.forecast = null;
        view.forecastArmed = false;
        sfx.ui();
        refreshTargeting();
        view.message = `${unit.name} steps back. Choose again.`;
      }
      break;
    }
    case 'seize': {
      const unit = selected();
      if (unit && view.canSeize && !view.busy) {
        unit.acted = true;
        view.battle.seized = true;
        const { px, py } = tileCenter(unit.x, unit.y);
        burst(px, py - 30, ['#ffd34d', '#ff9a4c', '#fff3c4'], 36, 170);
        sfx.victory();
        logLine(`${unit.name} relights the Shrine of Embers!`);
        finishBattle('win');
      }
      break;
    }
    case 'threat':
      view.threatOn = !view.threatOn;
      refreshThreat();
      sfx.ui();
      view.message = view.threatOn ? 'Red tiles: where the Court can strike next phase.' : 'Threat range hidden.';
      break;
    case 'confirm':
      if (view.forecast && view.forecastArmed && !view.busy) {
        const { attacker, defender, skill } = view.forecast;
        await performAttack(attacker, defender, skill);
      }
      break;
    case 'endturn': await endTurn(); break;
    default: break;
  }
}

async function clickTile(tile) {
  if (view.screen !== 'play' || view.busy || view.battle.phase !== 'player') return;
  const unit = selected();
  const clicked = unitAt(view.battle, tile.x, tile.y);
  // confirm armed forecast by clicking the target again
  if (view.forecast && view.forecastArmed && clicked && clicked.id === view.forecast.defender.id) {
    const { attacker, defender, skill } = view.forecast;
    await performAttack(attacker, defender, skill);
    return;
  }
  if (clicked && unit && view.targetIds.has(clicked.id)) { armForecast(clicked); return; }
  if (clicked && clicked.side === 'player' && !clicked.acted) { selectUnit(clicked); return; }
  if (clicked) {
    view.inspectId = clicked.id;
    view.forecast = null;
    view.forecastArmed = false;
    sfx.ui();
    view.message = clicked.side === 'enemy'
      ? `${clicked.name} (${clicked.title}) — HP ${clicked.hp}/${clicked.maxHp}, range ${clicked.range.join('–')}.`
      : `${clicked.name} has already acted this round.`;
    return;
  }
  if (unit && !unit.moved && view.moveTiles?.has(key(tile.x, tile.y))) {
    await moveSelectedTo(view.moveTiles.get(key(tile.x, tile.y)));
    return;
  }
  view.forecast = null;
  view.forecastArmed = false;
}

canvas.addEventListener('pointermove', (event) => {
  const pos = canvasPos(event);
  view.hoverButton = buttonAt(pos)?.id ?? null;
  const tile = tileAtPos(pos);
  view.hover = tile;
  view.pathPreview = null;
  view.hoverInfo = null;
  if (tile && view.screen === 'play') {
    const unit = selected();
    if (unit && !unit.moved && view.moveTiles?.has(key(tile.x, tile.y))) {
      view.pathPreview = view.moveTiles.get(key(tile.x, tile.y)).path;
    }
    const hovered = unitAt(view.battle, tile.x, tile.y);
    const terr = terrainAt(view.battle, tile.x, tile.y);
    if (!view.forecastArmed) {
      const selUnit = selected();
      if (hovered && selUnit && view.targetIds.has(hovered.id)) {
        view.forecast = {
          attacker: selUnit, defender: hovered, skill: view.skillMode,
          fc: forecast(view.battle, selUnit, hovered, { skill: view.skillMode }),
        };
      } else if (view.forecast) {
        view.forecast = null;
      }
    }
    if (hovered && !view.forecast) {
      view.inspectId = hovered.id;
    }
    if (!view.forecast) {
      view.hoverInfo = {
        title: `${terr.name}${hovered ? ` — ${hovered.name}` : ''}`,
        body: [
          terr.def ? `+${terr.def} DEF` : null,
          terr.evade ? `${terr.evade}% evade` : null,
          terr.high ? '+1 range & +10 hit for ranged' : null,
          terr.heal ? `heals ${terr.heal} HP at phase start` : null,
          terr.water || terr.mountain || terr.lava ? 'impassable to ground units; flyers cross but cannot land' : null,
          terr.cost === 2 ? 'costs 2 movement' : null,
          hovered ? `${hovered.title}, HP ${hovered.hp}/${hovered.maxHp}, ATK ${hovered.atk}, DEF ${hovered.def}, range ${hovered.range.join('–')}` : null,
        ].filter(Boolean).join(' · ') || 'Open ground. No bonuses, no mercy either.',
      };
    }
  }
});

canvas.addEventListener('pointerdown', async (event) => {
  const pos = canvasPos(event);
  if (view.helpOn) { view.helpOn = false; return; }
  const button = buttonAt(pos);
  if (button) {
    if (button.enabled) await pressButton(button.id);
    return;
  }
  const tile = tileAtPos(pos);
  if (tile) await clickTile(tile);
});

canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  cancelOrUndo();
});

function cancelOrUndo() {
  if (view.helpOn) { view.helpOn = false; return; }
  if (view.forecast) { view.forecast = null; view.forecastArmed = false; return; }
  if (view.skillMode) { view.skillMode = false; refreshTargeting(); return; }
  const unit = selected();
  if (unit && preMove && preMove.unitId === unit.id && !unit.acted) { pressButton('undo'); return; }
  view.selectedId = null;
  refreshTargeting();
}

window.addEventListener('keydown', async (event) => {
  const k = event.key.toLowerCase();
  if (view.screen === 'title' && (k === 'enter' || k === ' ')) { event.preventDefault(); await pressButton('start'); return; }
  if ((view.screen === 'chapter' || view.screen === 'win' || view.screen === 'lose') && k === 'enter') { await pressButton('continue'); return; }
  if (k === 'h') { view.helpOn = !view.helpOn; return; }
  if (k === 'm') { await pressButton('mute'); return; }
  if (view.screen !== 'play') return;
  const cursor = view.hover ?? { x: selected()?.x ?? 0, y: selected()?.y ?? 0 };
  const moveCursor = (dx, dy) => {
    view.hover = {
      x: Math.max(0, Math.min(W - 1, cursor.x + dx)),
      y: Math.max(0, Math.min(H - 1, cursor.y + dy)),
    };
    const unit = selected();
    view.pathPreview = unit && !unit.moved && view.moveTiles?.has(key(view.hover.x, view.hover.y))
      ? view.moveTiles.get(key(view.hover.x, view.hover.y)).path : null;
  };
  switch (k) {
    case 'arrowleft': event.preventDefault(); moveCursor(-1, 0); break;
    case 'arrowright': event.preventDefault(); moveCursor(1, 0); break;
    case 'arrowup': event.preventDefault(); moveCursor(0, -1); break;
    case 'arrowdown': event.preventDefault(); moveCursor(0, 1); break;
    case 'w': await pressButton('wait'); break;
    case 'enter': case ' ':
      event.preventDefault();
      if (view.forecast && view.forecastArmed) await pressButton('confirm');
      else if (view.hover) await clickTile(view.hover);
      break;
    case 'tab': {
      event.preventDefault();
      const ready = view.battle.units.filter((u) => u.alive && u.side === 'player' && !u.acted);
      if (ready.length) {
        const idx = ready.findIndex((u) => u.id === view.selectedId);
        selectUnit(ready[(idx + 1) % ready.length]);
      }
      break;
    }
    case 'f': await pressButton('skill'); break;
    case 'u': await pressButton('undo'); break;
    case 't': await pressButton('threat'); break;
    case 'e': await pressButton('endturn'); break;
    case 'escape': cancelOrUndo(); break;
    default: break;
  }
});

// ---------- screenshot staging (?shot=cover|range|battle|boss) ----------
// Each scene poses real battle state through the same structures play uses.
function place(name, x, y, hp = null, energy = null) {
  const unit = view.battle.units.find((u) => u.name === name);
  if (!unit) return null;
  unit.x = x; unit.y = y;
  if (hp !== null) unit.hp = hp;
  if (energy !== null) unit.energy = energy;
  return unit;
}

function stageShot(name) {
  view.screen = 'play';
  view.log = [];
  if (name === 'boss') {
    view.battle = createBattle(2);
    view.battle.round = 4;
    place('Bram', 4, 4, 24, 2); place('Sella', 3, 5, 19, 2); place('Ivo', 6, 4, 22, 3);
    place('Kaia', 7, 3, 21, 2); place('Noor', 5, 5, 24, 1);
    place('Malachar', 5, 1, 41, 2);
    view.battle.units.filter((u) => u.side === 'player').forEach((u) => { u.lvl = 3; });
    view.threatOn = true;
    refreshThreat();
    logLine('Malachar raises his crown of cinders…');
    logLine('Kaia circles above the cinderflow.');
    const sella = view.battle.units.find((u) => u.name === 'Sella');
    sella.acted = true;
    selectUnit(sella, { quiet: true });
    view.hover = { x: 5, y: 1 };
    view.message = 'Defeat Malachar, the Cinder Tyrant. Red tiles are his court\'s reach.';
    return;
  }
  view.battle = createBattle(0);
  if (name === 'range') {
    view.battle.round = 3;
    place('Bram', 4, 3, 27, 2); place('Sella', 4, 2, 24, 3); place('Ivo', 3, 4, 18, 2);
    place('Kaia', 5, 1, 22, 1); place('Noor', 2, 5, 24, 2);
    const wraith = view.battle.units.find((u) => u.cls === 'wraith');
    wraith.x = 7; wraith.y = 2; wraith.hp = 17;
    const crossbow = view.battle.units.find((u) => u.cls === 'crossbow');
    crossbow.x = 8; crossbow.y = 4;
    const sella = view.battle.units.find((u) => u.name === 'Sella');
    sella.moved = true; sella.movedDist = 3;
    logLine('Sella takes the high ground above the ford.');
    selectUnit(sella, { quiet: true });
    view.skillMode = true;
    refreshTargeting();
    armForecast(wraith);
    view.hover = { x: 7, y: 2 };
    view.message = 'Piercing Shot from high ground: bows deal +5 to flyers.';
    return;
  }
  if (name === 'battle') {
    view.battle.round = 4;
    place('Bram', 4, 3, 22, 1); place('Sella', 3, 5, 17, 2); place('Ivo', 4, 4, 20, 0);
    place('Kaia', 6, 2, 19, 2); place('Noor', 3, 6, 24, 2);
    const raiders = view.battle.units.filter((u) => u.cls === 'raider');
    raiders[0].x = 6; raiders[0].y = 3; raiders[0].hp = 13; raiders[0].burn = 2;
    raiders[1].x = 6; raiders[1].y = 4; raiders[1].hp = 19; raiders[1].burn = 1;
    const brute = view.battle.units.find((u) => u.cls === 'brute');
    brute.x = 7; brute.y = 4; brute.hp = 29;
    const hexer = view.battle.units.find((u) => u.cls === 'hexer');
    hexer.x = 8; hexer.y = 5;
    const wraith = view.battle.units.find((u) => u.cls === 'wraith');
    wraith.x = 8; wraith.y = 1; wraith.hp = 15;
    logLine('Ivo unleashes Ember Nova on Raider.');
    logLine('Raider is Burning!');
    const kaia = view.battle.units.find((u) => u.name === 'Kaia');
    kaia.acted = true;
    view.battle.units.find((u) => u.name === 'Ivo').acted = true;
    selectUnit(kaia, { quiet: true });
    // frozen mid-blast: particles, floaters and a magic bolt in flight
    const c = tileCenter(6, 3);
    burst(c.px, c.py - 24, ['#ff9a4c', '#ffd34d', '#c94f38', '#fff3c4'], 60, 210);
    view.particles.forEach((p) => { p.px += p.vx * 0.22; p.py += p.vy * 0.22; p.life = p.maxLife * 0.8; });
    floater(c.px, c.py - 64, '-14', '#ffffff', 30);
    floater(tileCenter(6, 4).px, tileCenter(6, 4).py - 60, '-7', '#ffd9a0', 24);
    floater(tileCenter(4, 4).px, tileCenter(4, 4).py - 66, 'EMBER NOVA!', '#ffd34d', 22);
    const from = tileCenter(4, 4);
    view.projectiles = [{ px: (from.px + c.px) / 2, py: from.py - 78, kind: 'magic', angle: 0 }];
    view.hover = { x: 6, y: 3 };
    view.message = 'Ember Nova splashes neighbours and sets them Burning.';
    return;
  }
  // cover: mid-battle at the ford, Bram selected with move + strike options
  view.battle.round = 3;
  place('Bram', 5, 3, 26, 2); place('Sella', 3, 5, 21, 2); place('Ivo', 2, 4, 22, 3);
  place('Kaia', 4, 1, 24, 1); place('Noor', 2, 6, 24, 2);
  const raiders = view.battle.units.filter((u) => u.cls === 'raider');
  raiders[0].x = 6; raiders[0].y = 3; raiders[0].hp = 20;
  raiders[1].x = 7; raiders[1].y = 5; raiders[1].hp = 24;
  const brute = view.battle.units.find((u) => u.cls === 'brute');
  brute.x = 7; brute.y = 4; brute.hp = 33;
  const wraith = view.battle.units.find((u) => u.cls === 'wraith');
  wraith.x = 8; wraith.y = 1;
  const crossbow = view.battle.units.find((u) => u.cls === 'crossbow');
  crossbow.x = 9; crossbow.y = 2;
  const hexer = view.battle.units.find((u) => u.cls === 'hexer');
  hexer.x = 9; hexer.y = 6;
  logLine('Kaia dives on the Wraith — 9 damage!');
  logLine('The Court holds the far bank. Your move.');
  const bram = view.battle.units.find((u) => u.name === 'Bram');
  selectUnit(bram, { quiet: true });
  armForecast(raiders[0]);
  view.hover = { x: 6, y: 3 };
  view.message = 'Bram holds the bridge: red tiles strike, forecast before you commit.';
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!frozen) view.time += dt;
  for (const p of frozen ? [] : view.particles) {
    p.px += p.vx * dt;
    p.py += p.vy * dt;
    p.vy += 260 * dt;
    p.life -= dt;
  }
  if (!frozen) view.particles = view.particles.filter((p) => p.life > 0);
  for (const f of frozen ? [] : view.floaters) { f.py -= 34 * dt; f.life -= dt; }
  if (!frozen) view.floaters = view.floaters.filter((f) => f.life > 0);
  if (!frozen && view.banner && view.time > view.banner.until) {
    view.banner.alpha -= dt * 2.2;
    if (view.banner.alpha <= 0) view.banner = null;
  }
  draw(ctx, view);
  requestAnimationFrame(frame);
}

const shot = params.get('shot');
if (shot) {
  view.time = 2.35;
  stageShot(shot);
} else {
  logLine('Raise the thorn banner.');
}
requestAnimationFrame(frame);
