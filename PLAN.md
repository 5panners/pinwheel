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
4. **Six worlds that each look and play differently.**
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

## Measured results
| Goal | Result |
|---|---|
| Stick to full run / run to stop | 0.23 s / 0.23 s |
| Tap vs held jump | 1.15 m / 2.60 m |
| Same jump on flat, sphere, cube, donut | 2.60 m on all |
| Drift riding a moving, rotating platform for 10 s | none (1e-14 m) |
| Simulation cost, two players | about 0.07 ms per tick in the test machine |

`npm test` also builds all worlds headless and has a bot play every platforming hop, planet jump,
launch and the ice slide with the real controller.

## Next
- Tune feel with real hands on a real pad (all numbers are in `TUNE`)
- More worlds per theme, more gadgets, a second boss
- Skinned character model if you want a more detailed look than the procedural one
