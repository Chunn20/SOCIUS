/**
 * SOCIUS Interactive 3D Social Simulation Sandbox (Three.js / WebGL)
 *
 * Restored original miniature community environment (5 districts, bridges, trees)
 * and original articulated miniature figures (round head without hair, capsule torso,
 * articulated arms and legs, walking/pausing/chatting/receiving animations),
 * refined with bright museum-gallery lighting on Carbon Black (#0E0E10).
 */

const THREE_SOURCES = [
  '../vendor/three.module.min.js'
]

let threePromise = null
async function loadThree() {
  if (!threePromise) {
    threePromise = (async () => {
      for (const url of THREE_SOURCES) {
        try {
          return await import(url)
        } catch {}
      }
      return null
    })()
  }
  return threePromise
}

const DISTRICTS = [
  { id: 'plaza',   name: '公共信息广场', x: 0,    z: 0,    r: 4.8 },
  { id: 'foundry', name: '数字人口街区', x: -9.8, z: -7.6, r: 3.6 },
  { id: 'algo',    name: '算法分发中枢', x: 9.8,  z: -7.6, r: 3.6 },
  { id: 'commons', name: '社区公共客厅', x: -9.8, z: 7.8,  r: 3.8 },
  { id: 'obs',     name: '协同观测亭',   x: 9.8,  z: 7.8,  r: 3.6 }
]

const ROLES = [
  '青年研究者', '社区活跃者', '跨群传播节点', '审慎观察者', '职场青年', '高校学生'
]

// Approachable, joyful pastel coat colors (coral, cream yellow, mist violet, powder blue, mint, rose, apricot)
const COAT_PALETTE = [0xf28b74, 0xf6d479, 0xb6a1e9, 0x8dabff, 0x76d6b8, 0xea9ab2, 0xf4a973]

const STATE_LABELS = {
  walking: '移动中',
  pausing: '驻足观察',
  chatting: '交流聚集',
  receiving: '接收干预信号'
}

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

function makeSpriteLabel(THREE, line1, line2, accent = '#8DABFF') {
  const cvs = document.createElement('canvas')
  cvs.width = 512
  cvs.height = 128
  const ctx = cvs.getContext('2d')
  ctx.clearRect(0, 0, 512, 128)
  ctx.fillStyle = 'rgba(14, 14, 16, 0.88)'
  ctx.fillRect(24, 16, 464, 82)
  ctx.fillStyle = accent
  ctx.fillRect(24, 16, 3, 82)
  ctx.strokeStyle = 'rgba(245, 245, 247, 0.16)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(24, 16, 464, 82)

  ctx.fillStyle = '#F5F5F7'
  ctx.font = '500 26px Inter, -apple-system, "PingFang SC", sans-serif'
  ctx.fillText(line1, 44, 52)
  ctx.fillStyle = '#95959F'
  ctx.font = '400 20px Inter, -apple-system, "PingFang SC", sans-serif'
  ctx.fillText(line2, 44, 82)

  ctx.strokeStyle = accent
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(256, 98)
  ctx.lineTo(256, 126)
  ctx.stroke()

  const tex = new THREE.CanvasTexture(cvs)
  tex.minFilter = THREE.LinearFilter
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  const sprite = new THREE.Sprite(mat)
  sprite.scale.set(4.3, 1.08, 1)
  sprite.renderOrder = 25
  return { sprite, tex, mat }
}

export async function createSandbox3D(container, callbacks = {}) {
  const THREE = await loadThree()
  if (!THREE || !container) {
    callbacks.onFallback?.()
    return null
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  } catch {
    callbacks.onFallback?.()
    return null
  }
  if (!renderer || !renderer.domElement) {
    callbacks.onFallback?.()
    return null
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.24
  container.replaceChildren(renderer.domElement)

  // Carbon-Black Gallery Background (#0E0E10) with light fog
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0e0e10)
  scene.fog = new THREE.FogExp2(0x0e0e10, 0.008)

  const camera = new THREE.PerspectiveCamera(
    34,
    (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
    0.5,
    180
  )

  // Bright, balanced exhibition lighting
  const hemi = new THREE.HemisphereLight(0xf6f8ff, 0x3b3f4f, 1.32)
  scene.add(hemi)

  const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.1)
  keyLight.position.set(18, 30, 16)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(2048, 2048)
  keyLight.shadow.camera.near = 4
  keyLight.shadow.camera.far = 85
  const dCam = 25
  keyLight.shadow.camera.left = -dCam
  keyLight.shadow.camera.right = dCam
  keyLight.shadow.camera.top = dCam
  keyLight.shadow.camera.bottom = -dCam
  keyLight.shadow.bias = -0.0005
  scene.add(keyLight)

  const fillLight = new THREE.DirectionalLight(0xd8e7ff, 0.9)
  fillLight.position.set(-16, 18, 18)
  scene.add(fillLight)

  const rimLight = new THREE.DirectionalLight(0xb6a1e9, 0.58)
  rimLight.position.set(-18, 16, -20)
  scene.add(rimLight)

  const plazaLight = new THREE.PointLight(0xffe1a8, 1.55, 20, 1.65)
  plazaLight.position.set(0, 3.6, 0)
  scene.add(plazaLight)

  // Refined Bright Silver-Gray, Warm-Gray & Frosted Architectural Materials
  const matGround = new THREE.MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.95, metalness: 0.03 })
  const matStage = new THREE.MeshStandardMaterial({ color: 0x242630, roughness: 0.88, metalness: 0.05 })
  const matPlinth = new THREE.MeshStandardMaterial({ color: 0x565c6b, roughness: 0.8, metalness: 0.06 })
  const matWall = new THREE.MeshStandardMaterial({ color: 0x98a0b2, roughness: 0.72, metalness: 0.08 })
  const matLightSlab = new THREE.MeshStandardMaterial({ color: 0xcfd4df, roughness: 0.66, metalness: 0.08 })
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xe6c37a, roughness: 0.36, metalness: 0.55 })
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0xd8e7ff, roughness: 0.16, metalness: 0.12, transparent: true, opacity: 0.42
  })
  const matPath = new THREE.MeshStandardMaterial({ color: 0x6f7688, roughness: 0.82, metalness: 0.05 })
  const matTreeCanopy = new THREE.MeshStandardMaterial({ color: 0x5fa88d, roughness: 0.84, metalness: 0.04 })
  const matTrunk = new THREE.MeshStandardMaterial({ color: 0x866e5b, roughness: 0.92 })

  // Ground Plane (Raycast target for dropping interventions)
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), matGround)
  groundMesh.rotation.x = -Math.PI / 2
  groundMesh.receiveShadow = true
  scene.add(groundMesh)

  // Subtle dark exhibition plinth under the community
  const stageBase = new THREE.Mesh(new THREE.CylinderGeometry(21.2, 21.8, 0.16, 72), matStage)
  stageBase.position.y = 0.02
  stageBase.receiveShadow = true
  scene.add(stageBase)

  const grid = new THREE.GridHelper(38, 19, 0x393e50, 0x2c303e)
  grid.position.y = 0.11
  scene.add(grid)

  function addBox(w, h, d, x, y, z, mat, cast = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = cast
    m.receiveShadow = true
    scene.add(m)
    return m
  }

  // 1) Central Civic Plaza
  const plazaBase1 = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.1, 0.28, 48), matPlinth)
  plazaBase1.position.y = 0.14
  plazaBase1.receiveShadow = true
  scene.add(plazaBase1)

  const plazaBase2 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.45, 0.24, 48), matWall)
  plazaBase2.position.y = 0.4
  plazaBase2.receiveShadow = true
  scene.add(plazaBase2)

  const brassRing = new THREE.Mesh(new THREE.RingGeometry(4.25, 4.4, 64), matBrass)
  brassRing.rotation.x = -Math.PI / 2
  brassRing.position.y = 0.53
  scene.add(brassRing)

  const spireCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 2.75, 16),
    new THREE.MeshStandardMaterial({ color: 0xf0ca7e, emissive: 0xc9963a, emissiveIntensity: 0.45, roughness: 0.34 })
  )
  spireCore.position.y = 1.88
  spireCore.castShadow = true
  scene.add(spireCore)

  const pavilionRoof = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.15, 0.14, 32), matGlass)
  pavilionRoof.position.y = 3.08
  scene.add(pavilionRoof)

  // 2) North-West: Digital Population Terraces
  addBox(7.2, 0.3, 6.4, -9.8, 0.15, -7.6, matPlinth, false)
  addBox(2.8, 4.2, 2.4, -11.4, 2.25, -8.8, matWall)
  addBox(2.2, 5.6, 2.0, -8.6, 2.95, -9.2, matLightSlab)
  addBox(3.4, 2.2, 2.2, -10.8, 1.25, -6.0, matWall)
  addBox(2.26, 0.1, 2.06, -8.6, 4.5, -9.2, matBrass, false)
  addBox(2.86, 0.1, 2.46, -11.4, 3.25, -8.8, matBrass, false)

  // 3) North-East: Algorithmic Core Atrium
  addBox(7.2, 0.3, 6.4, 9.8, 0.15, -7.6, matPlinth, false)
  addBox(4.2, 3.4, 4.2, 10.2, 1.85, -8.2, matGlass, false)
  addBox(4.5, 0.16, 4.5, 10.2, 3.63, -8.2, matLightSlab)
  const algoSculpture = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.92, 0),
    new THREE.MeshStandardMaterial({ color: 0x8dabff, emissive: 0x4b6bd1, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.35 })
  )
  algoSculpture.position.set(10.2, 2.1, -8.2)
  scene.add(algoSculpture)

  // 4) South-West: Community Courtyard
  addBox(7.8, 0.3, 6.8, -9.8, 0.15, 7.8, matPlinth, false)
  addBox(3.6, 1.9, 2.2, -11.4, 1.1, 6.2, matWall)
  addBox(2.4, 1.5, 3.2, -7.6, 0.9, 9.4, matLightSlab)
  addBox(3.9, 0.12, 2.5, -11.4, 2.11, 6.2, matBrass)

  // 5) South-East: Human-AI Observatory Deck
  addBox(7.2, 0.3, 6.4, 9.8, 0.15, 7.8, matPlinth, false)
  addBox(4.8, 0.22, 3.6, 10.4, 1.8, 8.6, matLightSlab)
  addBox(1.2, 1.6, 1.2, 11.4, 0.95, 9.2, matWall)
  addBox(4.2, 1.3, 3.0, 10.0, 2.55, 8.6, matGlass, false)
  const obsRing = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.045, 12, 48), matBrass)
  obsRing.rotation.x = Math.PI / 2
  obsRing.position.set(10.0, 3.5, 8.6)
  scene.add(obsRing)

  // Connecting Walkways
  function addBridge(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz)
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, len), matPath)
    m.position.set((ax + bx) / 2, 0.08, (az + bz) / 2)
    m.rotation.y = Math.atan2(dx, dz)
    m.receiveShadow = true
    scene.add(m)
  }
  addBridge(0, 0, -9.8, -7.6)
  addBridge(0, 0, 9.8, -7.6)
  addBridge(0, 0, -9.8, 7.8)
  addBridge(0, 0, 9.8, 7.8)
  addBridge(-9.8, -7.6, 9.8, -7.6)
  addBridge(-9.8, 7.8, 9.8, 7.8)

  // Sculptural Scale-Model Trees
  const treeCoords = [
    [-5.2, -1.6], [5.2, -1.8], [-5.4, 2.2], [5.4, 2.0],
    [-14.2, -2.5], [14.2, -2.5], [-14.2, 3.2], [14.2, 3.0],
    [-2.5, -11.5], [2.5, -11.5], [-2.5, 11.5], [2.5, 11.5],
    [-7.2, 5.2], [-12.6, 10.0], [7.2, 5.0]
  ]
  for (let i = 0; i < treeCoords.length; i++) {
    const [tx, tz] = treeCoords[i]
    const g = new THREE.Group()
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.9, 8), matTrunk)
    trunk.position.y = 0.45
    trunk.castShadow = true
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62 + (i % 3) * 0.12, 1), matTreeCanopy)
    crown.position.y = 1.25
    crown.castShadow = true
    g.add(trunk, crown)
    g.position.set(tx, 0.1, tz)
    scene.add(g)
  }

  // 30 Restored Articulated 3D Miniature Figures (Round head WITHOUT hair, capsule torso, articulated arms & legs)
  const agents = []
  const pickables = []
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffe0c4, roughness: 0.54 })
  const legMat = new THREE.MeshStandardMaterial({ color: 0x3b4254, roughness: 0.78 })

  for (let i = 0; i < 30; i++) {
    const dist = DISTRICTS[i % DISTRICTS.length]
    const ang = (i * 2.39996) % (Math.PI * 2)
    const rad = 1.2 + (i % 4) * 0.65
    const group = new THREE.Group()

    const coatColor = COAT_PALETTE[i % COAT_PALETTE.length]
    const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.55, metalness: 0.05 })
    const isLeader = i % 7 === 0

    // Articulated legs
    const legGeo = new THREE.CapsuleGeometry(0.08, 0.28, 4, 8)
    const leftLeg = new THREE.Mesh(legGeo, legMat)
    leftLeg.position.set(-0.11, 0.24, 0)
    leftLeg.castShadow = true
    const rightLeg = new THREE.Mesh(legGeo, legMat)
    rightLeg.position.set(0.11, 0.24, 0)
    rightLeg.castShadow = true

    // Capsule torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.36, 6, 12), coatMat)
    torso.position.y = 0.72
    torso.castShadow = true

    // Articulated arms
    const armGeo = new THREE.CapsuleGeometry(0.065, 0.26, 4, 8)
    const leftArm = new THREE.Mesh(armGeo, coatMat)
    leftArm.position.set(-0.29, 0.72, 0)
    leftArm.castShadow = true
    const rightArm = new THREE.Mesh(armGeo, coatMat)
    rightArm.position.set(0.29, 0.72, 0)
    rightArm.castShadow = true

    // Clean round head (NO hair)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), headMat)
    head.position.y = 1.22
    head.castShadow = true

    const ringMat = new THREE.MeshBasicMaterial({ color: isLeader ? 0xf6d479 : 0x8dabff, transparent: true, opacity: isLeader ? 0.4 : 0, side: THREE.DoubleSide })
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.45, 24), ringMat)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.04

    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 1.6, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    )
    hitMesh.position.y = 0.8
    hitMesh.userData.agentIndex = i

    group.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, ring, hitMesh)
    const sx = dist.x + Math.cos(ang) * rad
    const sz = dist.z + Math.sin(ang) * rad
    group.position.set(sx, 0.3, sz)
    scene.add(group)
    pickables.push(hitMesh)

    const role = ROLES[i % ROLES.length]
    const targetDist = DISTRICTS[(i * 3 + 1) % DISTRICTS.length]
    agents.push({
      id: `A-${String(i + 1).padStart(2, '0')}`,
      role: isLeader ? `${role} · 意见领袖` : role,
      leader: isLeader,
      group, leftLeg, rightLeg, leftArm, rightArm, head, ring, ringMat,
      x: sx, z: sz,
      tx: targetDist.x + Math.cos(i) * 2.2,
      tz: targetDist.z + Math.sin(i) * 2.2,
      speed: 0.028 + (i % 4) * 0.006,
      state: i % 3 === 0 ? 'chatting' : 'walking',
      wait: (i * 23) % 120,
      receiveTimer: 0,
      receivedCount: 0,
      district: dist.name,
      phase: i * 1.1
    })
  }

  // In-3D Floating Annotations (Agent Click + Intervention Click)
  let agentLabel = null
  let selectedIdx = -1, hoveredIdx = -1

  function clearAgentLabel() {
    if (agentLabel) {
      scene.remove(agentLabel.sprite)
      agentLabel.tex.dispose()
      agentLabel.mat.dispose()
      agentLabel = null
    }
  }

  function showAgentLabel(idx) {
    clearAgentLabel()
    selectedIdx = idx
    if (idx < 0) return
    const a = agents[idx]
    agentLabel = makeSpriteLabel(
      THREE,
      `${a.id} · ${a.role}`,
      `${a.district} · ${STATE_LABELS[a.state] || a.state} · 已接触 ${a.receivedCount} 次`,
      a.leader ? '#B6A1E9' : '#8DABFF'
    )
    agentLabel.sprite.position.set(a.x, 2.55, a.z)
    scene.add(agentLabel.sprite)
  }

  const worldCallouts = []
  function spawnWorldCallout(x, z, line1, line2) {
    const obj = makeSpriteLabel(THREE, line1, line2, '#8DABFF')
    obj.sprite.position.set(x, 2.2, z)
    scene.add(obj.sprite)
    worldCallouts.push({ ...obj, life: 155 })
  }

  // Act 4: Elevated 3D Social Network & Parallel-Conditions Layer
  const networkGroup = new THREE.Group()
  const netLinePositions = []
  const netEdges = []
  for (let i = 0; i < agents.length; i++) {
    for (const step of [1, 5, 11]) {
      netEdges.push([i, (i + step) % agents.length])
      netLinePositions.push(0, 4.8, 0, 0, 4.8, 0)
    }
  }
  const netGeo = new THREE.BufferGeometry()
  netGeo.setAttribute('position', new THREE.Float32BufferAttribute(netLinePositions, 3))
  const netMat = new THREE.LineBasicMaterial({ color: 0x8dabff, transparent: true, opacity: 0 })
  networkGroup.add(new THREE.LineSegments(netGeo, netMat))

  const parallelRings = []
  for (let k = 0; k < 3; k++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: [0x95959f, 0x8dabff, 0xb6a1e9][k],
      transparent: true, opacity: 0, side: THREE.DoubleSide
    })
    const rMesh = new THREE.Mesh(new THREE.RingGeometry(16.0 + k * 2.5, 16.12 + k * 2.5, 96), rMat)
    rMesh.rotation.x = -Math.PI / 2
    rMesh.position.y = 4.6 + k * 1.15
    networkGroup.add(rMesh)
    parallelRings.push(rMat)
  }
  scene.add(networkGroup)

  // Subtle ambient motes
  const moteCount = 72
  const motePos = new Float32Array(moteCount * 3)
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = ((i * 73.1) % 38) - 19
    motePos[i * 3 + 1] = 0.8 + ((i * 19.7) % 8.5)
    motePos[i * 3 + 2] = ((i * 41.3) % 34) - 17
  }
  const moteGeo = new THREE.BufferGeometry()
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3))
  const moteMat = new THREE.PointsMaterial({ color: 0xd8e7ff, size: 0.12, transparent: true, opacity: 0.28 })
  scene.add(new THREE.Points(moteGeo, moteMat))

  const ripples = []
  const arcs = []

  function spawnRipple(x, z, color = 0x8dabff, maxR = 9.5) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.68, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.38, 48), mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, 0.54, z)
    scene.add(mesh)
    ripples.push({ mesh, mat, r: 0.35, maxR })
  }

  function spawnArc(ax, az, bx, bz, color = 0x8dabff) {
    const start = new THREE.Vector3(ax, 1.4, az)
    const end = new THREE.Vector3(bx, 1.4, bz)
    const mid = new THREE.Vector3((ax + bx) / 2, 3.2 + Math.min(2.5, start.distanceTo(end) * 0.22), (az + bz) / 2)
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end)
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24))
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.72 })
    const line = new THREE.Line(geo, mat)
    const dotMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf5f5f7 })
    )
    scene.add(line, dotMesh)
    arcs.push({ line, geo, mat, dotMesh, curve, t: 0 })
  }

  function triggerIntervention(x, z) {
    spawnRipple(x, z, 0x8dabff, 10.5)
    spawnRipple(x, z, 0xb6a1e9, 6.2)
    let affected = 0
    const reacted = []
    for (const a of agents) {
      if (Math.hypot(a.x - x, a.z - z) < 9.5) {
        a.state = 'receiving'
        a.receiveTimer = 200
        a.wait = 110
        a.receivedCount++
        a.group.rotation.y = Math.atan2(x - a.x, z - a.z)
        affected++
        reacted.push(a)
      }
    }
    for (let k = 0; k < Math.min(6, reacted.length); k++) {
      const src = reacted[k]
      const dst = agents[(agents.indexOf(src) + 4) % agents.length]
      spawnArc(src.x, src.z, dst.x, dst.z, src.leader ? 0xb6a1e9 : 0x8dabff)
    }
    spawnWorldCallout(x, z, `模拟干预信号 · ${affected} 位智能体响应`, '概念演示 · 本地规则扩散')
    if (selectedIdx >= 0) showAgentLabel(selectedIdx)
  }

  // 4-Act Scroll Camera Choreography:
  // Act 1 (0.00): Pulled back & shifted cleanly right so left SOCIUS typography sits over pure dark negative space
  // Act 2 (0.34): Smoothly expands full-screen and glides into individual interaction around the Plaza & Courtyard
  // Act 3 (0.67): Open elevated-oblique stage for interactive intervention
  // Act 4 (1.00): Pullback bird's-eye view showing full community + elevated social network & parallel strata
  const KEYFRAMES = [
    { p: 0.00, pos: new THREE.Vector3(31.5, 22.0, 35.5), look: new THREE.Vector3(-12.2, 0.8, 3.2) },
    { p: 0.34, pos: new THREE.Vector3(6.4, 3.8, 9.2),    look: new THREE.Vector3(-0.4, 1.2, 0.4) },
    { p: 0.67, pos: new THREE.Vector3(-12.5, 10.8, 15.2), look: new THREE.Vector3(0.4, 1.0, 0.2) },
    { p: 1.00, pos: new THREE.Vector3(0.5, 33.5, 22.0),  look: new THREE.Vector3(0.0, 1.4, 0.0) }
  ]

  let scrollTarget = 0, scrollCur = 0
  const pointerNDC = new THREE.Vector2(99, 99)
  let parallaxX = 0, parallaxY = 0
  const raycaster = new THREE.Raycaster()

  const curPos = KEYFRAMES[0].pos.clone()
  const curLook = KEYFRAMES[0].look.clone()

  function sampleCamera(p) {
    let i = 0
    while (i < KEYFRAMES.length - 2 && p > KEYFRAMES[i + 1].p) i++
    const k0 = KEYFRAMES[i], k1 = KEYFRAMES[i + 1]
    const localT = smoothstep((p - k0.p) / Math.max(0.001, k1.p - k0.p))
    return {
      pos: k0.pos.clone().lerp(k1.pos, localT),
      look: k0.look.clone().lerp(k1.look, localT)
    }
  }

  const dom = renderer.domElement
  function updatePointer(ev) {
    const rect = dom.getBoundingClientRect()
    pointerNDC.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1
    pointerNDC.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1
    parallaxX = pointerNDC.x * 0.65
    parallaxY = pointerNDC.y * 0.38
  }

  const onMove = ev => {
    updatePointer(ev)
    raycaster.setFromCamera(pointerNDC, camera)
    const hits = raycaster.intersectObjects(pickables, false)
    hoveredIdx = hits.length ? hits[0].object.userData.agentIndex : -1
    dom.style.cursor = hoveredIdx >= 0 ? 'pointer' : 'crosshair'
  }

  const onClick = ev => {
    updatePointer(ev)
    raycaster.setFromCamera(pointerNDC, camera)
    const agentHits = raycaster.intersectObjects(pickables, false)
    if (agentHits.length) {
      const idx = agentHits[0].object.userData.agentIndex
      if (idx === selectedIdx) { selectedIdx = -1; clearAgentLabel() }
      else showAgentLabel(idx)
      return
    }
    const groundHits = raycaster.intersectObject(groundMesh, false)
    if (groundHits.length) {
      const pt = groundHits[0].point
      if (Math.hypot(pt.x, pt.z) < 23) triggerIntervention(pt.x, pt.z)
    }
  }

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth
    const h = Math.max(1, container.clientHeight || window.innerHeight)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  }

  dom.addEventListener('pointermove', onMove)
  dom.addEventListener('click', onClick)
  window.addEventListener('resize', onResize)

  let rafId = 0, tick = 0, alive = true

  function animate() {
    if (!alive) return
    tick++

    scrollCur += (scrollTarget - scrollCur) * 0.08
    const { pos, look } = sampleCamera(scrollCur)
    pos.x += parallaxX
    pos.y += parallaxY * 0.45
    curPos.lerp(pos, 0.14)
    curLook.lerp(look, 0.14)
    camera.position.copy(curPos)
    camera.lookAt(curLook)

    if (!reduced) {
      algoSculpture.rotation.y += 0.008
      algoSculpture.rotation.x += 0.004
      algoSculpture.position.y = 2.1 + Math.sin(tick * 0.03) * 0.14
      obsRing.rotation.z += 0.006
      plazaLight.intensity = 1.45 + Math.sin(tick * 0.04) * 0.22
    }

    if (!reduced && tick % 210 === 40) spawnRipple(0, 0, 0x8dabff, 8.8)
    if (!reduced && tick % 70 === 20) {
      const a = agents[(tick / 7 | 0) % agents.length]
      const b = agents[(agents.indexOf(a) + 5) % agents.length]
      spawnArc(a.x, a.z, b.x, b.z, a.leader ? 0xb6a1e9 : 0x8dabff)
    }

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i]
      if (a.receiveTimer > 0) {
        a.receiveTimer--
        if (a.receiveTimer === 0) a.state = 'chatting'
      }
      if (!reduced) {
        if (a.wait > 0) {
          a.wait--
          a.leftLeg.rotation.x *= 0.85
          a.rightLeg.rotation.x *= 0.85
          a.leftArm.rotation.x = a.state === 'chatting' ? Math.sin(tick * 0.08 + a.phase) * 0.25 : 0
          a.rightArm.rotation.x = a.state === 'chatting' ? -Math.sin(tick * 0.08 + a.phase) * 0.25 : 0
          a.head.rotation.y = Math.sin(tick * 0.04 + a.phase) * 0.22
          if (a.wait === 0) {
            const nd = DISTRICTS[(tick + i * 5) % DISTRICTS.length]
            const ang = ((tick * 13 + i * 37) % 360) * Math.PI / 180
            const r = 1.1 + (i % 3) * 0.9
            a.tx = nd.x + Math.cos(ang) * r
            a.tz = nd.z + Math.sin(ang) * r
            a.district = nd.name
            a.state = 'walking'
          }
        } else {
          const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz)
          if (d < 0.25) {
            a.wait = 90 + (i * 29 + tick) % 140
            a.state = (i + tick) % 3 === 0 ? 'pausing' : 'chatting'
          } else {
            a.x += (dx / d) * a.speed
            a.z += (dz / d) * a.speed
            a.group.rotation.y = Math.atan2(dx, dz)
            const stride = Math.sin(tick * 0.16 + a.phase) * 0.45
            a.leftLeg.rotation.x = stride
            a.rightLeg.rotation.x = -stride
            a.leftArm.rotation.x = -stride * 0.65
            a.rightArm.rotation.x = stride * 0.65
          }
        }
      }
      const elev = Math.hypot(a.x, a.z) < 4.5 ? 0.52 : 0.3
      const lift = a.receiveTimer > 0 ? Math.sin(tick * 0.14) * 0.08 + 0.08 : 0
      a.group.position.set(a.x, elev + lift, a.z)

      if (i === selectedIdx && agentLabel) {
        agentLabel.sprite.position.set(a.x, elev + 2.35, a.z)
      }

      const isSel = i === selectedIdx, isHov = i === hoveredIdx
      if (isSel || isHov || a.receiveTimer > 0) {
        a.ringMat.opacity = isSel ? 0.95 : a.receiveTimer > 0 ? 0.72 : 0.55
        a.ringMat.color.setHex(a.receiveTimer > 0 ? 0xb6a1e9 : 0x8dabff)
        const sc = isSel ? 1.28 : 1.08
        a.ring.scale.set(sc, sc, 1)
      } else {
        a.ringMat.opacity = a.leader ? 0.38 : 0
        a.ringMat.color.setHex(0xf6d479)
        a.ring.scale.set(1, 1, 1)
      }
    }

    for (let i = worldCallouts.length - 1; i >= 0; i--) {
      const c = worldCallouts[i]
      c.life--
      c.sprite.position.y += 0.005
      c.mat.opacity = Math.min(1, c.life / 35)
      if (c.life <= 0) {
        scene.remove(c.sprite); c.tex.dispose(); c.mat.dispose()
        worldCallouts.splice(i, 1)
      }
    }

    // Act 4 Macro Network & Parallel Strata
    const netAlpha = smoothstep((scrollCur - 0.7) / 0.25)
    netMat.opacity = netAlpha * 0.25
    for (let k = 0; k < parallelRings.length; k++) {
      parallelRings[k].opacity = netAlpha * (0.28 - k * 0.05)
    }
    if (netAlpha > 0.01) {
      const posArr = netGeo.attributes.position.array
      for (let eIdx = 0; eIdx < netEdges.length; eIdx++) {
        const [ia, ib] = netEdges[eIdx]
        const aa = agents[ia], bb = agents[ib]
        posArr[eIdx * 6] = aa.x; posArr[eIdx * 6 + 1] = 2.6 + (ia % 3) * 0.7; posArr[eIdx * 6 + 2] = aa.z
        posArr[eIdx * 6 + 3] = bb.x; posArr[eIdx * 6 + 4] = 2.6 + (ib % 3) * 0.7; posArr[eIdx * 6 + 5] = bb.z
      }
      netGeo.attributes.position.needsUpdate = true
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i]
      rp.r += 0.14
      const s = rp.r / 0.32
      rp.mesh.scale.set(s, s, 1)
      rp.mat.opacity = Math.max(0, (1 - rp.r / rp.maxR) * 0.68)
      if (rp.r >= rp.maxR) {
        scene.remove(rp.mesh); rp.mesh.geometry.dispose(); rp.mat.dispose()
        ripples.splice(i, 1)
      }
    }

    for (let i = arcs.length - 1; i >= 0; i--) {
      const ac = arcs[i]
      ac.t += 0.022
      ac.dotMesh.position.copy(ac.curve.getPoint(Math.min(1, ac.t)))
      ac.mat.opacity = Math.sin(Math.min(1, ac.t) * Math.PI) * 0.65
      if (ac.t >= 1) {
        scene.remove(ac.line, ac.dotMesh); ac.geo.dispose(); ac.mat.dispose(); ac.dotMesh.geometry.dispose(); ac.dotMesh.material.dispose()
        arcs.splice(i, 1)
      }
    }

    if (!reduced) {
      const mp = moteGeo.attributes.position.array
      for (let i = 0; i < moteCount; i++) {
        mp[i * 3 + 1] += 0.008
        if (mp[i * 3 + 1] > 9.5) mp[i * 3 + 1] = 0.8
      }
      moteGeo.attributes.position.needsUpdate = true
    }

    renderer.render(scene, camera)
    rafId = requestAnimationFrame(animate)
  }

  animate()

  return {
    setScrollProgress(p) {
      scrollTarget = Math.max(0, Math.min(1, p))
    },
    triggerCenter() {
      triggerIntervention(0, 0)
    },
    dispose() {
      alive = false
      cancelAnimationFrame(rafId)
      clearAgentLabel()
      dom.removeEventListener('pointermove', onMove)
      dom.removeEventListener('click', onClick)
      window.removeEventListener('resize', onResize)
      renderer.dispose()
    }
  }
}
