// Headless logic self-test: plays whole battles through engine.js with a
// greedy stand-in player, and asserts the rules the screenshots promise.
// Run: node tools/selftest.mjs
import {
  createBattle, reachable, targetsFrom, forecast, resolveAttack, resolveSelfSkill,
  startPhase, checkEnd, threatTiles, planEnemyAction, terrainAt, counterBonus, key, dist,
} from '../game/src/engine.js';

let passed = 0;
function check(name, cond) {
  if (!cond) { console.error(`FAIL: ${name}`); process.exitCode = 1; }
  else { passed++; console.log(`ok: ${name}`); }
}
function mulberry(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- unit rules ---
{
  const b = createBattle(0);
  const bram = b.units.find((u) => u.name === 'Bram');
  const reach = reachable(b, bram);
  check('ground unit cannot end in the river', ![...reach.values()].some((n) => terrainAt(b, n.x, n.y).water));
  const kaia = b.units.find((u) => u.name === 'Kaia');
  const flyReach = reachable(b, kaia);
  check('flyer crosses more ground than infantry', flyReach.size > reach.size);
  const wraith = b.units.find((u) => u.cls === 'wraith');
  check('spear counters flyers (+5)', counterBonus(bram, wraith).dmg === 5);
  const ivo = b.units.find((u) => u.name === 'Ivo');
  const brute = b.units.find((u) => u.cls === 'brute');
  check('magic counters heavy armour (+5)', counterBonus(ivo, brute).dmg === 5);
  check('threat tiles cover enemy reach', threatTiles(b).size > 30);

  // forecast + counterattack
  bram.x = 6; bram.y = 3;
  const raider = b.units.find((u) => u.cls === 'raider');
  raider.x = 7; raider.y = 3;
  const fc = forecast(b, bram, raider);
  check('melee forecast includes a counterattack', !!fc.counter && fc.dmg > 0 && fc.hit >= 55);
  const sella = b.units.find((u) => u.name === 'Sella');
  sella.x = 4; sella.y = 2; // high ground
  const fcBow = forecast(b, sella, wraith);
  check('bow vs flyer forecast shows Anti-air', fcBow.counterLabel.includes('Anti-air'));
  const rng = mulberry(42);
  const hpBefore = raider.hp;
  const events = resolveAttack(b, bram, raider, { rng });
  check('attack resolves with events', events.length >= 1 && (raider.hp < hpBefore || !events[0].hit));

  // skill energy + shieldwall
  bram.energy = 2;
  const guardEvents = resolveSelfSkill(b, bram);
  check('shieldwall guards self and spends energy', bram.guard && bram.energy === 0 && guardEvents.length >= 1);
  // mender heals instead of harming
  const noor = b.units.find((u) => u.name === 'Noor');
  bram.hp = 10; noor.x = bram.x; noor.y = bram.y + 1;
  const healEvents = resolveAttack(b, noor, bram, { rng });
  check('mender heals an ally', healEvents[0].type === 'heal' && bram.hp > 10);
}

// --- seize + boss win conditions ---
{
  const b = createBattle(1);
  b.seized = true;
  check('seizing the shrine wins chapter II', checkEnd(b) === 'win');
  const b3 = createBattle(2);
  const boss = b3.units.find((u) => u.tags.includes('boss'));
  boss.alive = false; boss.hp = 0;
  check('killing Malachar wins chapter III with minions alive', checkEnd(b3) === 'win');
  const b2 = createBattle(1);
  b2.round = 13;
  check('round limit loses chapter II', checkEnd(b2) === 'lose');
}

// --- full simulated battles (greedy player vs the real enemy AI) ---
function greedyPlayerTurn(battle, rng) {
  for (const unit of battle.units.filter((u) => u.alive && u.side === 'player')) {
    if (checkEnd(battle)) return;
    if (battle.level.kind === 'seize' && terrainAt(battle, unit.x, unit.y).shrine) {
      battle.seized = true; unit.acted = true; return;
    }
    let best = null;
    const threat = threatTiles(battle);
    for (const node of reachable(battle, unit).values()) {
      const danger = threat.has(key(node.x, node.y)) ? (unit.hp < unit.maxHp * 0.45 ? 9 : 3.5) : 0;
      const ghost = { ...unit, x: node.x, y: node.y, movedDist: node.path.length - 1 };
      for (const target of targetsFrom(battle, ghost, node.x, node.y)) {
        for (const useSkill of [false, true]) {
          if (useSkill && unit.energy < 2) continue;
          if (unit.cls === 'mender' && target.hp > target.maxHp - 6) continue;
          const fc = unit.cls === 'mender'
            ? { dmg: useSkill ? 16 : 10, hit: 100, lethal: false, counter: null }
            : forecast(battle, ghost, target, { skill: useSkill, fromX: node.x, fromY: node.y, movedDist: ghost.movedDist });
          let score = (fc.dmg * fc.hit) / 100 * 2 + (fc.lethal ? 30 : 0) - danger + terrainAt(battle, node.x, node.y).def * 1.5;
          if (fc.counter) score -= (fc.counter.dmg * fc.counter.hit) / 100;
          if (battle.level.kind === 'seize') score -= dist(node.x, node.y, 5, 0) * 0.4;
          if (!best || score > best.score) best = { node, target, useSkill, score };
        }
      }
      // advance option
      const enemies = battle.units.filter((u) => u.alive && u.side === 'enemy');
      let advance = -Math.min(...enemies.map((e) => dist(node.x, node.y, e.x, e.y))) * 2 - danger + terrainAt(battle, node.x, node.y).def * 1.5;
      if (battle.level.kind === 'seize') advance -= dist(node.x, node.y, 5, 0) * 1.6;
      if (terrainAt(battle, node.x, node.y).shrine) advance += 40;
      if (!best || advance > best.score) best = { node, target: null, useSkill: false, score: advance };
    }
    if (!best) continue;
    unit.x = best.node.x; unit.y = best.node.y;
    unit.moved = true; unit.movedDist = best.node.path.length - 1;
    if (best.target?.alive) resolveAttack(battle, unit, best.target, { skill: best.useSkill, rng });
    else if (unit.skill === 'shieldwall' && unit.energy >= 2 && rng() < 0.5) resolveSelfSkill(battle, unit);
    unit.acted = true;
  }
}

for (let level = 0; level < 3; level++) {
  for (const seed of [7, 1234]) {
    const rng = mulberry(seed + level * 100);
    const battle = createBattle(level);
    let result = null;
    for (let round = 1; round <= 40 && !result; round++) {
      battle.round = round;
      startPhase(battle, 'player');
      greedyPlayerTurn(battle, rng);
      result = checkEnd(battle);
      if (result) break;
      startPhase(battle, 'enemy');
      for (const enemy of battle.units.filter((u) => u.alive && u.side === 'enemy')) {
        const plan = planEnemyAction(battle, enemy);
        if (!plan) continue;
        enemy.x = plan.dest.x; enemy.y = plan.dest.y;
        enemy.movedDist = plan.path.length - 1;
        const target = battle.units.find((u) => u.id === plan.targetId);
        if (target?.alive) resolveAttack(battle, enemy, target, { skill: plan.skill, rng });
        enemy.acted = true;
        result = checkEnd(battle);
        if (result) break;
      }
      result = result ?? checkEnd(battle);
    }
    const heroes = battle.units.filter((u) => u.side === 'player' && u.alive).length;
    console.log(`chapter ${level + 1} seed ${seed}: ${result} in round ${battle.round}, heroes standing ${heroes}/5`);
    check(`chapter ${level + 1} seed ${seed} reaches an ending`, result === 'win' || result === 'lose');
  }
}

console.log(`\n${passed} checks passed${process.exitCode ? ' (with failures)' : ''}`);
