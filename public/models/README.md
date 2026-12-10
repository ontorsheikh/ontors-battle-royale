# Character model

The game loads the rigged character and its embedded animation groups from `src/assets/character/Athletic_man.glb` through `src/game/playerCharacter.js`.

The loader uses the model's idle, walk, run, jump, crouch, rifle aim, rifle fire, and rifle reload clips when available. Keep the rig hierarchy intact when replacing the asset, and use animation names recognizable by the loader. The lightweight enemy combatants are generated from Babylon.js meshes and do not load additional copies of the large player asset.
