import { Mesh } from '@babylonjs/core'

const DEFAULT_EXCLUDED_NAMES = /(sky|cloud|runway|train|aircraft|vehicle|wildlife|prototype|pickup|enemy|player|drone|scan|star|moon|light|beacon|road|terrain|water|car|jeep)/i

export function mergeStaticMeshes(meshes, options = {}) {
  const excludedNames = options.excludedNames || DEFAULT_EXCLUDED_NAMES
  const candidates = meshes.filter(mesh =>
    mesh instanceof Mesh &&
    !mesh.isDisposed() &&
    mesh.isEnabled() &&
    mesh.isPickable === false &&
    !mesh.parent &&
    !mesh.metadata &&
    !excludedNames.test(mesh.name) &&
    mesh.material &&
    mesh.getTotalVertices?.() > 0,
  )
  const groups = new Map()
  for (const mesh of candidates) {
    const materialId = mesh.material.uniqueId
    if (!groups.has(materialId)) groups.set(materialId, [])
    groups.get(materialId).push(mesh)
  }

  const sourceMeshes = new Set()
  const mergedMeshes = []
  for (const group of groups.values()) {
    if (group.length < 2) continue
    try {
      const merged = Mesh.MergeMeshes(group, true, true, undefined, false, false)
      if (!merged) continue
      merged.name = `optimized-static-${mergedMeshes.length}`
      merged.isPickable = false
      merged.metadata = { optimizedStaticBatch: true }
      merged.freezeWorldMatrix()
      mergedMeshes.push(merged)
      group.forEach(mesh => sourceMeshes.add(mesh))
    } catch (error) {
      console.warn('Static mesh batching skipped a material group:', error)
    }
  }

  return {
    meshes: meshes.filter(mesh => !sourceMeshes.has(mesh)).concat(mergedMeshes),
    mergedMeshes,
    sourceCount: sourceMeshes.size,
  }
}
