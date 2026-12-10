import {
  LoadAssetContainerAsync,
  MeshBuilder,
  TransformNode,
} from '@babylonjs/core'
import '@babylonjs/loaders/glTF'
import athleticManUrl from '../assets/character/Athletic_man.glb?url'

const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

function findClip(groups, terms, exclude = []) {
  const usable = groups.filter(group => {
    const name = normalize(group.name)
    return !exclude.some(term => name.includes(term))
  })
  for (const term of terms) {
    const exact = usable.find(group => normalize(group.name) === term)
    if (exact) return exact
  }
  for (const term of terms) {
    const match = usable.find(group => normalize(group.name).includes(term))
    if (match) return match
  }
  return null
}

function makeHitbox(scene, root, name, enemyId, size, position, head = false) {
  const hitbox = MeshBuilder.CreateBox(name, {
    width: size[0],
    height: size[1],
    depth: size[2],
  }, scene)
  hitbox.parent = root
  hitbox.position.set(position[0], position[1], position[2])
  hitbox.visibility = 0
  hitbox.isPickable = true
  hitbox.checkCollisions = false
  hitbox.metadata = { enemyId, head }
  return hitbox
}

export function createEnemies(scene, spawnPoints) {
  const enemies = []
  enemies.ready = LoadAssetContainerAsync(athleticManUrl, scene, {
    pluginOptions: {
      gltf: {
        onParsed: ({ json }) => {
          if (Array.isArray(json.animations)) {
            json.animations = json.animations.filter(animation => {
              const name = normalize(animation.name)
              return ['idle', 'walk', 'run', 'sprint', 'stand', 'breath'].some(
                term => name === term || name.startsWith(term + ' '),
              )
            })
          }
        },
      },
    },
  }).then(container => {
    if (scene.isDisposed) {
      container.dispose()
      return enemies
    }

    // One GLB download; Babylon shares the source geometry while giving each
    // enemy its own transform, skeleton and animation groups.
    spawnPoints.forEach((position, index) => {
      const instance = container.instantiateModelsToScene(
        name => `enemy-${index}-${name}`,
        false,
      )
      const root = new TransformNode(`enemy-root-${index}`, scene)
      root.scaling.setAll(1.35)
      root.position.copyFrom(position)

      for (const node of instance.rootNodes) {
        node.parent = root
      }
      for (const mesh of root.getChildMeshes(false)) {
        mesh.isPickable = false
        mesh.metadata = { ...(mesh.metadata || {}), enemyVisual: true }
      }

      const bodyHitbox = makeHitbox(
        scene, root, `enemy-body-hitbox-${index}`, index,
        [0.76, 1.18, 0.62], [0, 1.02, 0],
      )
      const headHitbox = makeHitbox(
        scene, root, `enemy-head-hitbox-${index}`, index,
        [0.5, 0.48, 0.5], [0, 1.78, 0], true,
      )

      const idle = findClip(instance.animationGroups, ['idle', 'stand', 'breath'], ['rifle', 'pistol', 'weapon', 'aim', 'crouch'])
      const run = findClip(instance.animationGroups, ['run', 'sprint', 'walk'], ['rifle', 'pistol', 'weapon', 'aim', 'crouch'])
      if (idle) idle.start(true)

      enemies.push({
        id: index,
        root,
        hitboxes: [bodyHitbox, headHitbox],
        animationGroups: instance.animationGroups,
        idleAnimation: idle,
        runAnimation: run,
        activeAnimation: idle,
        home: position.clone(),
        health: 100,
        dead: false,
        fireTimer: 1.1 + (index % 4) * 0.47,
        patrolPhase: index * 1.7,
        disposed: false,
      })
    })

    enemies.assetContainer = container
    return enemies
  })
  return enemies
}

function setEnemyAnimation(enemy, moving) {
  const next = moving ? (enemy.runAnimation || enemy.idleAnimation) : enemy.idleAnimation
  if (!next || enemy.activeAnimation === next) return
  enemy.activeAnimation?.stop()
  next.start(true)
  enemy.activeAnimation = next
}

export function damageEnemy(enemy, amount) {
  if (!enemy || enemy.dead) return false
  enemy.health = Math.max(0, enemy.health - amount)
  if (enemy.health === 0) {
    enemy.dead = true
    enemy.root.setEnabled(false)
    return true
  }
  return false
}

export function updateEnemy(enemy, delta, playerPosition, options) {
  if (enemy.dead) return

  const enemyPosition = enemy.root.position
  let dx = playerPosition.x - enemyPosition.x
  let dz = playerPosition.z - enemyPosition.z
  let distance = Math.hypot(dx, dz)
  let moving = false
  const now = performance.now() / 1000

  if (distance < 92) {
    enemy.root.rotation.y = Math.atan2(dx, dz)
    if (distance > 18) {
      const directionX = dx / Math.max(distance, 0.001)
      const directionZ = dz / Math.max(distance, 0.001)
      const stride = 2.25 * delta
      const alternatives = [
        [directionX, directionZ],
        [directionX * 0.5 + directionZ * 0.87, directionZ * 0.5 - directionX * 0.87],
        [directionX * 0.5 - directionZ * 0.87, directionZ * 0.5 + directionX * 0.87],
      ]
      for (const [moveX, moveZ] of alternatives) {
        const nextX = enemyPosition.x + moveX * stride
        const nextZ = enemyPosition.z + moveZ * stride
        if (Math.hypot(nextX, nextZ) > 146 || options.isBlocked(nextX, nextZ, 0.55)) continue
        enemyPosition.x = nextX
        enemyPosition.z = nextZ
        enemyPosition.y = options.terrainHeight(nextX, nextZ)
        moving = true
        break
      }
    }

    if (distance < 49) {
      enemy.fireTimer -= delta
      if (enemy.fireTimer <= 0) {
        enemy.fireTimer = 2.0 + (enemy.id % 3) * 0.42
        if (options.canSeePlayer(enemy, distance)) {
          const hitChance = Math.max(0.24, 0.68 - distance * 0.008 - (options.playerCrouched ? 0.12 : 0))
          const roll = Math.abs(Math.sin(now * 12.9898 + enemy.id * 78.233))
          if (roll < hitChance) options.damagePlayer(4 + (enemy.id % 3))
        }
      }
    }
  } else {
    const wanderX = enemy.home.x + Math.sin(now * 0.18 + enemy.patrolPhase) * 6
    const wanderZ = enemy.home.z + Math.cos(now * 0.14 + enemy.patrolPhase) * 6
    dx = wanderX - enemyPosition.x
    dz = wanderZ - enemyPosition.z
    distance = Math.hypot(dx, dz)
    if (distance > 1.5) {
      enemy.root.rotation.y = Math.atan2(dx, dz)
      const nextX = enemyPosition.x + dx / distance * delta
      const nextZ = enemyPosition.z + dz / distance * delta
      if (!options.isBlocked(nextX, nextZ, 0.55)) {
        enemyPosition.x = nextX
        enemyPosition.z = nextZ
        enemyPosition.y = options.terrainHeight(nextX, nextZ)
        moving = true
      }
    }
  }

  setEnemyAnimation(enemy, moving)
}

export function disposeEnemies(enemies) {
  if (!enemies) return
  const disposeLoaded = () => {
    for (const enemy of enemies) {
      enemy.disposed = true
      enemy.root?.dispose(false, false)
      for (const group of enemy.animationGroups || []) group.dispose()
    }
    enemies.assetContainer?.dispose()
  }
  if (enemies.assetContainer) disposeLoaded()
  else enemies.ready?.then(disposeLoaded).catch(() => {})
}
