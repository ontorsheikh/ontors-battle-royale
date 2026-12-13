# Level 3 — Military Airbase Battle

A separate Babylon.js procedural environment for the third mission.

## Environment
- Large north-south runway with threshold bars and centerline.
- Clear approach and departure corridors; no tall structures near either runway end.
- Three steel aircraft hangars, a control tower, concrete apron and taxiway.
- Static fighter silhouettes, perimeter lights, defensive barriers and cover.
- 25 enemy spawn locations distributed around the airbase.

## Integration contract
Import `createLevel3Airbase` and `level3TerrainHeight` from `./level3/militaryAirbase`.
The factory returns `name`, `spawnPosition`, `enemySpawnPoints`, `mapRadius` and runway metadata.
The environment is intentionally separate; it is not yet connected to the Level 2 victory transition.
