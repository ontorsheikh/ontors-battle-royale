import { SceneLoader, TransformNode, Vector3 } from '@babylonjs/core'
import '@babylonjs/loaders/glTF'
import athleticManUrl from '../assets/character/Athletic_man.glb?url'

const findAnimation = (groups, include, exclude = []) => {
  const normalized = groups.map(group => ({
    group,
    name: group.name.toLowerCase().replace(/[_-]+/g, ' '),
  }))
  for (const term of include) {
    const match = normalized.find(item =>
      item.name.includes(term) && !exclude.some(skip => item.name.includes(skip)),
    )
    if (match) return match.group
  }
  return null
}

function playClip(player, action) {
  const metadata = player?.metadata
  const clips = metadata?.clips
  if (!clips) return
  const next = clips[action] || (action === 'run' ? clips.walk : null) || clips.idle
  if (!next || metadata.activeAnimation === next) return

  const previous = metadata.activeAnimation
  if (previous) previous.stop()
  next.start(true, 1)
  next.setWeightForAllAnimatables(1)
  metadata.activeAnimation = next
}

export async function createPlayerCharacter(scene) {
  const result = await SceneLoader.ImportMeshAsync('', '', athleticManUrl, scene)
  const root = new TransformNode('ontor-player-root', scene)
  root.position.set(0, 0, 4)

  // Keep the GLB's original Mixamo hierarchy intact so its 69-bone rig
  // and embedded animation groups continue driving the skinned character.
  for (const mesh of result.meshes) {
    if (!mesh.parent) mesh.parent = root
  }

  const groups = result.animationGroups || []
  root.metadata = {
    animationGroups: groups,
    activeAnimation: null,
    actionUntil: 0,
    clips: {
      idle: findAnimation(groups, ['idle', 'breath', 'stand'], ['rifle', 'pistol', 'weapon', 'aim']),
      walk: findAnimation(groups, ['walk'], ['rifle', 'pistol', 'weapon', 'aim']),
      run: findAnimation(groups, ['run', 'sprint'], ['rifle', 'pistol', 'weapon', 'aim']),
      jump: findAnimation(groups, ['jump']),
      shoot: findAnimation(groups, ['rifle fire', 'rifle shoot', 'fire rifle', 'shoot rifle', 'shoot', 'fire']),
      reload: findAnimation(groups, ['rifle reload', 'reload rifle', 'reload']),
    },
  }

  if (!root.metadata.clips.idle && groups.length) {
    root.metadata.clips.idle = groups[0]
  }
  playClip(root, 'idle')
  return root
}

export function animatePlayerCharacter(player, elapsed, moving, sprinting, airborne = false) {
  if (!player) return
  const metadata = player.metadata
  if (metadata?.actionUntil > performance.now()) return
  playClip(player, airborne ? 'jump' : moving ? (sprinting ? 'run' : 'walk') : 'idle')
}

export function setPlayerAction(player, action) {
  if (!player) return
  const metadata = player.metadata
  if (!metadata?.clips) return
  const durations = { shoot: 450, reload: 1350 }
  metadata.actionUntil = performance.now() + (durations[action] || 0)
  playClip(player, action)
}

export function flashPlayerWeapon(player) {
  if (!player) return
  setPlayerAction(player, 'shoot')
  const flash = player.metadata?.muzzleFlash
  if (!flash) return
  flash.setEnabled(true)
  if (flash.metadata?.timer) clearTimeout(flash.metadata.timer)
  flash.metadata = { timer: setTimeout(() => flash.setEnabled(false), 65) }
}
