/**
 * SOCIUS Interactive 3D Microsociety — R2 Art-Directed Edition
 * "One society. Many possibilities."
 *
 * Continuous single-canvas WebGL / Three.js spatial narrative:
 *   0.00  Hero               — Clean architectural microsociety framed right of editorial typography
 *   0.17  Act 1 (从解构社会，) — Intimate close-up on an individualized capsule agent + relational ties
 *   0.35  Act 2 (到构建社会。) — Pullback into the living heterogeneous community in motion
 *   0.56  Act 3 (再到实验社会。) — Seamless pullback & parallel fork into Twin World A vs World B
 *                               (identical agents & layout, zero disc overlap, cross-world twin hover)
 *   0.78  Act 4 (平行网络与验证) — Buildings dissolve into TWO parallel social networks (no forced re-merge!)
 *   1.00  Act 5 (开始你的研究)   — Calm twin-horizon vista closing the narrative
 *
 * Zero black-gold business styling, zero floating geometric gimmicks, zero external CDN dependencies.
 */

const THREE_SOURCES = ['../vendor/three.module.min.js']

let threePromise = null
async function loadThree() {
  if (!threePromise) {
    threePromise = (async () => {
      for (const url of THREE_SOURCES) {
        try { return await import(url) } catch {}
      }
      return null
    })()
  }
  return threePromise
}

// Compact architectural campus (radius 10.6) so twin worlds at x = -11.8 & +11.8 NEVER overlap!
const WALK_ZONES = [
  { id: 'plaza',     name: '中央广场',   x: 0.0,  z: 0.0,  r: 2.7 },
  { id: 'nw_court',  name: '北侧庭院',   x: -4.2, z: -3.2, r: 1.5 },
  { id: 'ne_court',  name: '东侧连廊',   x: 4.4,  z: -3.0, r: 1.5 },
  { id: 'sw_lounge', name: '社区坐席区', x: -4.2, z: 3.6,  r: 1.6 },
  { id: 'se_deck',   name: '南侧观景台', x: 4.2,  z: 3.6,  r: 1.5 }
]

const AGENT_PROFILES = [
  { role: '高校研究生', trait: '关注公共议题 · 审慎核查' },
  { role: '社区活跃者', trait: '高频互动 · 偏好即时讨论' },
  { role: '跨群连接者', trait: '多元关注 · 桥梁传播节点' },
  { role: '职场青年',   trait: '关注就业与日常议题' },
  { role: '静默观察者', trait: '选择性浏览 · 低频表态' },
  { role: '内容创作者', trait: '持续发帖 · 影响局部话题' }
]

// Warm, harmonious, low-saturation designer-toy garment palette
const COAT_PALETTE = [
  0xe48d7b, // muted coral
  0xe7b580, // warm apricot
  0x8da6ec, // periwinkle
  0xaf9cdd, // iris lavender
  0x87bcd4, // mist blue
  0xdc99ae, // dusty rose
  0xe4d199, // soft cream
  0x96b8ab  // muted sage-mist
]

const PANTS_PALETTE = [0x2d3242, 0x383e50, 0x414454, 0x2a2f3d]
const SKIN_PALETTE = [0xfde2c8, 0xf8d8be, 0xf2ccb0, 0xfae0c6]

const STATE_LABELS = {
  walking: '漫步中',
  pausing: '驻足观察',
  phone: '浏览信息流',
  chatting: '社区交流',
  receiving: '响应信息变化'
}

function clamp01(v) { return Math.max(0, Math.min(1, v)) }
function smootherstep(t) {
  const c = clamp01(t)
  return c * c * c * (c * (c * 6 - 15) + 10)
}

// Deterministic per-agent visual recipe so World A & World B share 100% identical individuals
function getAgentRecipe(i) {
  const h = ((i * 2654435761) >>> 0) % 1000 / 1000
  const h2 = (((i + 17) * 1597334677) >>> 0) % 1000 / 1000
  const styles = ['hoodie', 'coat', 'shirt', 'tee']
  const accPool = ['none', 'none', 'none', 'glasses', 'backpack', 'headphones', 'cap', 'none']
  return {
    heightScale: 0.91 + h * 0.18,         // 0.91 .. 1.09
    widthScale: 0.92 + h2 * 0.16,         // 0.92 .. 1.08
    garment: styles[i % styles.length],
    accessory: i === 0 ? 'glasses' : accPool[(i * 3 + 1) % accPool.length],
    coatHex: COAT_PALETTE[i % COAT_PALETTE.length],
    pantsHex: PANTS_PALETTE[i % PANTS_PALETTE.length],
    skinHex: SKIN_PALETTE[i % SKIN_PALETTE.length],
    strideSpeed: 0.017 + (i % 5) * 0.0032,
    prefersPhone: i % 4 === 1
  }
}

// Minimalist borderless editorial label for clicked agent
function makeAgentSprite(THREE, line1, line2, accent = '#9AB4FF') {
  const cvs = document.createElement('canvas')
  cvs.width = 480
  cvs.height = 112
  const ctx = cvs.getContext('2d')
  ctx.clearRect(0, 0, 480, 112)

  ctx.fillStyle = 'rgba(13, 14, 18, 0.84)'
  ctx.beginPath()
  ctx.roundRect(24, 12, 432, 72, 4)
  ctx.fill()

  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.arc(46, 39, 4, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#F4F5F8'
  ctx.font = '500 22px Inter, -apple-system, "PingFang SC", sans-serif'
  ctx.fillText(line1, 60, 46)

  ctx.fillStyle = '#9EA2B0'
  ctx.font = '400 17px Inter, -apple-system, "PingFang SC", sans-serif'
  ctx.fillText(line2, 60, 72)

  ctx.strokeStyle = 'rgba(244, 245, 248, 0.28)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(240, 84)
  ctx.lineTo(240, 108)
  ctx.stroke()

  const tex = new THREE.CanvasTexture(cvs)
  tex.minFilter = THREE.LinearFilter
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  const sprite = new THREE.Sprite(mat)
  sprite.scale.set(3.4, 0.79, 1)
  sprite.renderOrder = 30
  return { sprite, tex, mat }
}

// Borderless typographic condition title floating cleanly above each parallel world (NO box/card/border!)
function makeFloatingConditionTitle(THREE, label, color) {
  const cvs = document.createElement('canvas')
  cvs.width = 512
  cvs.height = 96
  const ctx = cvs.getContext('2d')
  ctx.clearRect(0, 0, 512, 96)

  ctx.textAlign = 'center'
  ctx.fillStyle = color
  ctx.font = '500 32px "Noto Serif SC", "Songti SC", Georgia, serif'
  ctx.fillText(label, 256, 58)

  const tex = new THREE.CanvasTexture(cvs)
  tex.minFilter = THREE.LinearFilter
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false })
  const sprite = new THREE.Sprite(mat)
  sprite.scale.set(8.6, 1.6, 1)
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
  const isCompact = window.innerWidth < 820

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

  renderer.setPixelRatio(Math.min(isCompact ? 1.5 : 2, window.devicePixelRatio || 1))
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight)
  renderer.shadowMap.enabled = !isCompact
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  container.replaceChildren(renderer.domElement)

  // Quiet charcoal gallery space (#0C0D11)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0c0d11)
  scene.fog = new THREE.FogExp2(0x0c0d11, 0.0085)

  const camera = new THREE.PerspectiveCamera(
    32,
    (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
    0.5,
    220
  )

  // Soft Architectural Gallery Lighting (cool-neutral sky + warm key + periwinkle fill + iris rim)
  const hemi = new THREE.HemisphereLight(0xeef2ff, 0x232632, 1.08)
  scene.add(hemi)

  const keyLight = new THREE.DirectionalLight(0xfff3e4, 1.85)
  keyLight.position.set(16, 28, 15)
  if (!isCompact) {
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(2048, 2048)
    keyLight.shadow.camera.near = 4
    keyLight.shadow.camera.far = 90
    const dCam = 28
    keyLight.shadow.camera.left = -dCam
    keyLight.shadow.camera.right = dCam
    keyLight.shadow.camera.top = dCam
    keyLight.shadow.camera.bottom = -dCam
    keyLight.shadow.bias = -0.0005
  }
  scene.add(keyLight)

  const fillLight = new THREE.DirectionalLight(0xc9daff, 0.78)
  fillLight.position.set(-16, 16, 14)
  scene.add(fillLight)

  const rimLight = new THREE.DirectionalLight(0xb6a1e9, 0.55)
  rimLight.position.set(-12, 14, -20)
  scene.add(rimLight)

  // Infinite ground plane for raycasting
  const groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({ color: 0x0c0d11, roughness: 0.97, metalness: 0.02 })
  )
  groundMesh.rotation.x = -Math.PI / 2
  groundMesh.receiveShadow = true
  scene.add(groundMesh)

  // Shared Agent Geometries (lean draw calls & memory)
  const geoHead = new THREE.SphereGeometry(0.195, 18, 18)
  const geoTorso = new THREE.CapsuleGeometry(0.215, 0.31, 8, 14)
  const geoCoatSkirt = new THREE.CylinderGeometry(0.21, 0.24, 0.24, 14)
  const geoHoodBump = new THREE.SphereGeometry(0.14, 10, 8)
  const geoCollar = new THREE.TorusGeometry(0.155, 0.028, 8, 18)
  const geoArm = new THREE.CapsuleGeometry(0.058, 0.22, 5, 8)
  const geoLeg = new THREE.CapsuleGeometry(0.07, 0.24, 5, 8)
  const geoShadowDisc = new THREE.CircleGeometry(0.29, 16)
  const geoGlassesRing = new THREE.TorusGeometry(0.048, 0.009, 6, 14)
  const geoBackpack = new THREE.BoxGeometry(0.22, 0.26, 0.11)
  const geoCapCrown = new THREE.SphereGeometry(0.202, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48)
  const geoCapBrim = new THREE.CylinderGeometry(0.20, 0.21, 0.024, 14, 1, false, -Math.PI * 0.35, Math.PI * 0.7)
  const geoHeadphoneBand = new THREE.TorusGeometry(0.215, 0.015, 6, 18, Math.PI)
  const geoEarCup = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10)
  const geoPhone = new THREE.BoxGeometry(0.055, 0.095, 0.012)

  const matShadowDisc = new THREE.MeshBasicMaterial({ color: 0x050508, transparent: true, opacity: 0.34, depthWrite: false })
  const matGlasses = new THREE.MeshStandardMaterial({ color: 0x262934, roughness: 0.3, metalness: 0.6 })
  const matCollarWhite = new THREE.MeshStandardMaterial({ color: 0xe9ecf2, roughness: 0.65 })
  const matAccessoryMuted = new THREE.MeshStandardMaterial({ color: 0x4b5166, roughness: 0.65 })
  const matPhoneGlow = new THREE.MeshBasicMaterial({ color: 0xcfe0ff })

  // Helper: Build one complete Architectural Microsociety Campus with independent fadeable materials
  function buildSocietyCampus(accentHex, agentCount) {
    const root = new THREE.Group()
    const archGroup = new THREE.Group()
    root.add(archGroup)

    // Per-campus architectural materials so World B can fade in smoothly (0->1) AND both can dissolve into networks in Act 4!
    const archMats = []
    const makeArchMat = (opts) => {
      const m = new THREE.MeshStandardMaterial({ ...opts, transparent: true, opacity: opts.opacity ?? 1 })
      m.userData.baseOpacity = opts.opacity ?? 1
      archMats.push(m)
      return m
    }

    const mBaseDark  = makeArchMat({ color: 0x161820, roughness: 0.9, metalness: 0.04 })
    const mPlinth    = makeArchMat({ color: 0x2b2f3d, roughness: 0.85, metalness: 0.05 })
    const mConcrete  = makeArchMat({ color: 0x5c6273, roughness: 0.78, metalness: 0.05 })
    const mLightSlab = makeArchMat({ color: 0x8e95a8, roughness: 0.72, metalness: 0.06 })
    const mPewter    = makeArchMat({ color: 0x7b8399, roughness: 0.38, metalness: 0.45 })
    const mGlass     = makeArchMat({ color: 0xcfdfff, roughness: 0.14, metalness: 0.1, opacity: 0.30 })
    const mDarkGlass = makeArchMat({ color: 0x1e2433, roughness: 0.22, metalness: 0.25 })
    const mWarmWin   = makeArchMat({ color: 0xf4e3c6, emissive: 0xc9a876, emissiveIntensity: 0.42, roughness: 0.35 })
    const mPath      = makeArchMat({ color: 0x3b4052, roughness: 0.86, metalness: 0.04 })
    const mBench     = makeArchMat({ color: 0x7a6a5d, roughness: 0.82 })
    const mTrunk     = makeArchMat({ color: 0x594d44, roughness: 0.92 })
    const mFoliageA  = makeArchMat({ color: 0x586865, roughness: 0.88 })
    const mFoliageB  = makeArchMat({ color: 0x677772, roughness: 0.86 })

    // Compact architectural circular plinth (radius 10.6 -> never overlaps twin!)
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.75, 0.16, 64), mBaseDark)
    baseDisc.position.y = 0.08
    baseDisc.receiveShadow = true
    archGroup.add(baseDisc)

    const baseRimMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
    baseRimMat.userData.baseOpacity = 0.24
    archMats.push(baseRimMat)
    const baseRim = new THREE.Mesh(new THREE.RingGeometry(10.48, 10.58, 80), baseRimMat)
    baseRim.rotation.x = -Math.PI / 2
    baseRim.position.y = 0.17
    archGroup.add(baseRim)

    const addBox = (w, h, d, x, y, z, mat, cast = true) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
      m.position.set(x, y, z)
      m.castShadow = cast && !isCompact
      m.receiveShadow = true
      archGroup.add(m)
      return m
    }

    // Helper: Detailed Architectural Building with floor slab ledges, recessed warm window bands & entrance
    const addBuilding = (x, z, w, h, d, floors, bodyMat = mConcrete, roofMat = mLightSlab) => {
      addBox(w, h, d, x, 0.18 + h / 2, z, bodyMat)
      // Rooftop parapet cap
      addBox(w + 0.08, 0.09, d + 0.08, x, 0.18 + h + 0.04, z, roofMat, false)
      // Horizontal floor slab bands + recessed warm window strips
      for (let f = 1; f < floors; f++) {
        const fy = 0.18 + (h / floors) * f
        addBox(w + 0.04, 0.055, d + 0.04, x, fy, z, roofMat, false)
        addBox(w * 0.76, 0.16, d + 0.025, x, fy - 0.28, z, mDarkGlass, false)
        addBox(w * 0.54, 0.08, d + 0.032, x, fy - 0.28, z, mWarmWin, false)
      }
      // Ground-floor dark glass entrance recess
      addBox(w * 0.38, 0.56, d + 0.03, x, 0.18 + 0.28, z, mDarkGlass, false)
    }

    // 1) Central Civic Forum (stepped slate amphitheater + pewter columns + frosted skylight canopy — NO gold!)
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.65, 0.18, 48), mPlinth)
    p1.position.y = 0.24
    p1.receiveShadow = true
    archGroup.add(p1)

    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.82, 0.14, 48), mConcrete)
    p2.position.y = 0.39
    p2.receiveShadow = true
    archGroup.add(p2)

    // Minimal pewter columns supporting a clean frosted glass oculus
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.15, 10), mPewter)
      col.position.set(Math.cos(a) * 1.55, 1.52, Math.sin(a) * 1.55)
      col.castShadow = !isCompact
      archGroup.add(col)
    }
    const canopyRing = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.075, 10, 48), mLightSlab)
    canopyRing.rotation.x = Math.PI / 2
    canopyRing.position.y = 2.6
    archGroup.add(canopyRing)

    const canopyGlass = new THREE.Mesh(new THREE.RingGeometry(0.55, 1.78, 40), mGlass)
    canopyGlass.rotation.x = -Math.PI / 2
    canopyGlass.position.y = 2.6
    archGroup.add(canopyGlass)

    const plazaLight = new THREE.PointLight(accentHex, 0.95, 14, 1.8)
    plazaLight.position.set(0, 2.5, 0)
    archGroup.add(plazaLight)

    // 2) Architectural Blocks (placed cleanly outside walk zones so agents never clip into walls!)
    // North-West Residences / Studios
    addBox(4.2, 0.14, 3.8, -5.8, 0.22, -5.4, mPlinth, false)
    addBuilding(-6.6, -5.8, 1.7, 3.3, 1.5, 4, mConcrete, mLightSlab)
    addBuilding(-4.8, -6.2, 1.45, 2.35, 1.35, 3, mLightSlab, mConcrete)

    // North-East Glass Library / Signal Pavilion (no floating icosahedron!)
    addBox(4.0, 0.14, 3.6, 5.8, 0.22, -5.2, mPlinth, false)
    addBox(2.4, 1.95, 2.1, 6.2, 1.24, -5.6, mGlass, false)
    addBox(2.75, 0.12, 2.45, 6.2, 2.26, -5.6, mLightSlab)
    addBox(1.2, 1.2, 1.0, 6.2, 0.88, -5.6, mDarkGlass, false)
    addBox(0.95, 0.08, 0.95, 6.2, 1.5, -5.6, mWarmWin, false)

    // South-West Courtyard Gallery & Low Pavilion
    addBox(4.2, 0.14, 3.6, -5.8, 0.22, 5.6, mPlinth, false)
    addBuilding(-6.6, 5.8, 2.0, 1.65, 1.35, 2, mConcrete, mLightSlab)

    // South-East Observatory Deck
    addBox(4.0, 0.14, 3.6, 5.8, 0.22, 5.6, mPlinth, false)
    addBuilding(6.5, 6.0, 1.85, 1.85, 1.45, 2, mLightSlab, mConcrete)

    // Connecting Paved Walkways
    const addWalk = (ax, az, bx, bz, width = 1.05) => {
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz)
      const w = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, len), mPath)
      w.position.set((ax + bx) / 2, 0.19, (az + bz) / 2)
      w.rotation.y = Math.atan2(dx, dz)
      w.receiveShadow = true
      archGroup.add(w)
    }
    addWalk(0, 0, -4.4, -3.4)
    addWalk(0, 0, 4.4, -3.2)
    addWalk(0, 0, -4.4, 3.6)
    addWalk(0, 0, 4.4, 3.6)
    addWalk(-4.4, -3.4, 4.4, -3.2, 0.78)
    addWalk(-4.4, 3.6, 4.4, 3.6, 0.78)

    // Lived-in Public Micro-Details: Courtyard Benches & Low Bollard Lamps
    const benches = [
      [-2.1, -0.2, Math.PI / 2], [2.1, 0.2, Math.PI / 2],
      [-3.4, 4.4, 0.2], [3.5, -3.8, -0.3]
    ]
    for (const [bx, bz, rot] of benches) {
      const bg = new THREE.Group()
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.07, 0.24), mBench)
      seat.position.y = 0.22
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.2), mPewter)
      leg1.position.set(-0.28, 0.1, 0)
      const leg2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.2), mPewter)
      leg2.position.set(0.28, 0.1, 0)
      bg.add(seat, leg1, leg2)
      bg.position.set(bx, 0.22, bz)
      bg.rotation.y = rot
      archGroup.add(bg)
    }

    const bollards = [[-3.1, -2.0], [3.1, -2.0], [-3.1, 2.2], [3.1, 2.2], [0, -4.2], [0, 4.3]]
    for (const [lx, lz] of bollards) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.42, 8), mPewter)
      post.position.set(lx, 0.38, lz)
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.07, 8), mWarmWin)
      cap.position.set(lx, 0.58, lz)
      archGroup.add(post, cap)
    }

    // Varied Architectural Scale-Model Trees (3 distinct silhouettes, muted olive/sage palette)
    const treeSpecs = [
      [-3.2, -5.6, 0], [2.6, -5.4, 1], [-7.6, -1.2, 1], [7.6, -1.0, 0],
      [-7.4, 2.2, 2], [7.5, 2.4, 1], [-2.2, 6.2, 0], [2.5, 6.4, 2],
      [-5.2, 0.5, 2], [5.2, 0.4, 2]
    ]
    for (let i = 0; i < treeSpecs.length; i++) {
      const [tx, tz, kind] = treeSpecs[i]
      const tg = new THREE.Group()
      const fm = i % 2 === 0 ? mFoliageA : mFoliageB
      if (kind === 0) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.72, 7), mTrunk)
        trunk.position.y = 0.36
        const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), fm)
        c1.position.y = 0.92
        const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), fm)
        c2.position.set(0.2, 1.08, 0.08)
        tg.add(trunk, c1, c2)
      } else if (kind === 1) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.9, 7), mTrunk)
        trunk.position.y = 0.45
        const c1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.55, 6, 10), fm)
        c1.position.y = 1.25
        tg.add(trunk, c1)
      } else {
        const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), fm)
        c1.position.y = 0.24
        const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), fm)
        c2.position.set(0.2, 0.18, 0.12)
        tg.add(c1, c2)
      }
      tg.position.set(tx, 0.17, tz)
      archGroup.add(tg)
    }

    // Individualized Capsule Agents (shared deterministic recipes between World A & World B!)
    const agents = []
    const pickables = []
    const agentFadeMats = []

    for (let i = 0; i < agentCount; i++) {
      const rec = getAgentRecipe(i)
      const zone = WALK_ZONES[i % WALK_ZONES.length]
      const ang = (i * 2.39996) % (Math.PI * 2)
      const rad = i === 0 ? 1.15 : 0.65 + (i % 4) * 0.34
      const g = new THREE.Group()

      const coatMat = new THREE.MeshStandardMaterial({ color: rec.coatHex, roughness: 0.5, metalness: 0.03, transparent: true, opacity: 1 })
      const pantsMat = new THREE.MeshStandardMaterial({ color: rec.pantsHex, roughness: 0.78, transparent: true, opacity: 1 })
      const skinMat = new THREE.MeshStandardMaterial({ color: rec.skinHex, roughness: 0.48, transparent: true, opacity: 1 })
      agentFadeMats.push(coatMat, pantsMat, skinMat)

      const isLeader = i % 7 === 0

      // Contact shadow
      const sh = new THREE.Mesh(geoShadowDisc, matShadowDisc)
      sh.rotation.x = -Math.PI / 2
      sh.position.y = 0.02

      // Body sub-group scaled for individualized height/build
      const body = new THREE.Group()
      body.scale.set(rec.widthScale, rec.heightScale, rec.widthScale)

      const leftLeg = new THREE.Mesh(geoLeg, pantsMat)
      leftLeg.position.set(-0.095, 0.21, 0)
      const rightLeg = new THREE.Mesh(geoLeg, pantsMat)
      rightLeg.position.set(0.095, 0.21, 0)

      const torso = new THREE.Mesh(geoTorso, coatMat)
      torso.position.y = 0.64
      torso.castShadow = !isCompact

      // Garment silhouette detail (subtle, refined designer-toy differences)
      if (rec.garment === 'coat') {
        const hem = new THREE.Mesh(geoCoatSkirt, coatMat)
        hem.position.y = 0.45
        body.add(hem)
      } else if (rec.garment === 'hoodie') {
        const hood = new THREE.Mesh(geoHoodBump, coatMat)
        hood.position.set(0, 0.89, -0.14)
        body.add(hood)
      } else if (rec.garment === 'shirt') {
        const col = new THREE.Mesh(geoCollar, matCollarWhite)
        col.rotation.x = Math.PI / 2
        col.position.y = 0.90
        body.add(col)
      }

      const leftArm = new THREE.Mesh(geoArm, coatMat)
      leftArm.position.set(-0.26, 0.65, 0)
      const rightArm = new THREE.Mesh(geoArm, coatMat)
      rightArm.position.set(0.26, 0.65, 0)
      if (rec.garment === 'tee') {
        leftArm.scale.set(0.95, 0.86, 0.95)
        rightArm.scale.set(0.95, 0.86, 0.95)
      }

      // Tiny phone in right hand (shown when glancing at phone!)
      const phone = new THREE.Mesh(geoPhone, matPhoneGlow)
      phone.position.set(0, -0.16, 0.09)
      phone.rotation.x = -0.5
      phone.visible = false
      rightArm.add(phone)

      // Clean smooth round head (NO hair, NO facial features!)
      const head = new THREE.Mesh(geoHead, skinMat)
      head.position.y = 1.11
      head.castShadow = !isCompact

      // Subtle signature accessories (glasses / backpack / headphones / minimal cap)
      if (rec.accessory === 'glasses') {
        const glL = new THREE.Mesh(geoGlassesRing, matGlasses)
        glL.position.set(-0.062, 0.01, 0.19)
        const glR = new THREE.Mesh(geoGlassesRing, matGlasses)
        glR.position.set(0.062, 0.01, 0.19)
        head.add(glL, glR)
      } else if (rec.accessory === 'headphones') {
        const band = new THREE.Mesh(geoHeadphoneBand, matAccessoryMuted)
        band.position.y = 0.02
        const cupL = new THREE.Mesh(geoEarCup, matAccessoryMuted)
        cupL.rotation.z = Math.PI / 2; cupL.position.set(-0.20, 0.0, 0)
        const cupR = new THREE.Mesh(geoEarCup, matAccessoryMuted)
        cupR.rotation.z = Math.PI / 2; cupR.position.set(0.20, 0.0, 0)
        head.add(band, cupL, cupR)
      } else if (rec.accessory === 'cap') {
        const crown = new THREE.Mesh(geoCapCrown, matAccessoryMuted)
        crown.position.y = 0.02
        const brim = new THREE.Mesh(geoCapBrim, matAccessoryMuted)
        brim.position.set(0, 0.03, 0.07)
        head.add(crown, brim)
      } else if (rec.accessory === 'backpack') {
        const pack = new THREE.Mesh(geoBackpack, matAccessoryMuted)
        pack.position.set(0, 0.65, -0.22)
        body.add(pack)
      }

      body.add(leftLeg, rightLeg, torso, leftArm, rightArm, head)

      // Selection / hover halo ring
      const ringMat = new THREE.MeshBasicMaterial({
        color: accentHex, transparent: true, opacity: 0, side: THREE.DoubleSide
      })
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.40, 24), ringMat)
      ring.rotation.x = -Math.PI / 2
      ring.position.y = 0.03

      // Elevated luminous network node orb (appears in Act 4 Dual Networks)
      const nodeMat = new THREE.MeshBasicMaterial({ color: rec.coatHex, transparent: true, opacity: 0 })
      const nodeOrb = new THREE.Mesh(new THREE.SphereGeometry(isLeader ? 0.30 : 0.21, 14, 14), nodeMat)
      nodeOrb.position.y = 1.95

      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.48, 1.9, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      )
      hitMesh.position.y = 0.9
      hitMesh.userData.agentIndex = i

      g.add(sh, body, ring, nodeOrb, hitMesh)
      const sx = i === 0 ? 0.9 : zone.x + Math.cos(ang) * rad
      const sz = i === 0 ? 1.15 : zone.z + Math.sin(ang) * rad
      g.position.set(sx, 0.45, sz)
      root.add(g)
      pickables.push(hitMesh)

      const prof = AGENT_PROFILES[i % AGENT_PROFILES.length]
      const targetZ = WALK_ZONES[(i * 3 + 1) % WALK_ZONES.length]
      agents.push({
        id: `A-${String(i + 1).padStart(2, '0')}`,
        role: isLeader ? `${prof.role} · 核心节点` : prof.role,
        trait: prof.trait,
        leader: isLeader,
        coatHex: rec.coatHex,
        prefersPhone: rec.prefersPhone,
        group: g, body, leftLeg, rightLeg, leftArm, rightArm, head, phone, ring, ringMat, nodeOrb, nodeMat,
        x: sx, z: sz,
        tx: targetZ.x + Math.cos(i) * 1.1,
        tz: targetZ.z + Math.sin(i) * 1.1,
        speed: rec.strideSpeed,
        state: i % 4 === 1 ? 'phone' : i % 3 === 0 ? 'chatting' : 'walking',
        wait: (i * 19) % 100,
        receiveTimer: 0,
        district: zone.name,
        phase: i * 1.15
      })
    }

    // Per-campus Social Network Layer (for Act 4: TWO parallel social networks!)
    const netGroup = new THREE.Group()
    const followEdges = []
    const propEdges = []
    for (let i = 0; i < agents.length; i++) {
      followEdges.push([i, (i + 1) % agents.length])
      followEdges.push([i, (i + 5) % agents.length])
      if (i % 2 === 0) propEdges.push([i, (i + (accentHex === 0x8dabff ? 3 : 8)) % agents.length])
    }
    const fGeo = new THREE.BufferGeometry()
    fGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(followEdges.length * 6), 3))
    const fMat = new THREE.LineBasicMaterial({ color: 0x8fa4d8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })

    const pGeo = new THREE.BufferGeometry()
    pGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(propEdges.length * 6), 3))
    const pMat = new THREE.LineBasicMaterial({ color: accentHex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })

    netGroup.add(new THREE.LineSegments(fGeo, fMat), new THREE.LineSegments(pGeo, pMat))
    root.add(netGroup)

    // Helper to set architectural opacity smoothly (worldReveal * archDissolve)
    function setArchitectureOpacity(alpha) {
      for (const m of archMats) {
        m.opacity = m.userData.baseOpacity * alpha
      }
      plazaLight.intensity = 0.95 * alpha
      archGroup.visible = alpha > 0.015
    }

    function setAgentsOpacity(alpha) {
      for (const m of agentFadeMats) m.opacity = alpha
    }

    return {
      root, archGroup, agents, pickables, plazaLight,
      followEdges, propEdges, fGeo, fMat, pGeo, pMat,
      setArchitectureOpacity, setAgentsOpacity
    }
  }

  const AGENT_N = isCompact ? 16 : 24
  const worldA = buildSocietyCampus(0x8dabff, AGENT_N)
  const worldB = buildSocietyCampus(0xb6a1e9, AGENT_N)
  worldB.root.visible = false
  worldB.setArchitectureOpacity(0)
  worldB.setAgentsOpacity(0)
  scene.add(worldA.root)
  scene.add(worldB.root)

  // Act 1 Deconstruct: Subtle Relational Tie Lines radiating from Spotlight Agent A-01
  const spotTieIndices = [1, 3, 6, 9, 13]
  const spotTieGeo = new THREE.BufferGeometry()
  spotTieGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(spotTieIndices.length * 6), 3))
  const spotTieMat = new THREE.LineBasicMaterial({ color: 0xb4c8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
  const spotTieLines = new THREE.LineSegments(spotTieGeo, spotTieMat)
  worldA.root.add(spotTieLines)

  // Borderless editorial condition labels floating cleanly above the two parallel worlds
  const titleA = makeFloatingConditionTitle(THREE, '显示点赞数量', '#9AB4FF')
  const titleB = makeFloatingConditionTitle(THREE, '隐藏点赞数量', '#C0ADEF')
  titleA.sprite.position.set(-11.8, 5.2, -3.5)
  titleB.sprite.position.set(11.8, 5.2, -3.5)
  scene.add(titleA.sprite, titleB.sprite)

  // Clicked Agent Label (distance-normalized so it never blows up on zoom!)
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
    if (idx < 0 || idx >= worldA.agents.length) return
    const a = worldA.agents[idx]
    agentLabel = makeAgentSprite(THREE, `${a.id} · ${a.role}`, `${a.trait} · ${STATE_LABELS[a.state] || a.state}`, '#9AB4FF')
    scene.add(agentLabel.sprite)
  }

  // Ripples & Propagation Arcs
  const ripples = []
  const arcs = []

  function spawnRipple(parent, x, z, color = 0x8dabff, maxR = 6.2) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.58, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 48), mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, 0.48, z)
    parent.add(mesh)
    ripples.push({ parent, mesh, mat, r: 0.24, maxR })
  }

  function spawnArc(parent, ax, az, bx, bz, color = 0xa8c2ff, yBase = 1.35) {
    const start = new THREE.Vector3(ax, yBase, az)
    const end = new THREE.Vector3(bx, yBase, bz)
    const mid = new THREE.Vector3((ax + bx) / 2, yBase + 1.5 + Math.min(1.6, start.distanceTo(end) * 0.22), (az + bz) / 2)
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end)
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24))
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    const line = new THREE.Line(geo, mat)
    const dotMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf4f7ff, toneMapped: false })
    )
    parent.add(line, dotMesh)
    arcs.push({ parent, line, geo, mat, dotMesh, curve, t: 0 })
  }

  function triggerCampusPulse(campus, x, z, accentHex, disperse = false) {
    spawnRipple(campus.root, x, z, accentHex, 6.8)
    const reacted = []
    for (const a of campus.agents) {
      if (Math.hypot(a.x - x, a.z - z) < 7.2) {
        a.state = 'receiving'
        a.receiveTimer = 140
        a.wait = 80
        a.group.rotation.y = Math.atan2(x - a.x, z - a.z)
        reacted.push(a)
      }
    }
    const arcCount = disperse ? Math.min(2, reacted.length) : Math.min(4, reacted.length)
    for (let k = 0; k < arcCount; k++) {
      const src = reacted[k]
      const dst = campus.agents[(campus.agents.indexOf(src) + (disperse ? 7 : 3)) % campus.agents.length]
      spawnArc(campus.root, src.x, src.z, dst.x, dst.z, accentHex)
    }
  }

  function triggerIntervention(x, z) {
    if (worldB.root.visible) {
      triggerCampusPulse(worldA, 0, 0, 0x8dabff, false)
      triggerCampusPulse(worldB, 0, 0, 0xb6a1e9, true)
    } else {
      triggerCampusPulse(worldA, x, z, 0x8dabff, false)
    }
    if (selectedIdx >= 0) showAgentLabel(selectedIdx)
  }

  // 5-Stage Smooth Camera Keyframes aligned directly to 5 scenes (direct transition from Act 3 Fork -> Act 5 Closing)
  const KEYFRAMES = [
    { p: 0.00, pos: new THREE.Vector3(21.5, 14.8, 24.0), look: new THREE.Vector3(-7.0, 0.7, 1.4) },
    { p: 0.21, pos: new THREE.Vector3(8.6, 5.2, 11.4),   look: new THREE.Vector3(-3.4, 1.0, 0.7) },
    { p: 0.42, pos: new THREE.Vector3(14.5, 13.0, 20.5), look: new THREE.Vector3(-5.2, 0.8, 0.4) },
    { p: 0.64, pos: new THREE.Vector3(0.0, 25.5, 39.5),  look: new THREE.Vector3(0.0, 3.0, -0.5) },
    { p: 0.78, pos: new THREE.Vector3(0.0, 26.5, 41.0),  look: new THREE.Vector3(0.0, 2.8, -0.5) },
    { p: 1.00, pos: new THREE.Vector3(0.0, 34.0, 48.0),  look: new THREE.Vector3(0.0, 1.6, 0.0) }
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
    const localT = smootherstep((p - k0.p) / Math.max(0.001, k1.p - k0.p))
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
    parallaxY = pointerNDC.y * 0.36
  }

  const onMove = ev => {
    updatePointer(ev)
    raycaster.setFromCamera(pointerNDC, camera)
    const activePickables = worldB.root.visible
      ? [...worldA.pickables, ...worldB.pickables]
      : worldA.pickables
    const hits = raycaster.intersectObjects(activePickables, false)
    hoveredIdx = hits.length ? hits[0].object.userData.agentIndex : -1
    dom.style.cursor = hoveredIdx >= 0 ? 'pointer' : 'default'
    callbacks.onHoverAgent?.(hoveredIdx >= 0 ? worldA.agents[hoveredIdx] : null)
  }

  const onClick = ev => {
    updatePointer(ev)
    raycaster.setFromCamera(pointerNDC, camera)
    const activePickables = worldB.root.visible
      ? [...worldA.pickables, ...worldB.pickables]
      : worldA.pickables
    const agentHits = raycaster.intersectObjects(activePickables, false)
    if (agentHits.length) {
      const idx = agentHits[0].object.userData.agentIndex
      if (idx === selectedIdx) { selectedIdx = -1; clearAgentLabel() }
      else showAgentLabel(idx)
      return
    }
    const groundHits = raycaster.intersectObject(groundMesh, false)
    if (groundHits.length) {
      const pt = groundHits[0].point
      if (Math.hypot(pt.x, pt.z) < 28) triggerIntervention(pt.x - worldA.root.position.x, pt.z)
    }
  }

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth
    const h = Math.max(1, container.clientHeight || window.innerHeight)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  }

  let pausedByVisibility = false
  const onVisChange = () => {
    pausedByVisibility = document.hidden
    if (!pausedByVisibility && alive && !rafId) animate()
  }

  dom.addEventListener('pointermove', onMove)
  dom.addEventListener('click', onClick)
  window.addEventListener('resize', onResize)
  document.addEventListener('visibilitychange', onVisChange)

  let rafId = 0, tick = 0, alive = true

  function updateCampusAgents(campus, mode, netAlpha, masterFade = 1) {
    // Pairwise personal-space separation so capsule agents never overlap or crowd awkwardly
    if (!reduced) {
      const minSep = 0.76
      for (let i = 0; i < campus.agents.length; i++) {
        const a = campus.agents[i]
        for (let j = i + 1; j < campus.agents.length; j++) {
          const b = campus.agents[j]
          const dx = a.x - b.x, dz = a.z - b.z
          const d = Math.hypot(dx, dz)
          if (d > 0.001 && d < minSep) {
            const push = (minSep - d) * 0.08
            const nx = dx / d, nz = dz / d
            if (i > 0) { a.x += nx * push; a.z += nz * push }
            b.x -= nx * push; b.z -= nz * push
          }
        }
      }
    }
    for (let i = 0; i < campus.agents.length; i++) {
      const a = campus.agents[i]
      if (a.receiveTimer > 0) {
        a.receiveTimer--
        if (a.receiveTimer === 0) a.state = a.prefersPhone ? 'phone' : 'chatting'
      }
      if (!reduced) {
        const holdSpotlight = mode === 'primary' && i === 0 && scrollCur > 0.14 && scrollCur < 0.34
        if (holdSpotlight) {
          a.x += (0.85 - a.x) * 0.06
          a.z += (1.1 - a.z) * 0.06
          a.leftLeg.rotation.x *= 0.85
          a.rightLeg.rotation.x *= 0.85
          a.head.rotation.y = Math.sin(tick * 0.04) * 0.22
          a.head.rotation.x = 0
          a.phone.visible = false
        } else if (a.wait > 0) {
          a.wait--
          a.leftLeg.rotation.x *= 0.84
          a.rightLeg.rotation.x *= 0.84
          if (a.state === 'phone') {
            a.rightArm.rotation.x += (-0.75 - a.rightArm.rotation.x) * 0.14
            a.leftArm.rotation.x *= 0.85
            a.head.rotation.x += (0.28 - a.head.rotation.x) * 0.14
            a.phone.visible = true
          } else {
            a.phone.visible = false
            a.head.rotation.x *= 0.85
            a.leftArm.rotation.x = a.state === 'chatting' ? Math.sin(tick * 0.08 + a.phase) * 0.22 : 0
            a.rightArm.rotation.x = a.state === 'chatting' ? -Math.sin(tick * 0.08 + a.phase) * 0.22 : 0
            a.head.rotation.y = Math.sin(tick * 0.04 + a.phase) * 0.2
          }
          if (a.wait === 0) {
            const usePlazaBias = mode === 'forkA' && (i % 3 !== 0)
            const nz = usePlazaBias
              ? WALK_ZONES[0]
              : WALK_ZONES[(tick + i * (mode === 'forkB' ? 7 : 5)) % WALK_ZONES.length]
            const ang = ((tick * 13 + i * 37) % 360) * Math.PI / 180
            const r = Math.min(nz.r * 0.82, 0.65 + (i % 3) * 0.45)
            a.tx = nz.x + Math.cos(ang) * r
            a.tz = nz.z + Math.sin(ang) * r
            a.district = nz.name
            a.state = 'walking'
            a.phone.visible = false
          }
        } else {
          a.phone.visible = false
          a.head.rotation.x *= 0.85
          const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz)
          if (d < 0.22) {
            a.wait = 90 + (i * 29 + tick) % 130
            a.state = a.prefersPhone && (tick + i) % 2 === 0 ? 'phone' : (i + tick) % 3 === 0 ? 'pausing' : 'chatting'
          } else {
            a.x += (dx / d) * a.speed
            a.z += (dz / d) * a.speed
            a.group.rotation.y = Math.atan2(dx, dz)
            const stride = Math.sin(tick * 0.16 + a.phase) * 0.42
            a.leftLeg.rotation.x = stride
            a.rightLeg.rotation.x = -stride
            a.leftArm.rotation.x = -stride * 0.6
            a.rightArm.rotation.x = stride * 0.6
          }
        }
      }

      const elev = Math.hypot(a.x, a.z) < 2.75 ? 0.46 : 0.22
      const lift = a.receiveTimer > 0 ? Math.sin(tick * 0.14) * 0.06 + 0.06 : 0
      a.group.position.set(a.x, elev + lift, a.z)

      // Macro network node orb fades in briefly during dissolution, then fades cleanly to 0 in Scene 5
      a.nodeMat.opacity = netAlpha * masterFade * 0.9
      a.nodeOrb.scale.setScalar(0.85 + netAlpha * 0.3)

      // Cross-world Twin Hover Highlight!
      const isSpotlight = mode === 'primary' && i === 0 && scrollCur > 0.14 && scrollCur < 0.34
      const isTwinHighlight = i === hoveredIdx || i === selectedIdx
      if ((isTwinHighlight || isSpotlight || a.receiveTimer > 0) && masterFade > 0.05) {
        a.ringMat.opacity = (isTwinHighlight || isSpotlight ? 0.9 : 0.65) * masterFade
        a.ringMat.color.setHex(mode === 'forkB' ? 0xc0adef : 0x9ab4ff)
        a.ring.scale.setScalar(isTwinHighlight || isSpotlight ? 1.25 : 1.06)
      } else {
        a.ringMat.opacity = 0
        a.ring.scale.setScalar(1)
      }
    }
  }

  function updateCampusNetwork(campus, netAlpha) {
    campus.fMat.opacity = netAlpha * 0.24
    campus.pMat.opacity = netAlpha * 0.68
    if (netAlpha <= 0.01) return
    const fArr = campus.fGeo.attributes.position.array
    for (let k = 0; k < campus.followEdges.length; k++) {
      const [ia, ib] = campus.followEdges[k]
      const aa = campus.agents[ia], bb = campus.agents[ib]
      fArr[k * 6] = aa.x; fArr[k * 6 + 1] = 2.05; fArr[k * 6 + 2] = aa.z
      fArr[k * 6 + 3] = bb.x; fArr[k * 6 + 4] = 2.05; fArr[k * 6 + 5] = bb.z
    }
    campus.fGeo.attributes.position.needsUpdate = true

    const pArr = campus.pGeo.attributes.position.array
    for (let k = 0; k < campus.propEdges.length; k++) {
      const [ia, ib] = campus.propEdges[k]
      const aa = campus.agents[ia], bb = campus.agents[ib]
      pArr[k * 6] = aa.x; pArr[k * 6 + 1] = 2.18; pArr[k * 6 + 2] = aa.z
      pArr[k * 6 + 3] = bb.x; pArr[k * 6 + 4] = 2.18; pArr[k * 6 + 5] = bb.z
    }
    campus.pGeo.attributes.position.needsUpdate = true
  }

  function animate() {
    if (!alive || pausedByVisibility) { rafId = 0; return }
    tick++

    scrollCur += (scrollTarget - scrollCur) * 0.085
    const { pos, look } = sampleCamera(scrollCur)
    pos.x += parallaxX
    pos.y += parallaxY * 0.4
    curPos.lerp(pos, 0.14)
    curLook.lerp(look, 0.14)
    camera.position.copy(curPos)
    camera.lookAt(curLook)

    // 1. Scene 2 (解构社会): Spotlight relational ties fade in around p=0.12..0.30
    const deconstructT = smootherstep((scrollCur - 0.12) / 0.07) * (1 - smootherstep((scrollCur - 0.28) / 0.07))
    spotTieMat.opacity = deconstructT * 0.48
    if (deconstructT > 0.01) {
      const sArr = spotTieGeo.attributes.position.array
      const a0 = worldA.agents[0]
      for (let k = 0; k < spotTieIndices.length; k++) {
        const other = worldA.agents[spotTieIndices[k] % worldA.agents.length]
        sArr[k * 6] = a0.x; sArr[k * 6 + 1] = 1.05; sArr[k * 6 + 2] = a0.z
        sArr[k * 6 + 3] = other.x; sArr[k * 6 + 4] = 1.05; sArr[k * 6 + 5] = other.z
      }
      spotTieGeo.attributes.position.needsUpdate = true
    }

    // 2. Scene 4 (实验社会): Smooth parallel fork (0 -> 1 around p=0.49..0.64), holds cleanly during sticky runway (0.64..0.78)
    const forkT = smootherstep((scrollCur - 0.49) / 0.15)
    const splitX = forkT * 11.8
    worldA.root.position.x = -splitX
    worldB.root.position.x = splitX

    const worldBReveal = smootherstep((forkT - 0.18) / 0.50)

    // 3. Direct smooth fadeout into Scene 5 (品牌宣言收尾): completes to pure charcoal #0C0D11 by p=0.89!
    const masterFade = 1 - smootherstep((scrollCur - 0.78) / 0.11)
    const archDissolve = 1 - smootherstep((scrollCur - 0.76) / 0.09)
    const netAlpha = smootherstep((scrollCur - 0.76) / 0.05) * masterFade

    worldA.root.visible = masterFade > 0.008
    worldB.root.visible = worldBReveal > 0.01 && masterFade > 0.008

    worldA.setArchitectureOpacity(archDissolve * masterFade)
    worldA.setAgentsOpacity(masterFade * (1 - netAlpha * 0.55))
    worldB.setArchitectureOpacity(worldBReveal * archDissolve * masterFade)
    worldB.setAgentsOpacity(worldBReveal * masterFade * (1 - netAlpha * 0.55))

    const condTitleAlpha = smootherstep((forkT - 0.55) / 0.35) * (1 - smootherstep((scrollCur - 0.78) / 0.06))
    titleA.mat.opacity = condTitleAlpha
    titleB.mat.opacity = condTitleAlpha

    keyLight.intensity = 1.85 * (1 - deconstructT * 0.18) * masterFade

    if (!reduced && masterFade > 0.15) {
      if (tick % 190 === 40) {
        spawnRipple(worldA.root, 0, 0, 0x8dabff, 5.8)
        if (worldB.root.visible && worldBReveal > 0.5) spawnRipple(worldB.root, 0, 0, 0xb6a1e9, 5.8)
      }
      if (tick % 70 === 20) {
        const a = worldA.agents[(tick / 7 | 0) % worldA.agents.length]
        const b = worldA.agents[(worldA.agents.indexOf(a) + 3) % worldA.agents.length]
        spawnArc(worldA.root, a.x, a.z, b.x, b.z, 0x8dabff, netAlpha > 0.3 ? 2.1 : 1.25)
        if (worldB.root.visible && worldBReveal > 0.5) {
          const a2 = worldB.agents[(tick / 5 | 0) % worldB.agents.length]
          const b2 = worldB.agents[(worldB.agents.indexOf(a2) + 7) % worldB.agents.length]
          spawnArc(worldB.root, a2.x, a2.z, b2.x, b2.z, 0xb6a1e9, netAlpha > 0.3 ? 2.1 : 1.25)
        }
      }
    }

    updateCampusAgents(worldA, forkT > 0.45 ? 'forkA' : 'primary', netAlpha, masterFade)
    if (worldB.root.visible) updateCampusAgents(worldB, 'forkB', netAlpha * worldBReveal, masterFade)

    updateCampusNetwork(worldA, netAlpha)
    if (worldB.root.visible) updateCampusNetwork(worldB, netAlpha * worldBReveal)

    // Keep clicked agent label distance-normalized (always crisp, never oversized)
    if (selectedIdx >= 0 && agentLabel) {
      const a = worldA.agents[selectedIdx]
      agentLabel.sprite.position.set(worldA.root.position.x + a.x, 2.35, a.z)
      const camDist = camera.position.distanceTo(agentLabel.sprite.position)
      const sc = Math.max(1.2, Math.min(3.8, camDist * 0.13))
      agentLabel.sprite.scale.set(sc, sc * 0.233, 1)
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i]
      rp.r += 0.10
      const s = rp.r / 0.24
      rp.mesh.scale.set(s, s, 1)
      rp.mat.opacity = Math.max(0, (1 - rp.r / rp.maxR) * 0.58)
      if (rp.r >= rp.maxR) {
        rp.parent.remove(rp.mesh); rp.mesh.geometry.dispose(); rp.mat.dispose()
        ripples.splice(i, 1)
      }
    }

    for (let i = arcs.length - 1; i >= 0; i--) {
      const ac = arcs[i]
      ac.t += 0.022
      ac.dotMesh.position.copy(ac.curve.getPoint(Math.min(1, ac.t)))
      ac.mat.opacity = Math.sin(Math.min(1, ac.t) * Math.PI) * 0.68
      if (ac.t >= 1) {
        ac.parent.remove(ac.line, ac.dotMesh)
        ac.geo.dispose(); ac.mat.dispose(); ac.dotMesh.geometry.dispose(); ac.dotMesh.material.dispose()
        arcs.splice(i, 1)
      }
    }

    renderer.render(scene, camera)
    rafId = requestAnimationFrame(animate)
  }

  animate()

  return {
    setScrollProgress(p) {
      scrollTarget = clamp01(p)
    },
    triggerCenter() {
      triggerIntervention(0, 0)
    },
    triggerForkPulse() {
      triggerCampusPulse(worldA, 0, 0, 0x8dabff, false)
      if (worldB.root.visible) triggerCampusPulse(worldB, 0, 0, 0xb6a1e9, true)
    },
    dispose() {
      alive = false
      cancelAnimationFrame(rafId)
      clearAgentLabel()
      dom.removeEventListener('pointermove', onMove)
      dom.removeEventListener('click', onClick)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisChange)
      renderer.dispose()
    }
  }
}
