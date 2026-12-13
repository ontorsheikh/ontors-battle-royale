# Level 2 — Operation Sandstorm

This folder is intentionally isolated from the current Training Arena.

## Modules

- `level2Island.js` — distinct arid island terrain, airbase runway, hangar, watchtowers, supply staging area and 45 enemy spawn positions.
- `militaryTransportPlane.js` — detailed twin-engine passenger jet with cockpit glazing, passenger windows, swept wings, turbofan nacelles, landing gear and tail livery.

## Integration

The Level 2 island is wired into the Training Arena. Clearing Level 1 starts the Operation Sandstorm transition, including the passenger-jet boarding sequence. In local development, pressing `L` triggers the same transition for testing. The shortcut is intentionally excluded from production builds.

The passenger aircraft and environment use lightweight procedural Babylon meshes; no heavy external 3D assets are loaded, keeping the scene suitable for Intel UHD-class hardware. This keeps the Level 2 foundation suitable for the project's Intel UHD-class target hardware.

Victory music is deliberately not replaced with generated tones here. A properly licensed real recording will be added and credited during the transition/audio integration phase.


## Victory audio

The Level 1 clear transition uses the CC0 "Fanfare" composition by Spring Spring from OpenGameArt. It is played as a real music track (HTML audio), not generated oscillator tones. The track is streamed from OpenGameArt; browser playback requires the first gameplay interaction to unlock media playback.

- Source: https://opengameart.org/content/just-a-random-fanfare
- License: CC0
- Creator credit: Spring Spring / Spring Enterprises
