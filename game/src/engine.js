// Thornbanner Vale — pure tactics engine (no DOM, no rendering).
// Grid battles: Dijkstra movement over terrain costs, weapon/armour counters,
// terrain defence and evasion, energy skills, counterattacks, XP, and an
// enemy AI that scores every reachable tile against every target it could hit.
// main.js animates what this module decides; tools/selftest.mjs plays whole
// battles headlessly through the same functions.

export const W = 11;
export const H = 8;

export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, evade: 0 },
  R: { name: 'Old Road', cost: 1, def: 0, evade: 0 },
  F: { name: 'Thornwood', cost: 2, def: 2, evade: 15 },
  H: { name: 'High Ground', cost: 2, def: 1, evade: 5, high: true },
  W: { name: 'River', cost: Infinity, def: 0, evade: 0, water: true },
  M: { name: 'Crag', cost: Infinity, def: 0, evade: 0, mountain: true },
  B: { name: 'Stone Bridge', cost: 1, def: 0, evade: 0 },
  V: { name: 'Village', cost: 1, def: 2, evade: 10, heal: 5 },
  K: { name: 'Keep Stones', cost: 1, def: 3, evade: 10, heal: 4 },
  S: { name: 'Shrine of Embers', cost: 1, def: 2, evade: 10, heal: 4, shrine: true },
  L: { name: 'Cinderflow', cost: Infinity, def: 0, evade: 0, lava: true },
};

// weapon vs tag counters: the readable heart of the tactics.
export function counterBonus(attacker, defender) {
  const w = attacker.weapon;
  const tags = defender.tags;
  if ((w === 'spear' || w === 'bow') && tags.includes('flyer')) return { dmg: 5, label: 'Anti-air +5' };
  if (w === 'magic' && tags.includes('heavy')) return { dmg: 5, label: 'Melts armour +5' };
  if (w === 'axe' && defender.cls === 'warden') return { dmg: 4, label: 'Splits the shieldwall +4' };
  if (w === 'lance' && (tags.includes('caster') || tags.includes('healer'))) return { dmg: 4, label: 'Runs down casters +4' };
  if (w === 'dagger' && tags.includes('ranged')) return { dmg: 4, label: 'Slips inside the shot +4' };
  if (w === 'spear' && tags.includes('heavy')) return { dmg: 3, label: 'Finds the joints +3' };
  return { dmg: 0, label: '' };
}

export const CLASSES = {
  warden: { title: 'Thorn Warden', hp: 35, atk: 12, def: 6, spd: 5, move: 4, range: [1, 1], weapon: 'spear', tags: ['infantry'], skill: 'shieldwall' },
  ranger: { title: 'Vale Ranger', hp: 28, atk: 11, def: 4, spd: 7, move: 4, range: [2, 3], weapon: 'bow', tags: ['ranged'], skill: 'pierce' },
  adept: { title: 'Pyre Adept', hp: 26, atk: 13, def: 3, spd: 6, move: 3, range: [1, 2], weapon: 'magic', tags: ['caster', 'ranged'], skill: 'nova' },
  lancer: { title: 'Sky Lancer', hp: 30, atk: 11, def: 4, spd: 9, move: 6, range: [1, 1], weapon: 'lance', tags: ['flyer'], skill: 'dive', fly: true },
  mender: { title: 'Dawn Mender', hp: 28, atk: 8, def: 4, spd: 6, move: 4, range: [1, 2], weapon: 'staff', tags: ['healer', 'ranged'], skill: 'mend' },
  raider: { title: 'Cinder Raider', hp: 26, atk: 10, def: 4, spd: 6, move: 4, range: [1, 1], weapon: 'axe', tags: ['infantry'], skill: 'cleave' },
  crossbow: { title: 'Ash Crossbow', hp: 21, atk: 9, def: 2, spd: 5, move: 4, range: [2, 3], weapon: 'bow', tags: ['ranged'], skill: 'pierce' },
  hexer: { title: 'Cinder Hexer', hp: 20, atk: 10, def: 2, spd: 6, move: 3, range: [1, 2], weapon: 'magic', tags: ['caster', 'ranged'], skill: 'hexnova' },
  wraith: { title: 'Grave Wraith', hp: 22, atk: 9, def: 2, spd: 9, move: 6, range: [1, 1], weapon: 'dagger', tags: ['flyer'], skill: 'gravedive', fly: true },
  brute: { title: 'Cinder Brute', hp: 34, atk: 11, def: 6, spd: 3, move: 3, range: [1, 1], weapon: 'axe', tags: ['heavy'], skill: 'slam' },
  tyrant: { title: 'Cinder Tyrant', hp: 50, atk: 13, def: 6, spd: 6, move: 4, range: [1, 2], weapon: 'magic', tags: ['heavy', 'caster', 'boss'], skill: 'cindernova' },
};

export const SKILLS = {
  shieldwall: { name: 'Shieldwall', cost: 2, kind: 'self', desc: 'Bram and adjacent allies gain Guard (+4 DEF) until next turn.' },
  pierce: { name: 'Piercing Shot', cost: 2, kind: 'target', bonus: 4, desc: '+4 damage, ignores terrain defence, no counterattack.' },
  nova: { name: 'Ember Nova', cost: 2, kind: 'aoe', bonus: 2, desc: '+2 damage to the target, half to enemies beside it, sets them Burning.' },
  dive: { name: 'Banner Dive', cost: 2, kind: 'target', desc: '+2 damage per tile flown this turn (max +8), no counterattack.' },
  mend: { name: 'Radiant Mend', cost: 2, kind: 'heal', desc: 'Restore 16 HP to an ally and cleanse Burning.' },
  cleave: { name: 'Rending Cleave', cost: 2, kind: 'target', bonus: 4, desc: '+4 damage.' },
  hexnova: { name: 'Hex Nova', cost: 2, kind: 'aoe', bonus: 2, desc: '+2 damage, splash to neighbours, sets them Burning.' },
  gravedive: { name: 'Grave Dive', cost: 2, kind: 'target', desc: '+2 damage per tile flown this turn (max +8).' },
  slam: { name: 'Keepbreaker Slam', cost: 2, kind: 'target', bonus: 5, desc: '+5 damage and breaks Guard.' },
  cindernova: { name: 'Cinder Nova', cost: 2, kind: 'aoe', bonus: 3, desc: '+3 damage, heavy splash, sets targets Burning.' },
};

export const LEVELS = [
  {
    name: 'Chapter I — The Ember Ford',
    objective: 'Rout the Cinder Court raiders',
    kind: 'rout',
    intro: 'Raiders of the Cinder Court hold the far bank. Cross the ford, use the thornwood, and break them.',
    map: [
      '..F..W..F..',
      '.F...W...F.',
      '....HW..M..',
      '..F.RB.F...',
      '.V..RB..F..',
      '....HW...F.',
      '.F...W..M..',
      '..F..W.....',
    ],
    players: [['warden', 'Bram', 1, 3], ['ranger', 'Sella', 1, 5], ['adept', 'Ivo', 0, 4], ['lancer', 'Kaia', 2, 1], ['mender', 'Noor', 0, 6]],
    enemies: [['raider', 'Raider', 8, 3], ['raider', 'Raider', 9, 5], ['crossbow', 'Crossbow', 10, 2], ['hexer', 'Hexer', 9, 6], ['wraith', 'Wraith', 8, 1], ['brute', 'Brute', 7, 4]],
  },
  {
    name: 'Chapter II — Shrine of Embers',
    objective: 'Seize the Shrine (stand on it, choose Seize) — or rout them',
    kind: 'seize',
    roundLimit: 12,
    intro: 'The shrine flame must be relit before the Court snuffs it. Twelve rounds, then the dark wins.',
    map: [
      '..M..S..M..',
      '.F..FFF..F.',
      '..F.H.H.F..',
      '.W...R...W.',
      '.W.F.R.F.W.',
      '....R.R....',
      '.F..R.R..F.',
      '..V.....V..',
    ],
    players: [['warden', 'Bram', 4, 7], ['ranger', 'Sella', 2, 6], ['adept', 'Ivo', 6, 7], ['lancer', 'Kaia', 8, 6], ['mender', 'Noor', 5, 6]],
    enemies: [['raider', 'Shrine Guard', 4, 1], ['raider', 'Shrine Guard', 6, 1], ['crossbow', 'Crossbow', 3, 2], ['hexer', 'Hexer', 7, 2], ['wraith', 'Wraith', 1, 3], ['wraith', 'Wraith', 9, 3], ['brute', 'Brute', 5, 2]],
  },
  {
    name: 'Chapter III — The Cinder Keep',
    objective: 'Defeat Malachar, the Cinder Tyrant',
    kind: 'boss',
    intro: 'Malachar waits on the keep stones, ringed by cinderflow. End the Court here, under the thorn banner.',
    map: [
      '.M..KKK..M.',
      '..F.KVK.F..',
      '.F..LLL..F.',
      '..H.L.L.H..',
      '.F...R...F.',
      '..F.RRR.F..',
      '.V..R.R..V.',
      '....R.R....',
    ],
    players: [['warden', 'Bram', 4, 7], ['ranger', 'Sella', 2, 6], ['adept', 'Ivo', 6, 7], ['lancer', 'Kaia', 8, 6], ['mender', 'Noor', 5, 6]],
    enemies: [['tyrant', 'Malachar', 5, 1], ['brute', 'Brute', 4, 1], ['brute', 'Brute', 6, 1], ['hexer', 'Hexer', 3, 0], ['crossbow', 'Crossbow', 7, 0], ['wraith', 'Wraith', 1, 2], ['wraith', 'Wraith', 9, 2], ['raider', 'Raider', 5, 4]],
  },
];

let nextId = 1;
export function makeUnit(cls, name, side, x, y, carry = null) {
  const c = CLASSES[cls];
  const lvl = carry?.lvl ?? 1;
  const maxHp = c.hp + (lvl - 1) * 3;
  return {
    id: nextId++, cls, name, side, x, y,
    title: c.title, weapon: c.weapon, tags: [...c.tags], fly: !!c.fly,
    lvl, xp: carry?.xp ?? 0,
    maxHp, hp: carry ? Math.min(maxHp, Math.max(8, Math.round(carry.hpFrac * maxHp) + 10)) : maxHp,
    atk: c.atk + (lvl - 1), def: c.def + Math.floor((lvl - 1) / 2), spd: c.spd,
    move: c.move, range: [...c.range], skill: c.skill,
    energy: side === 'player' ? 1 : 0, acted: false, moved: false, movedDist: 0,
    guard: false, burn: 0, alive: true,
  };
}

export function createBattle(levelIdx, roster = null) {
  const level = LEVELS[levelIdx];
  const units = [];
  for (const [cls, name, x, y] of level.players) {
    const carry = roster?.find((r) => r.name === name) ?? null;
    units.push(makeUnit(cls, name, 'player', x, y, carry));
  }
  for (const [cls, name, x, y] of level.enemies) units.push(makeUnit(cls, name, 'enemy', x, y));
  return {
    levelIdx, level, units, round: 1, phase: 'player',
    seized: false, log: [], over: null,
  };
}

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const terrainAt = (battle, x, y) => TERRAIN[battle.level.map[y][x]];
export const unitAt = (battle, x, y) => battle.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
export const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

function passable(battle, unit, x, y, ignoreUnits = false) {
  if (!inBounds(x, y)) return false;
  const t = terrainAt(battle, x, y);
  if (!unit.fly && !Number.isFinite(t.cost)) return false;
  if (!ignoreUnits) {
    const other = unitAt(battle, x, y);
    if (other && other.id !== unit.id && other.side !== unit.side) return false;
  }
  return true;
}

function landable(battle, unit, x, y) {
  const t = terrainAt(battle, x, y);
  if (!Number.isFinite(t.cost)) return false; // nobody ends a turn in the river
  const other = unitAt(battle, x, y);
  return !other || other.id === unit.id;
}

/** Dijkstra over terrain costs. Returns Map key -> {x,y,cost,path:[[x,y],...]}. */
export function reachable(battle, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!passable(battle, unit, nx, ny)) continue;
      const step = unit.fly ? 1 : terrainAt(battle, nx, ny).cost;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, [nx, ny]] };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  for (const [k, node] of [...best]) if (!landable(battle, unit, node.x, node.y)) best.delete(k);
  return best;
}

/** Tiles a unit could strike from (x,y): its range ring, +1 max range on high ground for ranged weapons. */
export function rangeTiles(battle, unit, x, y) {
  const [min, baseMax] = unit.range;
  const max = baseMax + (baseMax > 1 && terrainAt(battle, x, y).high ? 1 : 0);
  const tiles = [];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const d = dist(x, y, tx, ty);
    if (d >= min && d <= max) tiles.push([tx, ty]);
  }
  return tiles;
}

export function targetsFrom(battle, unit, x, y, skill = false) {
  const tiles = new Set(rangeTiles(battle, unit, x, y).map(([tx, ty]) => key(tx, ty)));
  const healMode = unit.cls === 'mender';
  return battle.units.filter((u) => {
    if (!u.alive || u.id === unit.id || !tiles.has(key(u.x, u.y))) return false;
    return healMode ? u.side === unit.side : u.side !== unit.side;
  });
}

function strikeStats(battle, attacker, defender, { fromX, fromY, bonus = 0, ignoreTerrain = false, movedDist = 0 }) {
  const counter = counterBonus(attacker, defender);
  const terr = ignoreTerrain ? { def: 0, evade: 0 } : terrainAt(battle, defender.x, defender.y);
  const guardDef = defender.guard ? 4 : 0;
  const dmg = Math.max(1, attacker.atk + bonus + counter.dmg - defender.def - terr.def - guardDef);
  let hit = 92 - terr.evade + (terrainAt(battle, fromX, fromY).high ? 10 : 0);
  if (defender.tags.includes('flyer') && attacker.weapon !== 'bow' && attacker.weapon !== 'spear') hit -= 8;
  hit = Math.max(55, Math.min(100, hit));
  const crit = attacker.spd - defender.spd >= 4 ? 18 : attacker.spd - defender.spd >= 2 ? 8 : 0;
  return { dmg, hit, crit, counterLabel: counter.label, movedDist };
}

export function forecast(battle, attacker, defender, opts = {}) {
  const fromX = opts.fromX ?? attacker.x, fromY = opts.fromY ?? attacker.y;
  const skill = opts.skill ? SKILLS[attacker.skill] : null;
  let bonus = skill?.bonus ?? 0;
  if (skill && (attacker.skill === 'dive' || attacker.skill === 'gravedive')) bonus = Math.min(8, (opts.movedDist ?? attacker.movedDist) * 2);
  const main = strikeStats(battle, attacker, defender, {
    fromX, fromY, bonus, ignoreTerrain: attacker.skill === 'pierce' && !!skill,
  });
  let counter = null;
  const noCounter = skill && (attacker.skill === 'pierce' || attacker.skill === 'dive');
  if (!noCounter && defender.cls !== 'mender') {
    const d = dist(fromX, fromY, defender.x, defender.y);
    const [min, max] = defender.range;
    const maxR = max + (max > 1 && terrainAt(battle, defender.x, defender.y).high ? 1 : 0);
    if (d >= min && d <= maxR) {
      counter = strikeStats(battle, defender, { ...attacker, x: fromX, y: fromY }, { fromX: defender.x, fromY: defender.y });
    }
  }
  return { ...main, counter, skillName: skill?.name ?? null, lethal: main.dmg >= defender.hp };
}

function gainXp(unit, amount, events) {
  if (unit.side !== 'player' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.lvl += 1;
    unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 6);
    unit.atk += 1; if (unit.lvl % 2 === 1) unit.def += 1;
    events.push({ type: 'levelup', unitId: unit.id, lvl: unit.lvl });
  }
}

function dealDamage(battle, attacker, defender, stats, rng, events, kind) {
  const roll = rng() * 100;
  const hit = roll < stats.hit;
  let dmg = 0, crit = false;
  if (hit) {
    crit = rng() * 100 < stats.crit;
    dmg = crit ? Math.round(stats.dmg * 1.6) : stats.dmg;
    defender.hp = Math.max(0, defender.hp - dmg);
    defender.energy = Math.min(3, defender.energy + 1);
    if (defender.hp === 0) defender.alive = false;
  }
  events.push({
    type: kind, attackerId: attacker.id, defenderId: defender.id,
    hit, crit, dmg, killed: hit && !defender.alive,
    fromX: attacker.x, fromY: attacker.y, toX: defender.x, toY: defender.y,
    weapon: attacker.weapon,
  });
  if (hit) gainXp(attacker, defender.alive ? 12 : 38, events);
  return hit;
}

/**
 * Resolve one unit's attack or skill against a target. Mutates the battle and
 * returns animation/log events. Caller sets acted/moved and checks checkEnd.
 */
export function resolveAttack(battle, attacker, defender, { skill = false, rng = Math.random } = {}) {
  const events = [];
  const sk = skill ? SKILLS[attacker.skill] : null;
  if (skill) attacker.energy -= sk.cost;
  attacker.energy = Math.min(3, attacker.energy + 1);

  if (attacker.cls === 'mender' && defender.side === attacker.side) {
    const amount = skill ? 16 : 10;
    const healed = Math.min(amount, defender.maxHp - defender.hp);
    defender.hp += healed;
    if (skill) defender.burn = 0;
    events.push({ type: 'heal', attackerId: attacker.id, defenderId: defender.id, dmg: healed, hit: true, fromX: attacker.x, fromY: attacker.y, toX: defender.x, toY: defender.y, weapon: 'staff' });
    gainXp(attacker, 18, events);
    return events;
  }

  if (skill && attacker.skill === 'slam') defender.guard = false;
  const fc = forecast(battle, attacker, defender, { skill });
  const hit = dealDamage(battle, attacker, defender, fc, rng, events, skill ? 'skill' : 'strike');

  if (skill && sk.kind === 'aoe' && hit) {
    if (defender.alive) defender.burn = Math.max(defender.burn, 2);
    for (const other of battle.units) {
      if (!other.alive || other.id === defender.id || other.side === attacker.side) continue;
      if (dist(other.x, other.y, defender.x, defender.y) !== 1) continue;
      const splash = { dmg: Math.max(1, Math.floor(fc.dmg / 2)), hit: 100, crit: 0 };
      dealDamage(battle, attacker, other, splash, rng, events, 'splash');
      if (other.alive) other.burn = Math.max(other.burn, 2);
    }
  }

  if (defender.alive && fc.counter) {
    dealDamage(battle, defender, attacker, fc.counter, rng, events, 'counter');
  }
  return events;
}

export function resolveSelfSkill(battle, unit) {
  const events = [];
  unit.energy -= SKILLS[unit.skill].cost;
  if (unit.skill === 'shieldwall') {
    for (const ally of battle.units) {
      if (ally.alive && ally.side === unit.side && dist(ally.x, ally.y, unit.x, unit.y) <= 1) {
        ally.guard = true;
        events.push({ type: 'guard', defenderId: ally.id, toX: ally.x, toY: ally.y, dmg: 0, hit: true });
      }
    }
  }
  gainXp(unit, 10, events);
  return events;
}

/** Start of a side's phase: refresh actions, terrain healing, burn ticks, guard expiry. */
export function startPhase(battle, side) {
  const events = [];
  battle.phase = side;
  for (const unit of battle.units) {
    if (!unit.alive || unit.side !== side) continue;
    unit.acted = false; unit.moved = false; unit.movedDist = 0;
    unit.guard = false;
    const terr = terrainAt(battle, unit.x, unit.y);
    if (terr.heal && unit.hp < unit.maxHp) {
      const healed = Math.min(terr.heal, unit.maxHp - unit.hp);
      unit.hp += healed;
      events.push({ type: 'heal', defenderId: unit.id, dmg: healed, hit: true, toX: unit.x, toY: unit.y, terrain: true });
    }
    if (unit.burn > 0) {
      unit.burn -= 1;
      unit.hp = Math.max(0, unit.hp - 2);
      if (unit.hp === 0) unit.alive = false;
      events.push({ type: 'burn', defenderId: unit.id, dmg: 2, hit: true, toX: unit.x, toY: unit.y, killed: !unit.alive });
    }
  }
  return events;
}

export function checkEnd(battle) {
  const players = battle.units.filter((u) => u.side === 'player' && u.alive);
  const enemies = battle.units.filter((u) => u.side === 'enemy' && u.alive);
  if (players.length === 0) return 'lose';
  if (battle.seized) return 'win';
  if (battle.level.kind === 'boss' && !enemies.some((u) => u.tags.includes('boss'))) return 'win';
  if (enemies.length === 0) return 'win';
  if (battle.level.roundLimit && battle.round > battle.level.roundLimit) return 'lose';
  return null;
}

/** Every tile any enemy could strike next phase (move + range), for the threat overlay. */
export function threatTiles(battle) {
  const tiles = new Set();
  for (const enemy of battle.units) {
    if (!enemy.alive || enemy.side !== 'enemy') continue;
    for (const node of reachable(battle, enemy).values()) {
      for (const [tx, ty] of rangeTiles(battle, enemy, node.x, node.y)) tiles.add(key(tx, ty));
    }
  }
  return tiles;
}

function shrineTile(battle) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (battle.level.map[y][x] === 'S') return { x, y };
  return null;
}

/**
 * Enemy AI: score every (destination, target, skill?) combination by expected
 * damage, kills, counter risk, terrain, and objective pressure; otherwise
 * advance toward the nearest player (or guard the shrine / keep).
 */
export function planEnemyAction(battle, unit) {
  const reach = reachable(battle, unit);
  const shrine = shrineTile(battle);
  const boss = unit.tags.includes('boss');
  const players = battle.units.filter((u) => u.alive && u.side === 'player');
  const nearestPlayerDist = Math.min(...players.map((p) => dist(unit.x, unit.y, p.x, p.y)));
  // The Tyrant holds the keep until the banner gets close.
  const holdPosition = boss && nearestPlayerDist > 4 && battle.round < 3;

  let best = null;
  const consider = (plan) => { if (!best || plan.score > best.score) best = plan; };

  for (const node of reach.values()) {
    if (holdPosition && dist(node.x, node.y, unit.x, unit.y) > 1) continue;
    const terr = terrainAt(battle, node.x, node.y);
    const movedDist = node.path.length - 1;
    const targets = targetsFrom(battle, { ...unit, x: node.x, y: node.y }, node.x, node.y);
    for (const target of targets) {
      for (const useSkill of [false, true]) {
        if (useSkill && (unit.energy < SKILLS[unit.skill].cost || SKILLS[unit.skill].kind === 'self' || SKILLS[unit.skill].kind === 'heal')) continue;
        const ghost = { ...unit, x: node.x, y: node.y, movedDist };
        const fc = forecast(battle, ghost, target, { skill: useSkill, fromX: node.x, fromY: node.y, movedDist });
        let score = (fc.dmg * fc.hit) / 100 * 2 + (fc.lethal ? 26 : 0);
        score += (1 - target.hp / target.maxHp) * 4; // focus the wounded
        if (target.cls === 'mender') score += 2;
        if (shrine && target.x === shrine.x && target.y === shrine.y) score += 30; // never let them seize
        if (fc.counter) score -= (fc.counter.dmg * fc.counter.hit) / 100 * 1.15;
        if (useSkill) score += 3;
        score += terr.def * 1.4 + terr.evade / 12;
        // ranged units dislike ending next to melee
        if (unit.range[1] > 1 && players.some((p) => p.range[1] === 1 && dist(p.x, p.y, node.x, node.y) === 1)) score -= 4;
        consider({ path: node.path, dest: { x: node.x, y: node.y }, targetId: target.id, skill: useSkill, score });
      }
    }
    // No attack from here: value closing distance / holding ground.
    let advance = -Math.min(...players.map((p) => dist(node.x, node.y, p.x, p.y))) * 2.2;
    if (shrine && battle.level.kind === 'seize') advance += -dist(node.x, node.y, shrine.x, shrine.y) * 0.9;
    if (boss) advance += terr.def * 3 - dist(node.x, node.y, 5, 1) * 1.2;
    advance += terr.def * 1.2 + terr.evade / 15;
    if (node.x === unit.x && node.y === unit.y) advance += holdPosition ? 6 : 0;
    consider({ path: node.path, dest: { x: node.x, y: node.y }, targetId: null, skill: false, score: advance });
  }
  return best;
}

/** Turn-order strip data: who acts, in order, this round. */
export function turnOrder(battle) {
  const players = battle.units.filter((u) => u.alive && u.side === 'player')
    .sort((a, b) => Number(a.acted) - Number(b.acted) || b.spd - a.spd);
  const enemies = battle.units.filter((u) => u.alive && u.side === 'enemy')
    .sort((a, b) => b.spd - a.spd);
  return battle.phase === 'player' ? [...players, ...enemies] : [...enemies, ...players];
}
