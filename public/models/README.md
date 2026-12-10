# Player character

The training arena supports an optional rigged glTF/GLB character and includes a built-in tactical humanoid fallback so the game remains playable before a custom model is added.

## Optional custom model

Place a rigged character at:

`public/models/ontor-player.glb`

Recommended:
- Humanoid skeleton with skinning.
- Character origin near the feet and facing local +Z.
- Animation clips with recognizable names: `Idle`, `Walk`, `Run`, `Jump`, `Shoot`, and optionally `Reload`.
- Game-ready polygon count and compressed/small textures for integrated graphics.

The loader recognizes common Mixamo-style clip names. Missing clips fall back to the closest available movement clip.

## Built-in fallback

If `ontor-player.glb` is not present or cannot be loaded, the game automatically creates a lightweight tactical humanoid from Babylon.js meshes. It has a head, body armor, clothing, boots, gloves, rifle, and simple walk/run limb motion.

This fallback is a game-ready placeholder, not a photorealistic scan and not a likeness of the developer. A custom likeness requires a separately created and rigged 3D model.

## Add a custom model

1. Create `public/models` if it does not exist.
2. Copy the exported file there as `ontor-player.glb`.
3. Run `npm install`, `npm run build`, and `npm run dev`.
