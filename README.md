# Pinwheel

A 3D platformer across eight small worlds with their own gravity. Made for controllers, solo or two-player split screen.

![The worlds](docs/worlds.jpg)
![The bosses](docs/bosses.jpg)
![Title, co-op and launching](docs/play.jpg)

`npm start`, then open http://localhost:8080. No build step and nothing to install. `npm install`, then `npm test`, runs the movement and level checks.

- `js/player.js` movement (tuning table at the top), `js/sdf.js` collision and gravity
- `js/camera.js`, `js/input.js`, `js/character.js` camera, controls, animation
- `js/level.js`, `js/entities.js`, `js/kit.js` level builder, things in levels, props
- `js/worlds/*.js` one file per world, `js/bosses.js` the eight bosses and the difficulty table
- `js/render.js`, `js/fx.js`, `js/audio.js`, `js/ui.js`

Three.js (MIT) is in `vendor/`. Titan One and Nunito (OFL) are in `fonts/`.
