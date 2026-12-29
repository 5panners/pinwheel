# Pinwheel: plan and goals

A 3D platformer across small worlds with their own gravity. You play Nib, a long-eared
star-keeper with a pinwheel backpack. Original characters, worlds and names; the
inspirations are planetoid gravity (Super Mario Galaxy) and gadgets, crates and
gliding (Ratchet & Clank).

## Pillars, in priority order
1. **Movement first.** Fixed 120 Hz simulation, interpolated rendering. Every number
   that defines the feel lives in `TUNE` in `js/player.js` and is measured by tests.
2. **Gravity anywhere.** Spheres, cubes, donuts, capsules, flat zones. Same controls on all.
3. **Controller is the main input.** Analog speed, rumble, pad-driven menus. Keyboard and touch are fallbacks.
4. **Eight worlds that each look and play differently**, unlocked in order, each harder than the last.
5. **Co-op is the same game.** Drop-in second player, split screen, shared progress.

## Movement goals (checked in `test/`)
| Goal | Target |
|---|---|
| Stick to full run | under 0.30 s |
| Full run to stop | under 0.30 s |
| Tap jump vs held jump | held at least 1.8x higher |
| Coyote time / jump buffer | 0.10 s / 0.13 s |
| Same jump height on flat, sphere, cube, donut | within 6% |
| Full lap of a small planet at run speed | never leaves the ground |
| Fastest fall onto thin floor | never tunnels |
| Riding moving and rotating platforms | no drift |

## Milestones
- [x] M1 Physics core, move set, tests, test course
- [x] M2 Character, animation, camera, renderer
- [x] M3 Level kit: pickups, crates, enemies, gadget, launch flowers
- [x] M4 Worlds: nature, mechanical, sci-fi, ice, confectionery, space, and a hub
- [x] M5 Split-screen co-op
- [x] M6 Sound, music, menus, saves, performance
- [x] M7 Playthrough checks, screenshot review, fixes
- [x] M8 Locked worlds, difficulty curve, a boss in every world, Egypt and Rome

## Unlock order and difficulty
Only the first gate starts open. Each star opens the next. `tier` in a world file sets how hard it is.
Later tiers have faster foes with shorter warnings, two-hit foes, burst-firing turrets and crumbling
platforms that drop sooner. Boss health and timing are in `TIER` in `js/bosses.js`.

| # | World | Boss | Hits | What the fight asks for |
|---|---|---|---|---|
| 1 | Mossback Meadow | Old Mossback | 3 | Jump shockwaves, dodge a slow charge |
| 2 | Sugarloaf Fair | The Gumball Baron | 3 | Weave through or smash rolling gumballs |
| 3 | Amberdune (Egypt) | Khepra the Sunroller | 3 | Spin his sun back at him |
| 4 | Glimmerfrost | Rime Wyrm | 3 | Read the ground, dodge the dives |
| 5 | Laurel Heights (Rome) | Taurox | 4 | Bait his charge into a pillar |
| 6 | Cogwork Foundry | The Clockwork Colossus | 4 | Break both fists, then the head |
| 7 | Neon Relay | The Null Core | 5 | Smash relays on two decks while gravity flips |
| 8 | Starfall Belt | King Grumble | 6 | Everything, and he grows halfway through |

## Measured results
| Goal | Result |
|---|---|
| Stick to full run / run to stop | 0.23 s / 0.23 s |
| Tap vs held jump | 1.15 m / 2.60 m |
| Same jump on flat, sphere, cube, donut | 2.60 m on all |
| Drift riding a moving, rotating platform for 10 s | none (1e-14 m) |
| Simulation cost, two players | about 0.07 ms per tick in the test machine |

`npm test` also builds all worlds headless and has a bot play every platforming hop, planet jump,
launch and the ice slide with the real controller. It also checks the unlock order and difficulty curve, and
plays every boss fight to the end with a scripted bot that is moved into place for each opening.

## Next
- Tune feel with real hands on a real pad (all numbers are in `TUNE`)
- More worlds per theme, more gadgets
- Skinned character model if you want a more detailed look than the procedural one
