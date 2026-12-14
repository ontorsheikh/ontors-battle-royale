# Level 2 — Modern City

This folder contains the isolated Level 2 environment and its passenger-aircraft transition.

## Modules

- `level2Island.js` — expanded modern urban battlefield with a city street grid, mid/high-rise skyline, ONTORS TOWER, CITY MALL, CITY HOSPITAL, military compound, Central Bridge, urban park, abandoned vehicles, damaged-street dressing, sidewalks, streetlights, trees and 45 enemy spawn positions.
- `militaryTransportPlane.js` — procedural passenger aircraft used for the boarding, flight and landing sequence.

## Design and performance

The city is built from lightweight procedural Babylon.js meshes and shared materials. Landmark signage uses small procedural textures; the scene avoids large external 3D assets, real-time shadow-heavy effects and expensive particle systems to remain suitable for Intel UHD-class hardware.

A compact airport runway is retained as the Level 2 arrival point so the existing aircraft boarding and landing gameplay remains functional. The next stage is a separate Level 3 military-airbase combat environment.

