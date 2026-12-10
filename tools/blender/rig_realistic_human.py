"""Prepare a selected realistic humanoid mesh for Rigify and export it as GLB.

Run inside Blender's Scripting workspace after importing a humanoid mesh.
Requires Blender's bundled Rigify add-on enabled.
The generated metarig must be fitted to the mesh before running the bind/export
section; automatic weight painting cannot reliably infer anatomy from arbitrary
photo-to-3D meshes.
"""
import bpy
from mathutils import Vector

OUTPUT = bpy.path.abspath("//ontor-player.glb")
MESH_NAME_HINT = ""  # Optional: only mesh objects whose names contain this text.


def selected_meshes():
    meshes = [o for o in bpy.context.selected_objects if o.type == "MESH"]
    if MESH_NAME_HINT:
        meshes = [o for o in meshes if MESH_NAME_HINT.lower() in o.name.lower()]
    if not meshes:
        raise RuntimeError("Select the character's body/clothing mesh objects first.")
    return meshes


def create_metarig(meshes):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.object.armature_human_metarig_add()
    rig = bpy.context.object
    rig.name = "Ontor_Human_Metarig"

    # Scale the stock human metarig to the selected character's total height.
    corners = [obj.matrix_world @ Vector(corner) for obj in meshes for corner in obj.bound_box]
    min_z = min(v.z for v in corners)
    max_z = max(v.z for v in corners)
    mesh_height = max_z - min_z
    rig_height = max((rig.matrix_world @ Vector((0, 0, 1.0))).z, 1.0)
    # Keep scale conservative; final bone placement still needs visual fitting.
    factor = mesh_height / 2.0
    rig.scale = (factor, factor, factor)
    rig.location.z = min_z
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return rig


def bind_meshes(rig, meshes):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")


def export_glb(rig, meshes):
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=OUTPUT,
        export_format="GLB",
        use_selection=True,
        export_skins=True,
        export_animations=True,
        export_apply=True,
    )


def main():
    meshes = selected_meshes()
    rig = create_metarig(meshes)
    print("\nONTOR RIG PIPELINE: metarig created.")
    print("IMPORTANT: In Edit Mode, align the metarig bones to the mesh.")
    print("Then select the mesh objects and rig, run bind_meshes(rig, meshes),")
    print("and run export_glb(rig, meshes). Automatic weights need inspection.")
    # Intentionally do not auto-bind: unaligned bones can destroy the mesh.


if __name__ == "__main__":
    main()
