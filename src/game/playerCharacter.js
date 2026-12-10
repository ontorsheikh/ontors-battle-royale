import { SceneLoader, TransformNode } from '@babylonjs/core'
import '@babylonjs/loaders/glTF'

// Export a rigged humanoid as public/models/ontor-player.glb.
// Recommended clips: Idle, Walk, Run, Jump, Shoot and Reload.

const MODEL_ROOT = '/models/'
const MODEL_FILE = 'ontor-player.glb'

const findAnimation = (groups, terms) =>
  groups.find(group => terms.some(term => group.name.toLowerCase().includes(term)))

export async function createPlayerCharacter(scene) {
  const root = new TransformNode('ontor-player-root', scene)
  root.position.set(0, 1.55, 4)
  root.metadata = { animationGroups: [], activeAnimation: null, muzzleFlash: null }

  try {
    const result = await SceneLoader.ImportMeshAsync('', MODEL_ROOT, MODEL_FILE, scene)
    // Preserve the imported skeleton/mesh hierarchy under one movable world root.
    for (const mesh of result.meshes) {
      if (!mesh.parent) mesh.parent = root
    }

    const groups = result.animationGroups || []
    root.metadata.animationGroups = groups
    root.metadata.clips = {
      idle: findAnimation(groups, ['idle', 'breath', 'stand']),
      walk: findAnimation(groups, ['walk']),
      run: findAnimation(groups, ['run', 'sprint']),
      jump: findAnimation(groups, ['jump']),
      shoot: findAnimation(groups, ['shoot', 'fire', 'rifle', 'attack']),
      reload: findAnimation(groups, ['reload']),
    }

    playClip(root, 'idle')
    return root
  } catch (error) {
    root.dispose()
    console.error('Could not load public/models/ontor-player.glb:', error)
    throw new Error('Player model missing or invalid. Add public/models/ontor-player.glb.')
  }
}

function playClip(player, action) {
  const clips = player?.metadata?.clips
  if (!clips) return
  const next = clips[action] || (action === 'run' ? clips.walk : null) || clips.idle
  if (!next || player.metadata.activeAnimation === next) return
  const previous = player.metadata.activeAnimation
  if (previous && previous !== next) previous.stop()
  next.start(true, 1.0)
  next.setWeightForAllAnimatables(1)
  player.metadata.activeAnimation = next
}

export function animatePlayerCharacter(player, _elapsed, moving, sprinting) {
  if (!player) return
  playClip(player, moving ? (sprinting ? 'run' : 'walk') : 'idle')
}

export function setPlayerAction(player, action) {
  if (!player) return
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
