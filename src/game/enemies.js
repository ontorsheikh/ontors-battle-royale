import {
  Color3,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
} from '@babylonjs/core'

function createMaterials(scene) {
  const clothing = new StandardMaterial('enemy-field-uniform', scene)
  clothing.diffuseColor = new Color3(0.20, 0.25, 0.21)
  const armor = new StandardMaterial('enemy-plate-carrier', scene)
  armor.diffuseColor = new Color3(0.27, 0.29, 0.23)
  const helmet = new StandardMaterial('enemy-helmet', scene)
  helmet.diffuseColor = new Color3(0.16, 0.20, 0.17)
  const skin = new StandardMaterial('enemy-skin', scene)
  skin.diffuseColor = new Color3(0.42, 0.35, 0.27)
  const weapon = new StandardMaterial('enemy-rifle', scene)
  weapon.diffuseColor = new Color3(0.09, 0.10, 0.09)
  const accent = new StandardMaterial('enemy-identification', scene)
  accent.diffuseColor = new Color3(0.53, 0.19, 0.12)
  for (const material of [clothing, armor, helmet, skin, weapon, accent]) {
    material.specularColor = new Color3(0.06, 0.07, 0.06)
  }
  return { clothing, armor, helmet, skin, weapon, accent }
}

function addPart(name, parent, material, size, position, options = {}) {
  const part = options.shape === 'sphere'
    ? MeshBuilder.CreateSphere(name, { diameter: size[0], segments: 7 }, parent.getScene())
    : MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, parent.getScene())
  part.parent = parent
  part.position.set(position[0], position[1], position[2])
  part.material = material
  part.isPickable = true
  part.metadata = { enemyId: options.enemyId, head: options.head === true }
  return part
}

export function createEnemies(scene, spawnPoints) {
  const materials = createMaterials(scene)
  return spawnPoints.map((position, index) => {
    const root = new TransformNode('hostile-' + index, scene)
    root.position.copyFrom(position)

    addPart('hostile-torso-' + index, root, materials.clothing, [0.55, 0.68, 0.34], [0, 1.22, 0], { enemyId: index })
    addPart('hostile-vest-' + index, root, materials.armor, [0.57, 0.48, 0.38], [0, 1.29, 0.015], { enemyId: index })
    addPart('hostile-head-' + index, root, materials.skin, [0.35], [0, 1.82, 0], { enemyId: index, head: true, shape: 'sphere' })
    addPart('hostile-helmet-' + index, root, materials.helmet, [0.4, 0.2, 0.4], [0, 2.02, 0], { enemyId: index, head: true })
    addPart('hostile-arm-left-' + index, root, materials.clothing, [0.19, 0.65, 0.2], [-0.39, 1.25, 0.02], { enemyId: index })
    addPart('hostile-arm-right-' + index, root, materials.clothing, [0.19, 0.65, 0.2], [0.39, 1.25, 0.02], { enemyId: index })

    const leftLeg = new TransformNode('hostile-leg-left-' + index, scene)
    leftLeg.parent = root
    leftLeg.position.set(-0.15, 0.86, 0)
    addPart('hostile-leg-left-mesh-' + index, leftLeg, materials.clothing, [0.23, 0.78, 0.27], [0, -0.36, 0], { enemyId: index })
    const rightLeg = new TransformNode('hostile-leg-right-' + index, scene)
    rightLeg.parent = root
    rightLeg.position.set(0.15, 0.86, 0)
    addPart('hostile-leg-right-mesh-' + index, rightLeg, materials.clothing, [0.23, 0.78, 0.27], [0, -0.36, 0], { enemyId: index })

    addPart('hostile-rifle-stock-' + index, root, materials.weapon, [0.16, 0.16, 0.55], [0.27, 1.25, 0.31], { enemyId: index })
    addPart('hostile-rifle-barrel-' + index, root, materials.weapon, [0.09, 0.1, 0.54], [0.27, 1.3, 0.78], { enemyId: index })
    addPart('hostile-arm-band-' + index, root, materials.accent, [0.2, 0.15, 0.22], [-0.39, 1.42, 0.02], { enemyId: index })

    return {
      id: index,
      root,
      leftLeg,
      rightLeg,
      home: position.clone(),
      health: 100,
      dead: false,
      fireTimer: 1.1 + (index % 4) * 0.47,
      patrolPhase: index * 1.7,
    }
  })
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

  const stridePhase = now * 7 + enemy.id
  enemy.leftLeg.rotation.x = moving ? Math.sin(stridePhase) * 0.42 : 0
  enemy.rightLeg.rotation.x = moving ? -Math.sin(stridePhase) * 0.42 : 0
}

export function disposeEnemies(enemies) {
  for (const enemy of enemies) enemy.root.dispose(false, false)
}
