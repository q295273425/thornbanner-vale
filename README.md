# Thornbanner Vale

An original turn-based tactics campaign for the make.fun turn-based tactics
bounty. Five heroes of the Vale — Bram the Thorn Warden, Sella the Ranger,
Ivo the Pyre Adept, Kaia the Sky Lancer and Noor the Dawn Mender — march
against the Cinder Court across three chapters: rout the raiders at the
Ember Ford, relight the Shrine of Embers before the dark wins, and defeat
Malachar, the Cinder Tyrant, on his keep stones.

- **Readable tactics:** blue tiles move, red tiles strike. Every attack
  shows a forecast first — damage, hit %, crit %, counterattack, and the
  counter that applies (spears and bows +5 vs flyers, magic +5 vs heavy
  armour, axes split the shieldwall, lances run down casters).
- **Terrain matters:** thornwood gives +2 DEF and 15% evade but costs 2
  movement; high ground grants +1 range and +10 hit to ranged heroes;
  villages and keep stones heal; rivers, crags and cinderflow block ground
  units while flyers cross (but cannot land). Press `T` to see every tile
  the Court can strike next phase.
- **Energy skills:** attacking or being hit builds energy (max 3); skills
  cost 2 — Shieldwall, Piercing Shot, Ember Nova (splash + Burning),
  Banner Dive, Radiant Mend. The enemy AI uses its own skills, focus-fires
  the wounded, guards the shrine, and never lets you seize it for free.
- **A campaign that carries:** XP, levels and wounds persist between
  chapters (the wounded mend +10 HP on the march). Chapter II is a
  12-round race to seize the shrine; chapter III ends the moment Malachar
  falls, minions or not.
- **Controls:** mouse (click hero → blue tile → ringed target → click
  again to strike) or keyboard (arrow-key cursor, `Enter` confirm, `Tab`
  next hero, `F` skill, `W` wait, `U` undo move, `T` threat range,
  `E` end turn, `H` help, `M` mute). Add `?seed=anything` to replay the
  same dice.

All art is canvas paths and all sound is WebAudio synthesis — static
files, zero network requests, no external assets.

Play locally: `node serve.ts` then open http://localhost:8080
Hand in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
Logic self-test (plays whole battles headlessly): `node tools/selftest.mjs`

Source layout: `game/src/engine.js` (pure rules: Dijkstra movement,
counters, forecast, skills, enemy AI), `game/src/render.js` (terrain,
vector units, panels, turn-order strip, overlays), `game/src/main.js`
(flow, input, animation, `?shot=` screenshot staging),
`game/src/audio.js` (WebAudio synth), `tools/selftest.mjs` (headless
full-battle simulation and rule assertions).

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/q295273425/thornbanner-vale/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/q295273425/thornbanner-vale/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Built for the [make.fun turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
