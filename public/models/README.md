# Player model asset

The training arena now loads a real rigged glTF/GLB character instead of constructing a procedural cartoon avatar.

## Required file

Export your character as:

`public/models/ontor-player.glb`

The GLB should:
- Be a humanoid, skinned/rigged character (not a static mesh).
- Have its origin at the feet and face toward local +Z.
- Include animation clips named with recognizable terms such as `Idle`, `Walk`, `Run`, `Jump`, `Shoot`, and optionally `Reload`.
- Keep a reasonable game-ready polygon count and texture size for integrated graphics.

The loader recognizes common Mixamo-style animation names by matching the words above. If a clip is absent, movement falls back to Idle/Walk where possible.

## Add the asset locally

1. Create the folder `public/models` if it does not exist.
2. Copy the exported file into that folder and name it `ontor-player.glb`.
3. Run `npm install`, then `npm run build`, then `npm run dev`.

The GLB is intentionally not committed here because it is a binary character asset that must be generated/exported from the chosen character source. The player image/reference is not embedded in this loader.
