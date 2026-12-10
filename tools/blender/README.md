# Realistic human character rig pipeline

This folder contains a Blender-side starting point for rigging a **real humanoid mesh**.
It does not generate a photorealistic person from nothing and it does not pretend
the existing procedural capsule fallback is realistic.

## Requirements
- Blender (free)
- A realistic humanoid mesh with separate or combined body/clothing meshes
- Rigify enabled in Blender Preferences > Get Extensions/Add-ons
- glTF 2.0 exporter (bundled with current Blender versions)

## Steps
1. Obtain/create the actual realistic character mesh (photo-to-3D or a properly
   modeled human). A poster/character concept image is not a 3D mesh.
2. Import the mesh into Blender and select all character mesh objects.
3. Open the Scripting workspace and run `rig_realistic_human.py`.
4. The script creates a human Rigify metarig scaled approximately to the mesh height.
5. Switch the metarig to Edit Mode and manually align every bone to the body:
   spine, neck, head, shoulders, elbows, wrists, hips, knees, ankles, fingers.
   This fitting step is essential; do not skip it.
6. With the fitted metarig selected, use Rigify's Generate Rig operation.
   Bind the character meshes to the generated rig using automatic weights, then
   inspect/fix shoulder, elbow, hip and knee deformations.
7. Add/retarget idle, walk, run, jump, shoot and reload actions. Export the
   deform rig, mesh, materials and actions as `public/models/ontor-player.glb`.
8. The game loader already looks for that exact path.

## Important
- The script deliberately stops after creating the metarig. It does not blindly
  bind an unfitted skeleton, which commonly produces broken deformation.
- A high-quality realistic model and correct skin weights still require a real
  mesh and visual fitting. No actual GLB is included by this change.
- Keep the exported model optimized for Intel UHD 620 / 8 GB RAM: use sensible
  texture sizes, avoid excessive polygons, and test on the target PC.
