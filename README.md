# Ontors Battle Royale

A browser-based, single-player third-person island combat game built with React, Vite, and Babylon.js. The playable Island Operations mode uses the rigged `Athletic_man.glb` character and its embedded rifle, movement, crouch, jump, and reload animations.

## Run locally

```sh
npm install
npm run dev
```

Use `npm run build` to create a production build and `npm run lint` to check the source.

## Controls

| Action | Keyboard / mouse |
| --- | --- |
| Move | W, A, S, D |
| Sprint | Hold Shift |
| Jump | Space |
| Crouch | C or Ctrl |
| Aim | Hold the right mouse button |
| Fire | Hold the left mouse button |
| Reload | R |
| Pause | Esc |
| Look around | Right-mouse drag |

Touch devices have on-screen movement, aim, jump, crouch, sprint, and fire controls. Drag on the open game view to look around; tap the view to fire.

## Game systems

- An expansive island with varied terrain, wooded areas, outposts, hard cover, and supply pickups.
- Eight hostile AI combatants that patrol, pursue the player, and fire when they have line of sight.
- A third-person camera, weapon handling, hit detection, health, ammunition, healing, eliminations, and win/defeat states.
- Rendering settings and low-polygon environment assets chosen to reduce GPU load on integrated graphics.
- The character loader keeps gameplay animation clips and color textures while omitting unused facial morph targets and detail maps to reduce GPU load; WebGL and model-loading errors include a retry option.

The character model and its animation clips are in `src/assets/character/Athletic_man.glb`. See [`public/models/README.md`](public/models/README.md) before replacing the active character.
