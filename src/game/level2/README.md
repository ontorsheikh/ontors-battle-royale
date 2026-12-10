# Level 2 — Operation Sandstorm

This folder is intentionally isolated from the current Training Arena.

## Modules

- `level2Island.js` — distinct arid island terrain, airbase runway, hangar, watchtowers, supply staging area and 45 enemy spawn positions.
- `militaryTransportPlane.js` — low-poly four-engine military transport aircraft with cockpit, wing, landing gear, rear ramp and visible cabin seating.

## Integration plan

The existing Level 1 game remains unchanged in this phase. A later integration change will connect the Level 1 mission-success event to the Level 2 loading/victory sequence, create this island in the active Babylon scene, position the player beside the transport aircraft, and then run the boarding/flight/landing sequence.

The aircraft and environment use procedural Babylon meshes only; no heavy external 3D assets are loaded. This keeps the Level 2 foundation suitable for the project's Intel UHD-class target hardware.

Victory music is deliberately not replaced with generated tones here. A properly licensed real recording will be added and credited during the transition/audio integration phase.


## Victory audio

The Level 1 clear transition uses the CC0 "Fanfare" composition by Spring Spring from OpenGameArt. It is played as a real music track (HTML audio), not generated oscillator tones. The track is streamed from OpenGameArt; browser playback requires the first gameplay interaction to unlock media playback.

- Source: https://opengameart.org/content/just-a-random-fanfare
- License: CC0
- Creator credit: Spring Spring / Spring Enterprises
