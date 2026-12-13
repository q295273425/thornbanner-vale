# Thornbanner Vale — design notes

**One line:** a three-chapter grid tactics campaign where every number is
shown before you commit — forecast, threat range, terrain, counters — so
losing feels like your plan, not the dice.

## The loop

1. **Your phase:** each of five heroes moves once (Dijkstra over terrain
   costs; forest and hills cost 2, rivers/crags/cinderflow block ground
   units, flyers cross but cannot land) and acts once: strike, skill,
   heal, seize, or wait. Undo is free until a hero acts.
2. **Forecast before commitment:** clicking a ringed target shows damage,
   hit %, crit %, the counterattack, and which weapon counter applies.
   Click again (or Strike/Enter) to commit; Esc backs out.
3. **Enemy phase:** the Cinder Court AI scores every reachable tile ×
   target × skill by expected damage, kills, counter risk, terrain and
   objective pressure (it focus-fires the wounded, guards the shrine,
   and the Tyrant holds his keep until you close in).
4. **Campaign carry-over:** XP and levels persist; wounds mend +10 HP
   between chapters. Chapter I rout, chapter II seize the shrine within
   12 rounds (or rout), chapter III kill Malachar.

## Systems

- **Counters:** spear/bow +5 vs flyers, magic +5 vs heavy armour, axe +4
  vs the Warden, lance +4 vs casters/healers, dagger +4 vs ranged,
  spear +3 vs heavy. Shown by name in the forecast.
- **Terrain:** thornwood +2 DEF/15% evade, high ground +1 DEF and for
  ranged units +1 range/+10 hit, village/keep/shrine heal at phase
  start, bridge/road plain.
- **Energy & skills:** max 3, skills cost 2 — Shieldwall (Guard aura),
  Piercing Shot (ignores terrain, no counter), Ember Nova (splash +
  Burning 2/round), Banner Dive (+2 per tile flown), Radiant Mend
  (heal 16 + cleanse). Enemies have mirrored skills (Cleave, Hex Nova,
  Grave Dive, Keepbreaker Slam, Cinder Nova).
- **Status:** Guard (+4 DEF), Burning (2 HP/round), acted greying,
  turn-order strip with live HP, threat-range overlay (`T`).

## Presentation

Canvas vector art only: five hero classes and six Court classes each with
distinct silhouette, weapon, headgear and side colours (teal/gold vs
crimson/charcoal), animated water, shrine flame, cinderflow, idle bob,
wing flap, move slides, lunges, arcing projectiles, hit flash, particles,
floating damage, banners, title/victory/defeat screens. WebAudio synth
for swings, bows, magic, heals, level-ups and phase horns. `?seed=`
replays the same dice; `?shot=cover|range|battle|boss` poses the
screenshot scenes through real battle state.

## Verification

`node tools/selftest.mjs` asserts movement/counter/forecast/skill/heal/
seize/boss/round-limit rules and plays all three chapters headlessly
(greedy stand-in player vs the real AI) to an ending on two seeds each.
