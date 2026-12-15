import {
  Color3,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
} from '@babylonjs/core'

function makeMaterial(scene, name, color, emissive = Color3.Black()) {
  const material = new StandardMaterial(name, scene)
  material.diffuseColor = color
  material.emissiveColor = emissive
  material.specularColor = new Color3(0.12, 0.12, 0.12)
  return material
}

function makePart(scene, root, name, shape, options, position, material) {
  const mesh = shape === 'sphere'
    ? MeshBuilder.CreateSphere(name, options, scene)
    : shape === 'box'
      ? MeshBuilder.CreateBox(name, options, scene)
      : MeshBuilder.CreateCylinder(name, options, scene)
  mesh.parent = root
  mesh.position.set(position[0], position[1], position[2])
  mesh.material = material
  mesh.isPickable = false
  mesh.metadata = { enemyVisual: true }
  return mesh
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

// Lightweight procedural enemy: no GLB download, skeleton, or animation clips.
// The player continues using the full Athletic_man.glb character.
function createEnemyVisual(scene, root, index) {
  const outfitPalette = [
    [new Color3(0.16, 0.25, 0.19), new Color3(0.08, 0.12, 0.10)],
    [new Color3(0.30, 0.24, 0.16), new Color3(0.13, 0.11, 0.08)],
    [new Color3(0.14, 0.20, 0.29), new Color3(0.07, 0.10, 0.16)],
    [new Color3(0.31, 0.17, 0.12), new Color3(0.13, 0.08, 0.07)],
    [new Color3(0.25, 0.27, 0.23), new Color3(0.10, 0.11, 0.10)],
  ]
  const [armorColor, darkColor] = outfitPalette[index % outfitPalette.length]
  const armor = makeMaterial(scene, `enemy-armor-${index}`, armorColor)
  const dark = makeMaterial(scene, `enemy-dark-${index}`, darkColor)
  const skin = makeMaterial(scene, `enemy-skin-${index}`,
    index % 3 === 0 ? new Color3(0.58, 0.39, 0.28) : index % 3 === 1 ? new Color3(0.40, 0.27, 0.20) : new Color3(0.68, 0.48, 0.35))
  const glove = makeMaterial(scene, `enemy-glove-${index}`, new Color3(0.07, 0.085, 0.075))
  const boot = makeMaterial(scene, `enemy-boot-${index}`, new Color3(0.055, 0.045, 0.035))
  const visor = makeMaterial(scene, `enemy-visor-${index}`, new Color3(0.08, 0.16, 0.16), new Color3(0.02, 0.06, 0.06))
  const weapon = makeMaterial(scene, `enemy-weapon-${index}`, new Color3(0.055, 0.065, 0.07))
  const weaponMetal = makeMaterial(scene, `enemy-weapon-metal-${index}`, new Color3(0.22, 0.24, 0.23))

  makePart(scene, root, `enemy-torso-${index}`, 'cylinder',
    { height: 0.82, diameterTop: 0.48, diameterBottom: 0.62, tessellation: 6 },
    [0, 1.18, 0], armor)
  makePart(scene, root, `enemy-head-${index}`, 'sphere',
    { diameter: 0.43, segments: 8 }, [0, 1.82, 0], skin)
  makePart(scene, root, `enemy-helmet-${index}`, 'sphere',
    { diameterX: 0.48 + (index % 3) * 0.025, diameterY: 0.22, diameterZ: 0.48, segments: 8 },
    [0, 1.99, 0], dark)
  makePart(scene, root, `enemy-tactical-vest-${index}`, 'box',
    { width: 0.58, height: 0.48, depth: 0.22 }, [0, 1.25, 0.29], dark)
  for (let pouch = -1; pouch <= 1; pouch += 1) {
    makePart(scene, root, `enemy-vest-pouch-${index}-${pouch}`, 'box',
      { width: 0.13, height: 0.18, depth: 0.12 }, [pouch * 0.19, 1.15, 0.42], armor)
  }
  makePart(scene, root, `enemy-backpack-${index}`, 'box',
    { width: 0.42, height: 0.55, depth: 0.22 }, [0, 1.3, -0.31], dark)
  makePart(scene, root, `enemy-visor-${index}`, 'cylinder',
    { height: 0.08, diameter: 0.39, tessellation: 8 },
    [0, 1.85, 0.02], visor)

  const leftArm = new TransformNode(`enemy-left-arm-pivot-${index}`, scene)
  leftArm.parent = root
  leftArm.position.set(-0.37, 1.45, 0)
  const rightArm = new TransformNode(`enemy-right-arm-pivot-${index}`, scene)
  rightArm.parent = root
  rightArm.position.set(0.37, 1.45, 0)
  makePart(scene, leftArm, `enemy-left-arm-${index}`, 'cylinder',
    { height: 0.58, diameterTop: 0.18, diameterBottom: 0.2, tessellation: 6 },
    [0, -0.25, 0.08], armor)
  makePart(scene, rightArm, `enemy-right-arm-${index}`, 'cylinder',
    { height: 0.58, diameterTop: 0.18, diameterBottom: 0.2, tessellation: 6 },
    [0, -0.25, 0.08], armor)
  leftArm.rotation.x = -0.88
  rightArm.rotation.x = -0.88

  // Detailed, compact modern assault rifle with a clear silhouette.
  makePart(scene, root, `enemy-rifle-receiver-${index}`, 'box',
    { width: 0.19, height: 0.19, depth: 0.72 }, [0.10, 1.25, 0.42], weapon)
  makePart(scene, root, `enemy-rifle-handguard-${index}`, 'box',
    { width: 0.17, height: 0.16, depth: 0.48 }, [0.10, 1.25, 0.88], dark)
  const rifleBarrel = makePart(scene, root, `enemy-rifle-barrel-${index}`, 'cylinder',
    { height: 0.92, diameter: 0.052, tessellation: 8 }, [0.10, 1.26, 1.35], weaponMetal)
  rifleBarrel.rotation.x = Math.PI / 2
  makePart(scene, root, `enemy-rifle-muzzle-brake-${index}`, 'cylinder',
    { height: 0.13, diameter: 0.09, tessellation: 8 }, [0.10, 1.26, 1.82], weaponMetal).rotation.x = Math.PI / 2
  makePart(scene, root, `enemy-rifle-top-rail-${index}`, 'box',
    { width: 0.09, height: 0.045, depth: 0.88 }, [0.10, 1.37, 0.76], weaponMetal)
  makePart(scene, root, `enemy-rifle-optic-${index}`, 'cylinder',
    { height: 0.16, diameter: 0.13, tessellation: 8 }, [0.10, 1.48, 0.42], weaponMetal)
  makePart(scene, root, `enemy-rifle-stock-${index}`, 'box',
    { width: 0.15, height: 0.18, depth: 0.38 }, [0.10, 1.25, -0.12], dark)
  makePart(scene, root, `enemy-rifle-grip-${index}`, 'box',
    { width: 0.13, height: 0.23, depth: 0.14 }, [0.10, 1.08, 0.22], weapon)
  makePart(scene, root, `enemy-rifle-magazine-${index}`, 'box',
    { width: 0.13, height: 0.32, depth: 0.18 }, [0.10, 1.02, 0.55], dark)
  makePart(scene, root, `enemy-rifle-magazine-base-${index}`, 'box',
    { width: 0.15, height: 0.045, depth: 0.19 }, [0.10, 0.85, 0.55], weaponMetal)
  const muzzleFlash = makePart(scene, root, `enemy-muzzle-flash-${index}`, 'sphere',
    { diameter: 0.19, segments: 5 }, [0.10, 1.26, 1.92],
    makeMaterial(scene, `enemy-muzzle-light-${index}`, new Color3(1, 0.48, 0.08), new Color3(1, 0.32, 0.025)))
  muzzleFlash.setEnabled(false)

  // Both gloved hands are deliberately oversized and placed in front of the weapon.
  // Chunky separate finger segments and thumbs remain readable at normal gameplay distance.
  const handPositions = [{ x: -0.18, z: 0.91 }, { x: 0.20, z: 0.27 }]
  handPositions.forEach((hand, handIndex) => {
    const palm = makePart(scene, root, `enemy-palm-${index}-${handIndex}`, 'box',
      { width: 0.22, height: 0.16, depth: 0.13 }, [hand.x, 1.17, hand.z], glove)
    palm.rotation.x = -0.16
    for (let finger = 0; finger < 4; finger += 1) {
      const segment = makePart(scene, root, `enemy-finger-${index}-${handIndex}-${finger}`, 'cylinder',
        { height: 0.17, diameter: 0.052, tessellation: 6 },
        [hand.x + (finger - 1.5) * 0.052, 1.105, hand.z + 0.105], glove)
      segment.rotation.z = Math.PI / 2
    }
    const thumb = makePart(scene, root, `enemy-thumb-${index}-${handIndex}`, 'cylinder',
      { height: 0.14, diameter: 0.06, tessellation: 6 },
      [hand.x + (handIndex === 0 ? 0.14 : -0.14), 1.19, hand.z + 0.035], glove)
    thumb.rotation.z = Math.PI / 3
  })

  const leftLeg = new TransformNode(`enemy-left-leg-pivot-${index}`, scene)
  leftLeg.parent = root
  leftLeg.position.set(-0.17, 0.82, 0)
  const rightLeg = new TransformNode(`enemy-right-leg-pivot-${index}`, scene)
  rightLeg.parent = root
  rightLeg.position.set(0.17, 0.82, 0)
  makePart(scene, leftLeg, `enemy-left-leg-${index}`, 'cylinder',
    { height: 0.78, diameterTop: 0.24, diameterBottom: 0.2, tessellation: 6 },
    [0, -0.36, 0], dark)
  makePart(scene, rightLeg, `enemy-right-leg-${index}`, 'cylinder',
    { height: 0.78, diameterTop: 0.24, diameterBottom: 0.2, tessellation: 6 },
    [0, -0.36, 0], dark)
  // Reinforced knee pads and chunky tactical boots remain visible while running.
  for (const side of [-1, 1]) {
    const leg = side < 0 ? leftLeg : rightLeg
    makePart(scene, leg, `enemy-knee-pad-${index}-${side}`, 'box',
      { width: 0.25, height: 0.19, depth: 0.13 }, [0, -0.30, 0.12], weapon)
    makePart(scene, leg, `enemy-combat-boot-${index}-${side}`, 'box',
      { width: 0.31, height: 0.22, depth: 0.48 }, [0, -0.72, 0.13], boot)
    makePart(scene, leg, `enemy-boot-sole-${index}-${side}`, 'box',
      { width: 0.32, height: 0.055, depth: 0.49 }, [0, -0.82, 0.14], weapon)
  }

  return { leftArm, rightArm, leftLeg, rightLeg, muzzleFlash, materials: [armor, dark, skin, visor, weapon, weaponMetal, glove, boot, muzzleFlash.material] }
}

export function createEnemies(scene, spawnPoints) {
  const enemies = []
  enemies.ready = Promise.resolve().then(() => {
    if (scene.isDisposed) return enemies

    spawnPoints.forEach((position, index) => {
      const root = new TransformNode(`enemy-root-${index}`, scene)
      root.position.copyFrom(position)
      const visual = createEnemyVisual(scene, root, index)
      const bodyHitbox = makeHitbox(
        scene, root, `enemy-body-hitbox-${index}`, index,
        [0.76, 1.18, 0.62], [0, 1.02, 0],
      )
      const headHitbox = makeHitbox(
        scene, root, `enemy-head-hitbox-${index}`, index,
        [0.5, 0.48, 0.5], [0, 1.78, 0], true,
      )

      enemies.push({
        id: index,
        root,
        hitboxes: [bodyHitbox, headHitbox],
        visual,
        home: position.clone(),
        health: 100,
        dead: false,
        fireTimer: 1.1 + (index % 4) * 0.47,
        patrolPhase: index * 1.7,
        disposed: false,
        visualMeshes: root.getChildMeshes(false).filter(mesh => mesh.metadata?.enemyVisual),
        visualLodEnabled: true,
        aiAccumulator: (index % 5) * 0.025,
      })
    })

    return enemies
  })
  return enemies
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

  // Keep all 200 enemies and their hitboxes in the world, but only render
  // detailed character meshes near the player. This avoids thousands of
  // unnecessary draw calls on integrated GPUs.
  const showDetailedVisual = distance <= (options.visualDistance ?? 185)
  if (enemy.visualLodEnabled !== showDetailedVisual) {
    enemy.visualLodEnabled = showDetailedVisual
    for (const mesh of enemy.visualMeshes || []) mesh.setEnabled(showDetailedVisual)
  }

  // Distant enemies remain at their spawn points and stay represented on
  // radar. Their AI wakes up as the player approaches.
  if (distance > (options.aiDistance ?? 150)) return

  // Stagger AI work across five small groups instead of updating every
  // nearby enemy on every rendered frame.
  enemy.aiAccumulator = (enemy.aiAccumulator || 0) + delta
  if (enemy.aiAccumulator < (options.aiInterval ?? 0.08)) return
  delta = enemy.aiAccumulator
  enemy.aiAccumulator = 0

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
        if (Math.hypot(nextX, nextZ) > 222 || options.isBlocked(nextX, nextZ, 0.55)) continue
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
          const hit = roll < hitChance
          if (enemy.visual?.muzzleFlash) {
            enemy.visual.muzzleFlash.setEnabled(true)
            if (enemy.visual.flashTimer) clearTimeout(enemy.visual.flashTimer)
            enemy.visual.flashTimer = setTimeout(() => {
              if (!enemy.visual.muzzleFlash.isDisposed()) enemy.visual.muzzleFlash.setEnabled(false)
              enemy.visual.flashTimer = null
            }, 58)
          }
          // A tiny shoulder recoil sells the rifle burst without a costly rig.
          if (enemy.visual) {
            enemy.visual.leftArm.rotation.x = -0.68
            enemy.visual.rightArm.rotation.x = -0.68
          }
          options.onEnemyFire?.(enemy, playerPosition, hit)
          if (hit) options.damagePlayer(4 + (enemy.id % 3))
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

  const gait = moving ? Math.sin(now * 9 + enemy.patrolPhase) * 0.48 : 0
  if (enemy.visual) {
    enemy.visual.leftLeg.rotation.x = gait
    enemy.visual.rightLeg.rotation.x = -gait
    // Keep both arms in a stable two-handed rifle-ready pose while moving.
    enemy.visual.leftArm.rotation.x = -0.88 - gait * 0.05
    enemy.visual.rightArm.rotation.x = -0.88 + gait * 0.05
  }
}

export function disposeEnemies(enemies) {
  if (!enemies) return
  const disposeLoaded = () => {
    for (const enemy of enemies) {
      enemy.disposed = true
      if (enemy.visual?.flashTimer) clearTimeout(enemy.visual.flashTimer)
      enemy.root?.dispose(false, false)
      for (const material of enemy.visual?.materials || []) material.dispose()
    }
  }
  if (enemies.ready) enemies.ready.then(disposeLoaded).catch(() => {})
  else disposeLoaded()
}
