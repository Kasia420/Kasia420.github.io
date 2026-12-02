import * as THREE from 'three'
import {
  barnGeometry,
  chapelGeometry,
  clotheslineGeometry,
  cornGeometry,
  fenceGeometry,
  gateGeometry,
  groveGeometry,
  mossGeometry,
  mulberry32,
  pageGeometry,
  plaqueTexture,
  ruinGeometry,
  shedGeometry,
  siloGeometry,
  tuftGeometry,
  swampGateGeometry,
  tableGeometry,
  windmillGeometry,
  cowGeometry,
} from './build'
import { unpackImages } from './pack'
import * as GL from './shaders'

/**
 * The night field: one fixed WebGL canvas behind the whole page.
 *
 *  - the hero is the field from the first design: thin straw stalks with seed
 *    heads, swaying, under a black sky; nothing else stands in it
 *  - the flashlight is a soft pool of light that follows the pointer (when the
 *    pointer rests, or on touch screens, it drifts on its own); a click fires a
 *    camera flash that overexposes the field and fades
 *  - scrolling walks forward. The first stretch dips down into the grass and
 *    comes up again; only then do the places appear, one per theme of the CV:
 *    a big weathered church, and far off the ruins of something unrecognisable
 *    (highlights), a path through dry corn (languages and skills), a broken split-rail fence with reeds behind and a barn and silo far beyond
 *    it, a painted plaque for each job and laundry left on a line (experience), a farm with a
 *    leaning house, a collapsing shed, a bare tree and a rusted gate (education),
 *    a table alone in a clearing with the manuscript and
 *    pages blowing about (writing)
 *  - at the very end the field gives way to a marsh: reeds along the bank, black
 *    still water that mirrors what stands in it, bald cypresses hung with moss,
 *    low mist, and a brick gate with iron gates ajar standing in the water
 *  - while a card is read, the camera keeps its place on the other side of the
 *    screen; between sections it looks ahead again
 *  - the field never ends, so the waving and the light go on under every section
 *
 * Reduced motion: one still frame of the field; the camera does not move.
 */
export interface Shot {
  /** scroll (px) at which this card is centred on screen */
  at: number
  /** what to keep in view while the card is read: 'chapel', 'corn', 'house', 'post:<n>', 'wall', 'table' or 'gate' */
  target: string
  /** the side of the screen the card is on; the place is framed on the other side */
  card: 'left' | 'right'
}

export interface WorldLayout {
  /** scroll (px) at which the dive from the hero ends and the highlights begin */
  diveEnd: number
  /** scroll (px) at which the last highlight is read; the chapel is close by then */
  chapel: number
  /** the experience section: the scroll range it covers, and each job's card */
  fence: { from: number; to: number; posts: { at: number; label: string }[] }
  /** scroll (px) at which the last education card is read; the house is close by then */
  house: number
  /** the scroll range (px) of languages and skills: a walk down a path through the corn */
  corn: { from: number; to: number }
  /** scroll (px) at which the writing card is read */
  table: number
  /** the largest scroll (px): the walk ends a few steps before the water */
  marsh: number
  shots: Shot[]
}

export interface LightInfo {
  /** the centre of the pool of light, in CSS px from the top left of the viewport */
  x: number
  y: number
  flash: number
}

/** what the sound follows, so that it moves with the picture */
export interface Weather {
  /** the wind, 0 (dead still) .. 1 (a strong gust) */
  wind: number
  /** 0 at night .. 1 by day, turning over with the light */
  day: number
  /** the blinding sun by the farmhouse, 0..1 */
  blind: number
  /** how far the windmill's wheel has turned, in radians (it turns backwards: the number falls) */
  mill: number
  /** how near the farm is, 0..1 */
  farm: number
  /** how near the marsh is, 0..1 */
  marsh: number
  /** how near the figure hidden in the corn is, 0..1 */
  figure: number
  /** where he is: to the left (-1) or the right (1) of the view, and how far, in metres */
  figureSide: number
  figureDist: number
}

export interface World {
  layout(spec: WorldLayout): void
  /** the wind, the light and where the walk is, for the sound */
  weather(): Weather
  setScroll(y: number): void
  flash(): void
  /** day or night; the light turns over about a second, at once with `instant` (or with reduced motion) */
  setDay(day: boolean, instant?: boolean): void
  /** how far into the blood-orange hour round sunset or sunrise (0..1); eased over a few seconds */
  setDusk(dusk: number): void
  /** the walk alone (the page's words hidden): only then the heat shimmer over the far field, Leatherface and the cows */
  setAlone(on: boolean): void
  /** the opening: how far the view is tilted up into the sky (1 at the start, where the greeting is written; 0 at the name) */
  setSkyLook(v: number): void
  /** how far (CSS px) what sits at the middle of the view moves up on screen as the view tilts down from `v` to level */
  introShift(v: number): number
  /** the tilt `v` at which the page is still `rest` (0..1) of the opening's whole shift below its place */
  introLook(rest: number): number
  /** what is under a point on screen (CSS px): 'house' for the farmhouse, or null */
  pick(x: number, y: number): string | null
}

const K = 1 / 52 // world units walked per scrolled pixel
const TILE = 46 // depth of the strip of grass that travels with the viewer
const SPREAD = 30 // half-width of the field
const FENCE_X = 2.6 // the fence runs on the right of the path
const HOUSE_X = -19 // the farm is on the left: the big house, set well back from the path
const FIGURE_X = 3.1 // the figure in the corn: at its edge on the right, between the first rows, a gap in the stalks in front of him
const MODELS = `${import.meta.env.BASE_URL}assets/models/`

const srgb = (hex: string): THREE.Vector3 => {
  const n = Number.parseInt(hex.replace('#', ''), 16)
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}
const { smoothstep, lerp, degToRad } = THREE.MathUtils

export function createWorld(
  canvas: HTMLCanvasElement,
  opts: { reducedMotion: boolean; onFrame?: (light: LightInfo) => void },
): World | null {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  } catch {
    return null
  }
  const small = matchMedia('(pointer: coarse)').matches || window.innerWidth < 760
  // a graphics chip built into the processor (most laptops without a graphics card) cannot draw the field at Retina
  // sharpness without stuttering: there the field starts at one pixel to the CSS pixel, and the loop below sharpens it a
  // little only if there is room to spare
  const weak = !small && /intel|iris|uhd graphics|hd graphics|radeon\(tm\) graphics|swiftshader|llvmpipe/i.test(gpuName(renderer))
  let ratio = Math.min(window.devicePixelRatio || 1, small ? 1.25 : weak ? 1 : 1.5)
  const maxRatio = Math.min(window.devicePixelRatio || 1, small || weak ? 1.25 : 1.5)
  renderer.setPixelRatio(ratio)
  renderer.setClearColor(0x0a0907, 1)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 170)
  // a picture is sent to the graphics chip as soon as it arrives, not the first time what wears it comes into view
  // (which would stall the walk there for a moment)
  const loadTexture = (url: string): THREE.Texture => new THREE.TextureLoader().load(url, (t) => renderer.initTexture(t))
  const shared = {
    uLightPx: { value: new THREE.Vector2() },
    uR: { value: 400 },
    uFlash: { value: 0 },
    uHorizon: { value: 0 },
    uSpan: { value: 100 },
    uGrainT: { value: 0 },
    uShore: { value: new THREE.Vector2(0, 0) },
    // the day version: a bleached, hazy afternoon over the field, the light turning golden by the marsh
    uDay: { value: 0 },
    uGold: { value: 0 },
    uSunPx: { value: new THREE.Vector2(-1e5, -1e5) },
    uRes: { value: new THREE.Vector2(1, 1) },
    uSunDir: { value: new THREE.Vector3(-0.35, 0.85, -0.4).normalize() },
    uBlind: { value: 0 },
    uWind: { value: 0.3 },
    uSunFacing: { value: 0 },
    uBend: { value: new THREE.Vector4(-1e4, -1e4, 0, 0) }, // the corridor through the corn winds (bendX)
    uChill: { value: 0 },
    uDusk: { value: 0 },
    uNoText: { value: 0 }, // the walk alone (CV text off), eased: the light plays on the laundry
    uTrack: { value: new THREE.Vector4(1e5, 1e5, 1e5, 1e5) }, // the trodden track to the farmhouse (grass and ground)
  }
  const straw = srgb('#c9ad6a')
  const paper = srgb('#f6f1e7')

  // ---- sky ----
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: GL.SKY_VERT, fragmentShader: GL.SKY_FRAG, depthTest: false, depthWrite: false, uniforms: { ...shared } }),
  )
  sky.frustumCulled = false
  sky.renderOrder = -10
  scene.add(sky)

  // ---- grass ----
  const N_NIGHT = small ? 8000 : 20000 // tufts of five blades (thick enough that no ground shows through in the light)
  const N = small ? 11000 : 26000 // by day: the sun shows every gap between the blades, so the field is thicker
  const N_FRONT = small ? 16000 : 40000 // by day at the opening, under the name: thicker still
  const rand = mulberry32(2026)
  const offset = new Float32Array(N_FRONT * 3)
  const height = new Float32Array(N_FRONT)
  const tone = new Float32Array(N_FRONT)
  const phase = new Float32Array(N_FRONT)
  const head = new Float32Array(N_FRONT)
  for (let i = 0; i < N_FRONT; i++) {
    const r = rand() * 2 - 1
    offset[i * 3] = Math.sign(r) * Math.abs(r) ** 1.3 * SPREAD // a little denser where the walk goes, but no thin patches at the sides
    offset[i * 3 + 2] = -rand() * TILE
    height[i] = 0.55 + rand() * 0.8
    tone[i] = rand()
    phase[i] = rand() * Math.PI * 2
    head[i] = rand() < 0.38 ? 1 : 0
  }
  const stalk = tuftGeometry(5) // five blades fanned from each root
  const grassGeo = new THREE.InstancedBufferGeometry()
  grassGeo.index = stalk.index
  grassGeo.setAttribute('position', stalk.getAttribute('position'))
  grassGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offset, 3))
  grassGeo.setAttribute('aHeight', new THREE.InstancedBufferAttribute(height, 1))
  grassGeo.setAttribute('aTone', new THREE.InstancedBufferAttribute(tone, 1))
  grassGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1))
  grassGeo.setAttribute('aHead', new THREE.InstancedBufferAttribute(head, 1))
  grassGeo.instanceCount = N_NIGHT
  const grassMat = new THREE.ShaderMaterial({
    vertexShader: GL.GRASS_VERT,
    fragmentShader: GL.GRASS_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      ...shared,
      uTime: { value: 0 },
      uCamZ: { value: 0 },
      uTile: { value: TILE },
      uWidth: { value: 0.012 },
      uReed: { value: new THREE.Vector4(0, 0, 0, 0) },
      uYard: { value: new THREE.Vector4(0, 0, 0, 0) },
      uClear: { value: new THREE.Vector3(1e5, 1e5, 1) },
      uClear2: { value: new THREE.Vector3(1e5, 1e5, 1) },
      uClear3: { value: new THREE.Vector3(1e5, 1e5, 1) },
      uCowZone: { value: new THREE.Vector4(1e5, 1e5, 1e5, 1e5) },
      uClear4: { value: new THREE.Vector3(1e5, 1e5, 1) },
      uPath: { value: new THREE.Vector3(1e5, 1e5 - 1, 1) },
      uLo: { value: srgb('#6b5a35') },
      uHi: { value: srgb('#d9c7a1') },
      uReedLo: { value: srgb('#4a2f1c') },
      uReedHi: { value: srgb('#b88a5c') },
      uPaper: { value: paper },
      uFog: { value: 0.028 },
    },
  })
  const grass = new THREE.Mesh(grassGeo, grassMat)
  grass.frustumCulled = false
  scene.add(grass)

  // ---- ground ----
  // the paths' earth: a photo-scanned ground (dusty sand and grit with pebbles, seamless, from CGTrader): its colour
  // with the occlusion folded in, and its normal map (green up the picture). Its licence wants it out of visitors' reach,
  // so both come packed in one coded file and are unpacked in memory (pack.ts); flat procedural sand until then
  const dustTex = () => {
    const t = new THREE.Texture()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    return t
  }
  const dustCol = dustTex()
  const dustNrm = dustTex()
  const groundMat = new THREE.ShaderMaterial({
    vertexShader: GL.SURFACE_VERT,
    fragmentShader: GL.GROUND_FRAG,
    uniforms: {
      ...shared,
      uSoil: { value: srgb('#2a2216') },
      uStraw: { value: straw },
      uFog: { value: 0.04 },
      uCorn: { value: new THREE.Vector3(-1e4, -1e4, 0.6) },
      uDust: { value: dustCol },
      uDustN: { value: dustNrm },
      uDustOn: { value: 0 },
    },
  })
  unpackImages(`${MODELS}ground.bin`)
    .then(([col, nrm]) => {
      dustCol.image = col
      dustNrm.image = nrm
      dustCol.needsUpdate = dustNrm.needsUpdate = true
      renderer.initTexture(dustCol)
      renderer.initTexture(dustNrm)
      groundMat.uniforms.uDustOn.value = 1
    })
    .catch(() => {}) // without it the procedural sand stays
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.renderOrder = 1 // after everything that stands on it: its costly earth is worked out only where it shows
  scene.add(ground)

  // ---- the places ----
  type Colours = { paint: string; bare: string; roof: string }
  const WHITEWASH: Colours = { paint: '#dbd1bd', bare: '#595247', roof: '#302b24' }
  const FARM: Colours = { paint: '#d1ba8f', bare: '#664c33', roof: '#33271c' } // warm cream, brown wood, brown roof
  const structure = (flood: number, dir: [number, number, number], c: Colours = WHITEWASH) =>
    new THREE.ShaderMaterial({
      vertexShader: GL.STRUCT_VERT,
      fragmentShader: GL.STRUCT_FRAG,
      uniforms: {
        ...shared,
        uReveal: { value: 0 },
        uFlood: { value: flood },
        uFloodDir: { value: new THREE.Vector3(...dir).normalize() },
        uPaper: { value: paper },
        uPaint: { value: srgb(c.paint) },
        uBare: { value: srgb(c.bare) },
        uRoof: { value: srgb(c.roof) },
        uDim: { value: 1 },
        uFog: { value: 0.012 },
        uWear: { value: 0 },
        uEave: { value: 1e3 },
      },
    })
  const thing = (geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial) => {
    const m = new THREE.Mesh(geo, mat)
    m.visible = false
    scene.add(m)
    return m
  }
  // floodlit from the viewer's side, so they show far off; the rest only where the light falls
  const chapel = thing(chapelGeometry(), structure(0.62, [-0.45, 0.4, 1]))
  chapel.rotation.y = 0.12
  chapel.material.uniforms.uWear.value = 1 // its whitewash flakes low down and under the eaves, not in blotches all over
  const fence = thing(new THREE.BufferGeometry(), structure(0, [0, 1, 0]))
  // the farmhouse: the big house with its two-storey porches (a model, loaded after the page), its walls broken boards
  const houseMat = structure(0.5, [0.55, 0.45, 1], FARM)
  houseMat.defines = { MODEL: '' }
  houseMat.uniforms.uEave.value = 3.45
  const house = thing(new THREE.BufferGeometry(), houseMat)
  house.rotation.y = 0.55
  house.scale.setScalar(16 / 13)
  let houseReady = false
  void loadMesh(`${MODELS}house-hewitt`).then((geo) => {
    if (!geo) return
    house.geometry.dispose()
    house.geometry = geo
    houseReady = true
  })
  // a windmill beside the farmhouse, its wheel turning slowly
  const mill = windmillGeometry()
  const millMat = structure(0.22, [0.4, 0.5, 1])
  const millTower = thing(mill.tower, millMat)
  const millWheel = new THREE.Mesh(mill.wheel, millMat)
  millWheel.position.copy(mill.hub)
  millTower.add(millWheel)
  // Leatherface (a CC BY model posed for this site, in its own pictures). By day he stands still among the first rows
  // of corn on the right, the saw raised over his head in both hands, one leg kicked back, his face turned to the path,
  // half hidden by the stalks so only an observant eye catches him. At night he is not there but on the farmhouse
  // porch, standing still without the saw. Each is fetched only when its time of day first comes round
  type Figure = { body: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; hair: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; ready: boolean; asked: boolean }
  let figureTex: { atlas: THREE.Texture; hair: THREE.Texture } | null = null
  const figureMat = (flood: number) => {
    const m = structure(flood, [0.55, 0.45, 1])
    m.defines = { MODEL: '', FIGURE: '', MAP: '', NORMALS: '' }
    m.side = THREE.DoubleSide
    m.uniforms.uMap = { value: null }
    m.uniforms.uCut = { value: 0.45 }
    m.uniforms.uTime = { value: 0 }
    return m
  }
  const makeFigure = (flood: number): Figure => {
    const body = thing(new THREE.BufferGeometry(), figureMat(flood))
    const hair = new THREE.Mesh(new THREE.BufferGeometry(), figureMat(flood))
    hair.material.uniforms.uCut.value = 0.2 // fuller strands
    body.add(hair)
    return { body, hair, ready: false, asked: false }
  }
  const askFigure = (f: Figure, name: string) => {
    if (f.asked) return
    f.asked = true
    figureTex ??= { atlas: loadTexture(`${MODELS}leatherface.jpg`), hair: loadTexture(`${MODELS}leatherface-hair.png`) }
    f.body.material.uniforms.uMap.value = figureTex.atlas
    f.hair.material.uniforms.uMap.value = figureTex.hair
    void Promise.all([loadMesh(`${MODELS}${name}`), loadMesh(`${MODELS}${name}-hair`)]).then(([g, h]) => {
      if (!g || !h) return
      smoothNormals(g)
      smoothNormals(h)
      f.body.geometry.dispose()
      f.body.geometry = g
      f.hair.geometry.dispose()
      f.hair.geometry = h
      f.ready = true
    })
  }
  const dayFigure = makeFigure(0)
  const runner = dayFigure.body
  const runnerMat = runner.material
  runner.scale.x = -1 // mirrored: the saw held up over the path, against the bright sky, his face toward the walk
  const porchFigure = makeFigure(0.95) // lit faintly from the walk: a pale mask in the dark porch
  // a cow's skull, sun-bleached, set on top of one of the plaque posts on the fence, horns up, its muzzle to the path
  // and whoever walks up it (a model, loaded after the page, in its own colours)
  const skullMat = structure(0, [0, 1, 0])
  skullMat.defines = { MODEL: '', VCOLOR: '' }
  const skull = thing(new THREE.BufferGeometry(), skullMat)
  skull.rotation.set(0.04, -2.39, 0.05) // the muzzle turned the way the plaques face, tipped a little
  void loadMesh(`${MODELS}cow-skull`).then((geo) => {
    if (!geo) return
    geo.computeBoundingBox()
    const c = geo.boundingBox?.getCenter(new THREE.Vector3()) ?? new THREE.Vector3()
    geo.translate(-c.x, -c.y, -c.z)
    geo.computeBoundingSphere()
    skull.geometry.dispose()
    skull.geometry = geo
  })
  const shed = thing(shedGeometry(), structure(0.22, [0.55, 0.45, 1], FARM))
  shed.rotation.y = 1.2
  // the tree by the house: an old banyan, bare, its roots hanging in a curtain from the branches (a model, loaded after
  // the page): the bark in its own colours, the hanging roots and the twigs as pictures cut out where they are see-through
  const banyanMat = structure(0.05, [0.55, 0.45, 1])
  banyanMat.defines = { MODEL: '', VCOLOR: '' }
  const tree = thing(new THREE.BufferGeometry(), banyanMat)
  void loadMesh(`${MODELS}banyan`).then((geo) => {
    if (!geo) return
    tree.geometry.dispose()
    tree.geometry = geo
  })
  const treeCards: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = []
  for (const name of ['banyan-vines', 'banyan-twigs-a', 'banyan-twigs-b']) {
    const mat = structure(0.05, [0.55, 0.45, 1])
    mat.defines = { MODEL: '', MAP: '' }
    mat.side = THREE.DoubleSide
    mat.uniforms.uMap = { value: loadTexture(`${MODELS}${name}.png`) }
    mat.uniforms.uCut = { value: 0.45 }
    const card = new THREE.Mesh(new THREE.BufferGeometry(), mat)
    tree.add(card)
    treeCards.push(card)
    void loadMesh(`${MODELS}${name}`).then((geo) => {
      if (!geo) return
      card.geometry.dispose()
      card.geometry = geo
    })
  }
  // an old pickup left to rust in the tall grass far out on the left of the farmhouse (a model, loaded after the page,
  // drawn with its own picture), sunk a little, one tyre flat
  const truckMat = structure(0.3, [0.55, 0.45, 1])
  truckMat.defines = { MODEL: '', MAP: '' }
  truckMat.side = THREE.DoubleSide
  truckMat.uniforms.uMap = { value: loadTexture(`${MODELS}truck.jpg`) }
  truckMat.uniforms.uCut = { value: 0.45 }
  const truck = thing(new THREE.BufferGeometry(), truckMat)
  truck.rotation.set(-0.015, 2.27, 0.03) // its nose turned off to the right, as if swinging round toward the barn
  void loadMesh(`${MODELS}truck`).then((geo) => {
    if (!geo) return
    truck.geometry.dispose()
    truck.geometry = geo
  })
  const gate = thing(gateGeometry(0.55), structure(0, [0, 1, 0]))
  gate.rotation.y = Math.PI
  // the marsh: everything that stands in the water is drawn twice, the second time upside down and dimmer,
  // under the water, which is see-through enough to show it: a reflection without a second render pass
  const marsh = new THREE.Group()
  const mirror = new THREE.Group()
  mirror.scale.y = -1
  scene.add(marsh, mirror)
  const dimmed = (m: THREE.ShaderMaterial) => {
    const c = m.clone()
    for (const [k, v] of Object.entries(m.uniforms)) c.uniforms[k] = k in shared ? v : { value: v.value }
    c.uniforms.uDim = { value: 0.4 }
    return c
  }
  const grove = groveGeometry(small ? 0.7 : 1.25)
  const treeMat = structure(0.13, [0.3, 0.5, 1])
  const gateMat = structure(0.14, [0.3, 0.5, 1])
  const mossMat = new THREE.ShaderMaterial({
    vertexShader: GL.MOSS_VERT,
    fragmentShader: GL.MOSS_FRAG,
    side: THREE.DoubleSide,
    uniforms: { ...shared, uTime: { value: 0 }, uWidth: { value: 0.032 }, uMoss: { value: srgb('#a9a88c') }, uReveal: { value: 0 }, uDim: { value: 1 }, uFog: { value: 0.02 }, uLen: { value: 1.75 } },
  })
  const mossGeo = mossGeometry(grove.strands)
  const swampGate = swampGateGeometry()
  const marshMats: THREE.ShaderMaterial[] = [treeMat, gateMat, mossMat]
  const solid = (geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial, parent: THREE.Group, x = 0, z = 0, ry = 0) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, 0, z)
    m.rotation.y = ry
    m.frustumCulled = false
    parent.add(m)
    return m
  }
  for (const [parent, dim] of [
    [marsh, false],
    [mirror, true],
  ] as const) {
    const tm = dim ? dimmed(treeMat) : treeMat
    const gm = dim ? dimmed(gateMat) : gateMat
    if (dim) marshMats.push(tm, gm)
    solid(grove.trees, tm, parent)
    solid(swampGate, gm, parent, 1.8, -8, -0.15)
    if (!dim) solid(mossGeo, mossMat, parent) // the moss's reflection would hardly show; not worth drawing
  }
  const waterMat = new THREE.ShaderMaterial({
    vertexShader: GL.SURFACE_VERT,
    fragmentShader: GL.WATER_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: { ...shared, uTime: { value: 0 }, uReveal: { value: 0 } },
  })
  const water = new THREE.Mesh(new THREE.PlaneGeometry(160, 100), waterMat)
  water.rotation.x = -Math.PI / 2
  water.position.set(0, 0.02, -45)
  marsh.add(water)
  marshMats.push(waterMat)
  for (const [i, y] of [0.25, 0.8].entries()) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: GL.SURFACE_VERT,
      fragmentShader: GL.MIST_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: { ...shared, uTime: { value: 0 }, uReveal: { value: 0 }, uSeed: { value: i * 17.3 } },
    })
    const mist = new THREE.Mesh(new THREE.PlaneGeometry(140, 80), mat)
    mist.rotation.x = -Math.PI / 2
    mist.position.set(0, y, -36)
    mist.renderOrder = 2
    marsh.add(mist)
    marshMats.push(mat)
  }
  // by day: shafts of low sun slanting down through the moss and the mist, among the cypresses
  const rays: THREE.Mesh[] = []
  for (const [i, [x, z, w, tilt]] of (
    [
      [-11, -12, 2.4, 0.42],
      [-4, -20, 1.6, 0.38],
      [3, -14, 3.0, 0.45],
      [9, -24, 2.0, 0.4],
      [15, -16, 1.4, 0.36],
      [-17, -26, 2.6, 0.44],
      [6, -32, 3.2, 0.4],
    ] as const
  ).entries()) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: GL.SURFACE_VERT,
      fragmentShader: GL.RAYS_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { ...shared, uTime: { value: 0 }, uReveal: { value: 0 }, uSeed: { value: i * 5.7 } },
    })
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(w, 17), mat)
    ray.position.set(x, 6.5, z)
    ray.rotation.z = tilt // leaning from the low sun, ahead and to the left
    ray.renderOrder = 3
    ray.visible = false
    marsh.add(ray)
    marshMats.push(mat)
    rays.push(ray)
  }
  marsh.visible = mirror.visible = false

  // by day, by the farmhouse: the sun burning into the lens (drawn last, over everything)
  const flare = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: GL.FLARE_VERT, fragmentShader: GL.FLARE_FRAG, depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, uniforms: { ...shared } }),
  )
  flare.frustumCulled = false
  flare.renderOrder = 100
  flare.visible = false
  scene.add(flare)
  const toHouse = new THREE.Vector3()
  // by day: shafts of sun breaking through whatever stands against it (the corn, the trees). The finished frame is
  // copied, a quarter-size pass smears its brightest parts near the sun out from the sun, and that is added on top
  const post = new THREE.Scene()
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  let frameTex = new THREE.FramebufferTexture(1, 1)
  const raysRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const scatterMat = new THREE.ShaderMaterial({
    vertexShader: GL.QUAD_VERT,
    fragmentShader: GL.SCATTER_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: { tFrame: { value: frameTex }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 } },
  })
  const shaftsMat = new THREE.ShaderMaterial({
    vertexShader: GL.QUAD_VERT,
    fragmentShader: GL.SHAFTS_FRAG,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    uniforms: { tRays: { value: raysRT.texture }, uStrength: { value: 0 } },
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), scatterMat)
  quad.frustumCulled = false
  post.add(quad)
  const bufSize = new THREE.Vector2()
  let shafts = 0 // how strong the shafts are now (0: not drawn)
  // by day, with the words off: the air above the far field shimmering with heat. The frame is drawn into a target
  // that keeps its depth, then redrawn with what lies far off wavering a pixel or two (near things never smear in)
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, { samples: 4, depthTexture: new THREE.DepthTexture(1, 1) })
  const shimmerMat = new THREE.ShaderMaterial({
    vertexShader: GL.QUAD_VERT,
    fragmentShader: GL.SHIMMER_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tFrame: { value: sceneRT.texture },
      tDepth: { value: sceneRT.depthTexture },
      uNearFar: { value: new THREE.Vector2(camera.near, camera.far) },
      uTime: { value: 0 },
      uAmount: { value: 0 },
      uMirage: { value: 0 },
      uAspect: { value: 1 },
      uHorizonV: { value: 0.5 },
    },
  })
  // by day: dust hanging in the hot air round the viewer, glinting against the sun
  const moteSeeds = new Float32Array((small ? 360 : 950) * 3) // thick enough to read as dust in the air, not a few sparks
  for (let i = 0; i < moteSeeds.length; i++) moteSeeds[i] = Math.random()
  const moteGeo = new THREE.BufferGeometry()
  moteGeo.setAttribute('position', new THREE.BufferAttribute(moteSeeds, 3))
  const moteMat = new THREE.ShaderMaterial({
    vertexShader: GL.MOTE_VERT,
    fragmentShader: GL.MOTE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uSunDir: shared.uSunDir, uRes: shared.uRes, uTime: { value: 0 }, uAmount: { value: 0 } },
  })
  const motes = new THREE.Points(moteGeo, moteMat)
  motes.frustumCulled = false
  motes.renderOrder = 4
  scene.add(motes)

  // ruins of something nobody could name, far off in the field
  const ruin = new THREE.Group()
  ruin.rotation.y = 0.7 // turned toward the path
  scene.add(ruin)
  const wallMat = structure(0.2, [0.6, 0.45, 0.7])
  ruin.add(new THREE.Mesh(ruinGeometry(), wallMat))

  // the writing table and its pages
  const desk = new THREE.Group()
  scene.add(desk)
  const deskMat = structure(0.08, [0.4, 0.5, 1])
  desk.add(new THREE.Mesh(tableGeometry(), deskMat))
  const pageGeo = pageGeometry()
  const flying = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(pageGeo, deskMat)
    desk.add(m)
    return m
  })

  // the barn and silo far beyond the fence, and the laundry on its line
  const barn = thing(barnGeometry(), structure(0.32, [-0.6, 0.45, 0.65], FARM))
  barn.rotation.y = -Math.PI / 2 + 0.55 // its gable end turned to the path
  const silo = thing(siloGeometry(), structure(0.25, [-0.6, 0.45, 0.65]))
  // at night, on the walk alone, two cows hidden in the reeds toward the barn, staring, their eyes throwing the light back
  const cowMat = structure(0.12, [0.55, 0.45, 1])
  cowMat.defines = { MODEL: '', VCOLOR: '' }
  const cowParts = [cowGeometry([0.7, 0.64, 0.55]), cowGeometry([0.36, 0.25, 0.17])]
  const cows = cowParts.map((c) => thing(c.geo, cowMat))
  const cowEyes = cowParts.map((c) => c.eyes)
  const eyeGeo = new THREE.BufferGeometry()
  const eyeMat = new THREE.ShaderMaterial({
    vertexShader: GL.EYE_VERT,
    fragmentShader: GL.EYE_FRAG,
    transparent: true,
    depthWrite: false, // hidden by whatever stands in front of them, the reeds too: seen down the trails the cows have trodden
    blending: THREE.AdditiveBlending,
    uniforms: { ...shared, uAmount: { value: 0 } },
  })
  const eyes = new THREE.Points(eyeGeo, eyeMat)
  eyes.visible = false
  eyes.frustumCulled = false
  scene.add(eyes)
  const laundry = new THREE.Group()
  laundry.rotation.y = 0.2
  scene.add(laundry)
  const line = clotheslineGeometry()
  const lineMat = structure(0.05, [0, 0.5, 1])
  laundry.add(new THREE.Mesh(line.frame, lineMat))
  const clothMat = new THREE.ShaderMaterial({
    vertexShader: GL.CLOTH_VERT,
    fragmentShader: GL.CLOTH_FRAG,
    side: THREE.DoubleSide,
    uniforms: { ...shared, uTime: { value: 0 }, uReveal: { value: 0 }, uFog: { value: 0.012 } },
  })
  laundry.add(new THREE.Mesh(line.cloth, clothMat))
  let laundryZ = -1e4

  // the cornfield: built once its stretch of the walk is known
  const cornMat = (vert: string) =>
    new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: GL.CORN_FRAG,
      side: THREE.DoubleSide,
      uniforms: { ...shared, uTime: { value: 0 }, uReveal: { value: 0 }, uLo: { value: srgb('#6a5734') }, uHi: { value: srgb('#d8c08a') }, uPaper: { value: paper } },
    })
  const stalkMat = cornMat(GL.CORN_STALK_VERT)
  const leafMat = cornMat(GL.CORN_LEAF_VERT)
  leafMat.defines = { LEAF: '' }
  // in pieces (build.ts): each drawn only while it is in view, the leaves of the far ones thinned out in the haze
  const corn = new THREE.Group()
  corn.visible = false
  scene.add(corn)
  type CornMesh = { mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; box: THREE.Box3; count: number; leaves: boolean }
  let cornPieces: CornMesh[] = []
  let cornNear = -1e4
  let cornFar = -1e4
  let cornKey = '' // where the field was last made for
  let lastFenceKey = ''
  let cornJob = 0
  let wallZ = -1e4
  let tableZ = -1e4
  const TABLE_X = -3.2
  const LAUNDRY_X = -10.6 // where the line starts; it runs 4.9 to the right, ending 5.7 left of the path

  const plaqueGeo = new THREE.PlaneGeometry(0.8, 0.4)
  let plaques: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = []
  const targets = new Map<string, THREE.Vector3>()

  // ---- camera, light, input ----
  let scroll = 0
  let sNow = 0 // the walk follows the scroll a moment behind, gliding rather than stepping
  let spec: WorldLayout = {
    diveEnd: window.innerHeight,
    chapel: window.innerHeight * 5,
    fence: { from: 0, to: 0, posts: [] },
    house: window.innerHeight * 12,
    corn: { from: 0, to: 0 },
    table: window.innerHeight * 16,
    marsh: window.innerHeight * 20,
    shots: [],
  }
  let chapelZ = -1e4
  let fenceNear = -1e4
  let fenceFar = -1e4
  let houseZ = -1e4
  let shoreZ = -1e4
  let W = window.innerWidth
  let H = window.innerHeight
  const light = { x: W * 0.38, y: H * 0.62, tx: W * 0.38, ty: H * 0.62 }
  let lastMove = -1e9
  let flashAtMs = -1e9
  let yawNow = 0
  let pitchNow = 0
  let skyLook = 0 // the opening: the view up in the sky (1) gliding down to the name (0)
  const SKY_TILT = 0.8 // how far up, in radians (about 46 degrees): nothing but sky in view
  const CRANE = 3 // and how much higher the view starts, in metres: it comes down out of the sky onto the field
  let dayWant = 0
  let dayNow = 0
  let millAngle = 0
  let lastPlace = performance.now()
  let nearFarm = 0
  let nearMarsh = 0
  let nearFigure = 0
  let duskWant = 0
  let aloneOn = false // the walk alone: the CV's words switched off
  const raycaster = new THREE.Raycaster()
  let figureSide = 0
  let figureDist = 1e3
  const figRel = new THREE.Vector3()
  // the path through the corn winds: the same curve as bendX in the shaders, straight where the corn begins and ends
  const bendX = (z: number, b = shared.uBend.value): number => {
    const into = (1 - smoothstep(z, b.x - 10, b.x)) * smoothstep(z, b.y, b.y + 10)
    return b.z * Math.sin((b.x - z) * b.w) * into
  }
  const sunWant = new THREE.Vector3()
  let sunSet = false
  const tmp = new THREE.Vector3()
  const look = new THREE.Vector3()
  const sunAt = new THREE.Vector3()
  const forward = new THREE.Vector3()

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return
    light.tx = e.clientX
    light.ty = e.clientY
    lastMove = performance.now()
  })
  // on a touch screen, a tap moves the light there for a while
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return
    light.tx = e.clientX
    light.ty = e.clientY
    lastMove = performance.now()
  })
  document.documentElement.addEventListener('pointerleave', () => {
    lastMove = -1e9
  })

  const halfFov = () => Math.tan(degToRad(camera.fov / 2))
  // the horizon where the first design had it: 60% down (68% on narrow screens)
  const heroPitch = () => Math.atan((2 * (W < 600 ? 0.68 : 0.6) - 1) * halfFov())

  /**
   * Where to look: a blend of the shots near the current scroll, each turning
   * toward its place and then off to the side, so the place sits opposite its
   * card. Far from every shot, straight ahead along the path.
   */
  function direct(s: number, x: number, y: number, z: number) {
    const shift = W >= 760 ? Math.atan(0.36 * halfFov() * camera.aspect) : 0 // phones: no sideways framing
    const lift = W >= 760 ? 0 : Math.atan(0.42 * halfFov()) // phones: the cards sit low, so the place goes up
    const sigma = 0.45 * H
    let yaw = 0
    let pitch = 0
    let wsum = 0.035
    let focus: THREE.Vector3 | null = null
    let best = 0
    for (const sh of spec.shots) {
      const p = targets.get(sh.target)
      if (!p) continue
      const dz = z - p.z
      if (dz < 1.5) continue // passed it
      const w = Math.exp(-(((s - sh.at) / sigma) ** 2)) * smoothstep(dz, 1.5, 6)
      if (w < 1e-3) continue
      yaw += w * (Math.atan2(p.x - x, dz) - (sh.card === 'left' ? 1 : -1) * shift)
      pitch += w * (Math.atan2(p.y - y, Math.hypot(dz, p.x - x)) * 0.35 - lift)
      wsum += w
      if (w > best) {
        best = w
        focus = p
      }
    }
    return { yaw: yaw / wsum, pitch: pitch / wsum, focus: (best > 0.3 ? focus : null) as THREE.Vector3 | null }
  }

  // how much of a place shows: none before the dive, then fading in from far away
  const reveal = (after: number, dz: number, from = 100, to = 72) => after * (1 - smoothstep(dz, to, from))

  function place(now: number) {
    const t = opts.reducedMotion ? 0 : now / 1000
    const dt = Math.min(0.1, Math.max(0, (now - lastPlace) / 1000))
    lastPlace = now
    sNow = opts.reducedMotion ? scroll : sNow + (scroll - sNow) * (1 - Math.exp(-dt / 0.18))
    const s = opts.reducedMotion ? 0 : sNow
    // the wind: one signal for the grass, the corn, the moss, the laundry and the windmill. At night a breeze with gusts
    // rolling through now and then; by day the air hangs heavy and still, only a faint stir (dead air in the heat)
    const gust = Math.max(0, Math.sin(t * 0.21) * Math.sin(t * 0.083 + 1.3)) ** 2
    const breeze = 0.3 + 0.18 * Math.sin(t * 0.37 + 0.6) * Math.sin(t * 0.13) + 0.6 * gust
    // by day: dead, heavy air, and now and then a hot, dry gust that sets the windmill creaking and lifts the dust
    const dayGust = Math.max(0, Math.sin(t * 0.11 + 2.0) * Math.sin(t * 0.047)) ** 4
    shared.uWind.value = THREE.MathUtils.clamp(lerp(breeze, 0.07 + 0.05 * Math.sin(t * 0.17) + 0.55 * dayGust, dayNow), 0, 1)
    const u = THREE.MathUtils.clamp(s / Math.max(1, spec.diveEnd), 0, 1)
    const dip = Math.sin(Math.PI * u) ** 2 // down into the grass and up again
    const after = smoothstep(u, 0.62, 1)
    const z = -s * K
    const dc = z - chapelZ
    const swing = -5.6 * (1 - smoothstep(dc, 2, 22)) * smoothstep(dc, -20, -8) // out round the church, past its far end, and back, gently
    const x = Math.sin(z * 0.05) * 0.35 + swing + bendX(z)
    const bankUp = smoothstep(s, spec.marsh - 1.4 * H, spec.marsh) // up onto the bank, to see over the reeds to the water
    const lowShot = Math.exp(-(((s - spec.house) / (0.9 * H)) ** 2)) * smoothstep(u, 0.62, 1) // by the windmill: down low, looking up into the sun
    const y = lerp(1.75, 1.32, smoothstep(u, 0.45, 1)) - 1.0 * dip + 0.85 * bankUp + Math.sin(t * 1.3) * 0.012 - 0.85 * lowShot + CRANE * skyLook * skyLook
    camera.position.set(x, y, z)

    const d = direct(s, x, y, z)
    const wantYaw = d.yaw * after
    const wantPitch = lerp(heroPitch(), -0.025 + d.pitch - 0.11 * bankUp, smoothstep(u, 0.25, 1)) + 0.05 * dip + 0.13 * lowShot + SKY_TILT * skyLook
    const turn = 1 - Math.exp(-dt / 0.4) // the view turns from place to place in about a second, at any frame rate
    yawNow = opts.reducedMotion ? wantYaw : yawNow + (wantYaw - yawNow) * turn
    pitchNow = opts.reducedMotion || u < 1 ? wantPitch : pitchNow + (wantPitch - pitchNow) * turn
    look.set(x + Math.sin(yawNow), y + Math.sin(pitchNow), z - Math.cos(yawNow))
    camera.lookAt(look)
    camera.updateMatrixWorld()

    // the light: the pointer, or a slow search of the field when the pointer rests
    if (!opts.reducedMotion && now - lastMove > 2600) {
      light.tx = W * (0.5 + 0.32 * Math.sin(t * 0.23))
      light.ty = H * (0.66 + 0.1 * Math.sin(t * 0.31 + 1.3))
      if (d.focus && after > 0.5) {
        // drift over the place being read now and then
        tmp.copy(d.focus).project(camera)
        if (Math.abs(tmp.x) < 1 && Math.abs(tmp.y) < 1) {
          light.tx = lerp(light.tx, ((tmp.x + 1) / 2) * W, 0.5)
          light.ty = lerp(light.ty, ((1 - tmp.y) / 2) * H, 0.5)
        }
      }
    }
    const k = opts.reducedMotion ? 1 : 0.12
    light.x += (light.tx - light.x) * k
    light.y += (light.ty - light.y) * k
    shared.uLightPx.value.set(light.x * ratio, (H - light.y) * ratio)
    shared.uR.value = 0.42 * Math.max(W, H) * ratio
    shared.uFlash.value = opts.reducedMotion ? 0 : Math.exp(-(now - flashAtMs) / 260)
    shared.uGrainT.value = (Math.floor(t * 24) * 37.17) % 997

    tmp.set(x + Math.sin(yawNow) * 1000, y, z - Math.cos(yawNow) * 1000).project(camera)
    shared.uHorizon.value = ((tmp.y + 1) / 2) * H * ratio
    shared.uSpan.value = 0.22 * H * ratio

    // day or night: the light turns over in about a second. By day the sun stands high and harsh over the field,
    // and sinks low and golden ahead of the walk as the marsh comes near
    dayNow = opts.reducedMotion ? dayWant : dayNow + (dayWant - dayNow) * 0.045
    if (Math.abs(dayWant - dayNow) < 0.002) dayNow = dayWant
    shared.uDay.value = dayNow
    const gold = smoothstep(s, spec.marsh - 3.5 * H, spec.marsh - 0.3 * H)
    shared.uGold.value = gold
    // the sun: low over the field all day, ahead and a little to the right, drifting with the view so that it stays in
    // sight; at the end of the path in the corn, so that it burns through the leaves on both sides; lower, golden and
    // ahead to the left by the marsh
    const amidCorn = smoothstep(-z, -(cornNear + 4), -(cornNear - 4)) * smoothstep(z, cornFar - 4, cornFar + 4)
    const az = 0.35 * yawNow + lerp(lerp(0.28, 0.04, amidCorn), -0.42, gold)
    shared.uDusk.value += (duskWant - shared.uDusk.value) * (1 - Math.exp(-dt / 2)) // eased over a few seconds
    const el = lerp(0.17, 0.15, gold) * (1 - 0.7 * shared.uDusk.value) // and the sun sinks toward the horizon
    sunWant.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
    // it blinds in four places: just below the name, between the church and the corn, the farm seen from afar (the
    // laundry, the barn on the right) and by the windmill; and at the end it burns through the trees by the marsh
    const peak = (at: number, w: number): number => Math.exp(-(((s - at) / (w * H)) ** 2))
    const blindStart = peak(spec.diveEnd * 0.55, 0.45)
    const blindCorn = peak((-chapelZ + 12) / K, 0.6) // past the church, at the edge of the corn
    const farmFar = peak(spec.fence.posts[1]?.at ?? (spec.fence.from + spec.fence.to) / 2, 0.7)
    const blindNear = peak(spec.house, 1.1)
    const blindMarsh = peak(spec.marsh, 1.6)
    nearFarm = Math.exp(-(((s - spec.house) / (1.8 * H)) ** 2))
    nearMarsh = smoothstep(s, spec.marsh - 3 * H, spec.marsh)
    toHouse.copy(millTower.position).add(mill.hub).setY(mill.hub.y + 0.9).sub(camera.position).normalize() // behind the windmill's wheel, peeking through the blades
    sunWant.lerp(toHouse, smoothstep(Math.max(blindNear, farmFar), 0.15, 0.85)).normalize() // at the farm: behind the windmill
    // the sun glides to where it should be rather than jumping as the view turns
    const sun = shared.uSunDir.value
    if (!sunSet || opts.reducedMotion) sun.copy(sunWant)
    else sun.lerp(sunWant, 1 - Math.exp(-dt / 0.9)).normalize()
    sunSet = true
    shared.uNoText.value += ((aloneOn ? 1 : 0) - shared.uNoText.value) * (1 - Math.exp(-dt / 0.6))
    // with the CV's words on screen the glare is held back a little, so they stay easy to read
    const glare = lerp(0.8, 1, shared.uNoText.value)
    shared.uBlind.value = dayNow * glare * 0.6 * Math.max(0.15, blindStart, blindCorn, 0.75 * farmFar, blindNear, 0.8 * blindMarsh) // blinding, but never a blank white screen
    flare.visible = shared.uBlind.value > 0.01
    // where the sun is on screen (a point far along its direction; behind the viewer when it lies behind the camera)
    camera.getWorldDirection(forward)
    sunAt.copy(camera.position).addScaledVector(sun, 100).project(camera)
    shared.uSunFacing.value = forward.dot(sun)
    if (forward.dot(sun) < 0.05) shared.uSunPx.value.set(-1e5, -1e5)
    else shared.uSunPx.value.set(((sunAt.x + 1) / 2) * W * ratio, ((sunAt.y + 1) / 2) * H * ratio)
    // the shafts: by day, while the sun is on screen or just off it; strongest in the corn and among the marsh trees
    const sunU = (sunAt.x + 1) / 2
    const sunV = (sunAt.y + 1) / 2
    shared.uChill.value = amidCorn * (1 - dayNow) // at night the corn's dark is cold
    const inView = forward.dot(sun) > 0.2 && sunU > -0.5 && sunU < 1.5 && sunV > -0.5 && sunV < 1.5
    const blinding = Math.max(blindStart, blindCorn, farmFar, blindNear) // already white there: fewer shafts on top
    shafts = inView ? dayNow * glare * (0.7 + 0.6 * Math.max(amidCorn, nearMarsh)) * (1 - 0.45 * blinding) : 0
    shimmerMat.uniforms.uAmount.value = aloneOn ? dayNow * (1 - 0.45 * amidCorn) : 0
    shimmerMat.uniforms.uMirage.value = aloneOn ? dayNow : 0 // the sheet of 'water' too: at the far end of the path in the corn it lies on the hot sand
    shimmerMat.uniforms.uTime.value = t
    shimmerMat.uniforms.uHorizonV.value = shared.uHorizon.value / Math.max(1, H * ratio)
    moteMat.uniforms.uAmount.value = dayNow * (0.6 + 0.4 * Math.max(amidCorn, nearMarsh)) // dusty all along the walk, most in the corn
    moteMat.uniforms.uTime.value = t
    motes.visible = dayNow > 0.01
    scatterMat.uniforms.uSun.value.set(sunU, sunV)

    grassMat.uniforms.uTime.value = t
    grassMat.uniforms.uCamZ.value = z
    ground.position.set(x, 0, z - 60)

    // what shows of each place
    const show = (m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, r: number, behind: number) => {
      m.material.uniforms.uReveal.value = r
      m.visible = r > 0.002 && behind < 45
    }
    show(chapel, after, chapelZ - z)
    const toFence = Math.max(0, z - fenceNear)
    const rf = reveal(after, toFence)
    show(fence, rf, fenceFar - z)
    for (const p of plaques) show(p, rf, p.position.z - z)
    show(skull, rf, skull.position.z - z)
    const rh = reveal(after, z - houseZ)
    for (const m of [shed, tree, gate, millTower, truck]) show(m, rh, m.position.z - z)
    for (const c of treeCards) c.material.uniforms.uReveal.value = tree.material.uniforms.uReveal.value
    show(house, houseReady ? rh : 0, house.position.z - z)
    millAngle -= dt * (0.25 + 2.4 * shared.uWind.value) // faster in a gust, barely turning in the still heat
    millWheel.rotation.z = millAngle
    // the figure: standing still among the first corn rows on the right, facing whoever comes up the path (the model
    // faces +z), the saw held high
    const figZ = cornNear - 15
    runner.position.set(FIGURE_X + bendX(figZ), 0, figZ)
    figRel.copy(runner.position).setY(1.6).applyMatrix4(camera.matrixWorldInverse) // where he is, seen from the walk
    figureSide = THREE.MathUtils.clamp(figRel.x / Math.max(2, Math.hypot(figRel.x, figRel.z)), -1, 1)
    runner.rotation.y = Math.atan2(-0.5, 0.87) // turned toward the path
    runnerMat.uniforms.uTime.value = t
    // he is there only on the walk alone (the CV's words switched off): with the words on nobody stands in the corn or on
    // the porch, nothing of him is fetched and no saw is heard. He comes and goes with the words, eased
    const alone = shared.uNoText.value
    const byDay = dayNow > 0.5
    if (aloneOn) askFigure(byDay ? dayFigure : porchFigure, byDay ? 'leatherface-day' : 'leatherface-night')
    const inCornNow = dayFigure.ready && byDay && alone > 0.002
    // the saw is heard only while he stands in the corn: by day (at night he has none, and is not there)
    nearFigure = inCornNow ? alone * Math.exp(-(((z - figZ) / 7) ** 2)) : 0
    figureDist = inCornNow ? figRel.length() : 1e3
    show(runner, inCornNow ? alone * reveal(after, z - figZ, 60, 40) : 0, figZ - z)
    dayFigure.hair.material.uniforms.uReveal.value = runnerMat.uniforms.uReveal.value
    show(porchFigure.body, porchFigure.ready && !byDay ? alone * rh : 0, porchFigure.body.position.z - z)
    porchFigure.hair.material.uniforms.uReveal.value = porchFigure.body.material.uniforms.uReveal.value
    // the wall, the table and its drifting pages
    const rw = reveal(after, z - wallZ)
    wallMat.uniforms.uReveal.value = rw
    ruin.visible = rw > 0.002 && wallZ - z < 60
    const rt = reveal(after, z - tableZ)
    desk.visible = rt > 0.002 && tableZ - z < 45
    deskMat.uniforms.uReveal.value = rt
    flying.forEach((pg, i) => {
      const ph = t * 0.35 + i * 2.1
      pg.position.set(0.8 + Math.sin(ph) * 2.2, 1.2 + Math.sin(ph * 1.7) * 0.45, Math.cos(ph * 0.8) * 1.6)
      pg.rotation.set(Math.sin(t * 2.3 + i) * 0.9, t * 0.8 + i, Math.cos(t * 1.9 + i) * 0.8)
    })
    // the barn and silo, the laundry blowing on its line
    const rb = reveal(after, z - barn.position.z, 70, 50) // only once the church is behind
    show(barn, rb, barn.position.z - z)
    const cowsOut = dayNow < 0.5 ? rb * alone : 0 // the cows only at night, and like him only on the walk alone
    for (const cow of cows) show(cow, cowsOut, cow.position.z - z)
    eyeMat.uniforms.uAmount.value = cowsOut * (1 - dayNow)
    eyes.visible = cowsOut > 0.002

    show(silo, rb, silo.position.z - z)
    const rl = reveal(after, z - laundryZ)
    lineMat.uniforms.uReveal.value = rl
    clothMat.uniforms.uReveal.value = rl
    clothMat.uniforms.uTime.value = t
    laundry.visible = rl > 0.002 && laundryZ - z < 45
    // the corn
    const rc = reveal(after, Math.max(0, z - cornNear), 80, 55)
    for (const m of [stalkMat, leafMat]) {
      m.uniforms.uReveal.value = rc
      m.uniforms.uTime.value = t
    }
    corn.visible = rc > 0.002 && cornFar - z < 30
    if (corn.visible)
      for (const p of cornPieces) {
        if (!p.leaves) continue
        // full up close; further off, in the haze, fewer leaves (never under a third): nobody can count them there
        const d = p.box.distanceToPoint(camera.position)
        p.mesh.geometry.instanceCount = Math.max(1, Math.ceil(p.count * THREE.MathUtils.clamp(1 - (d - 28) / 80, 0.35, 1)))
      }
    // inside the corn half the grass is hidden under it anyway: skip drawing it, thinning gradually
    const inCorn = smoothstep(z, cornFar - 6, cornFar + 2) * (1 - smoothstep(z, cornNear - 2, cornNear + 6))
    const atFront = 1 - smoothstep(-z, 12, 28) // still at the opening
    grassGeo.instanceCount = Math.round((dayNow > 0.001 ? lerp(N, N_FRONT, atFront) : N_NIGHT) * (ratio <= 0.75 ? 0.6 : 1) * (1 - 0.5 * inCorn)) // by day the thicker field
    const rm = reveal(after, z - shoreZ, 48, 30)
    for (const m of marshMats) {
      m.uniforms.uReveal.value = rm
      if (m.uniforms.uTime) m.uniforms.uTime.value = t
    }
    marsh.visible = rm > 0.002
    mirror.visible = rm > 0.002 && z - shoreZ < 45 // reflections only matter by the water
    for (const r of rays) r.visible = dayNow > 0.01 // the shafts of sun only by day
    opts.onFrame?.({ x: light.x, y: light.y, flash: shared.uFlash.value })
  }

  function render(now: number) {
    place(now)
    const shimmer = shimmerMat.uniforms.uAmount.value as number
    renderer.getDrawingBufferSize(bufSize)
    if (shimmer >= 0.01) {
      // the scene into the target that keeps its depth, then onto the screen with the far air wavering
      if (sceneRT.width !== bufSize.x || sceneRT.height !== bufSize.y) sceneRT.setSize(bufSize.x, bufSize.y)
      renderer.setRenderTarget(sceneRT)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      shimmerMat.uniforms.uAspect.value = bufSize.x / bufSize.y
      quad.material = shimmerMat
      renderer.render(post, postCam)
    } else renderer.render(scene, camera)
    if (shafts < 0.01) return
    if (frameTex.image.width !== bufSize.x || frameTex.image.height !== bufSize.y) {
      frameTex.dispose()
      frameTex = new THREE.FramebufferTexture(bufSize.x, bufSize.y)
      scatterMat.uniforms.tFrame.value = frameTex
      raysRT.setSize(Math.max(1, Math.round(bufSize.x / 4)), Math.max(1, Math.round(bufSize.y / 4)))
    }
    renderer.copyFramebufferToTexture(frameTex)
    scatterMat.uniforms.uAspect.value = bufSize.x / bufSize.y
    quad.material = scatterMat
    renderer.setRenderTarget(raysRT)
    renderer.render(post, postCam)
    renderer.setRenderTarget(null)
    quad.material = shaftsMat
    shaftsMat.uniforms.uStrength.value = shafts
    const clear = renderer.autoClear
    renderer.autoClear = false
    renderer.render(post, postCam)
    renderer.autoClear = clear
  }

  function resize() {
    W = window.innerWidth
    H = window.innerHeight
    renderer.setSize(W, H, false)
    shared.uRes.value.set(W * ratio, H * ratio)
    camera.aspect = W / H
    camera.updateProjectionMatrix()
    if (opts.reducedMotion) render(performance.now())
  }
  window.addEventListener('resize', resize)
  resize()

  // ---- loop; the resolution follows the machine (down when frames are slow, back up when there is room). A resolution
  // once found too slow is not tried again on this visit, so that it does not go up and down (each change is a jolt) ----
  let raf = 0
  let last = performance.now()
  let avg = 16
  let checked = performance.now() + 3000 // the first moments, while things load and settle, say nothing about the machine
  let slow = 0
  let quick = 0
  let lastDrop = -1e9
  let ceiling = Number.POSITIVE_INFINITY
  const setRatio = (r: number) => {
    ratio = r
    renderer.setPixelRatio(r)
    resize()
  }
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    render(now)
    avg += (Math.min(100, now - last) - avg) * 0.05
    last = now
    if (now - checked > 1000) {
      checked = now
      // a 60 Hz screen never goes below 16.7 ms a frame, so "keeping up" means staying near that
      slow = avg > 24 ? slow + 1 : 0
      quick = avg < 17.5 ? quick + 1 : 0
      const up = Math.min(maxRatio, ratio + 0.25)
      if (slow >= 2 && ratio > 0.75) {
        ceiling = Math.min(ceiling, ratio)
        setRatio(Math.max(0.75, ratio - 0.25))
        slow = 0
        lastDrop = now
      } else if (quick >= 5 && up > ratio && up < ceiling && now - lastDrop > 20000) {
        setRatio(up)
        quick = 0
      }
    }
  }
  if (opts.reducedMotion) render(performance.now())
  else raf = requestAnimationFrame(loop)
  document.addEventListener('visibilitychange', () => {
    if (opts.reducedMotion) return
    if (document.hidden) {
      cancelAnimationFrame(raf)
      raf = 0
    } else if (!raf) {
      last = performance.now()
      checked = last + 2000 // coming back to the page: a moment to settle first
      raf = requestAnimationFrame(loop)
    }
  })

  // every kind of surface is prepared once, out of sight, when the walk is first laid out: otherwise each place would
  // stall the walk for a moment the first time it came into view, while the graphics chip compiled what draws it
  let warmed = false
  const warm = () => {
    if (warmed) return
    warmed = true
    const stand = [stalkMat, leafMat].map((m) => new THREE.Mesh(new THREE.BufferGeometry(), m)) // the corn's pieces come later
    scene.add(...stand)
    const hidden: THREE.Object3D[] = []
    scene.traverse((o) => {
      if (o.visible) return
      hidden.push(o)
      o.visible = true
    })
    try {
      renderer.compile(scene, camera)
      renderer.setRenderTarget(sceneRT) // the same again for the heat shimmer, which draws the field off screen first
      renderer.compile(scene, camera)
      renderer.setRenderTarget(null)
      for (const [m, target] of [
        [shimmerMat, null],
        [scatterMat, raysRT],
        [shaftsMat, null],
      ] as const) {
        quad.material = m
        renderer.setRenderTarget(target)
        renderer.compile(post, postCam)
      }
      for (const p of plaques) renderer.initTexture(p.material.uniforms.uMap.value)
    } catch {
      // nothing lost: whatever was not prepared here is prepared when it is first drawn
    } finally {
      renderer.setRenderTarget(null)
      for (const o of hidden) o.visible = false
      scene.remove(...stand)
    }
  }

  return {
    layout(next) {
      spec = next
      targets.clear()
      // the church stands 4 units ahead when the last highlight is read
      // by the first highlight, but never so close that the walk starts round it before the dive from the name is over
      chapelZ = Math.min(-(next.chapel * K) - 4, -(next.diveEnd * K) - 30) // seen from afar for a while first
      chapel.position.set(0, 0, chapelZ)
      targets.set('chapel', new THREE.Vector3(0, 4.5, chapelZ - 2))
      targets.set('corn', new THREE.Vector3(0.6, 1.7, chapelZ - 110)) // far down the path through the corn

      // the fence runs the length of the experience section; each job's post stands 5.5 units ahead of its card
      fenceNear = -(next.fence.from * K) - 2
      fenceFar = -(next.fence.to * K) - 16
      const jobs = next.fence.posts.map((p) => -(p.at * K) - 5.5)
      // the fence and its plaques are made again only if they have moved (a relayout is often only a resize)
      const fenceKey = [fenceNear, fenceFar, ...jobs].map((v) => v.toFixed(2)).join() + next.fence.posts.map((p) => p.label).join('|')
      if (fenceKey !== lastFenceKey) {
        lastFenceKey = fenceKey
        fence.geometry.dispose()
        fence.geometry = fenceGeometry(fenceNear, fenceFar, jobs)
        fence.position.set(FENCE_X, 0, 0)
        grassMat.uniforms.uReed.value.set(fenceNear, fenceFar, FENCE_X + 0.15, next.fence.posts.length ? 1 : 0)
        for (const p of plaques) {
          scene.remove(p)
          p.material.uniforms.uMap.value?.dispose()
          p.material.dispose()
        }
        plaques = next.fence.posts.map((p, i) => {
          const m = new THREE.Mesh(
            plaqueGeo,
            new THREE.ShaderMaterial({
              vertexShader: GL.SURFACE_VERT,
              fragmentShader: GL.PLAQUE_FRAG,
              uniforms: { ...shared, uMap: { value: plaqueTexture(p.label, 7 + i) }, uReveal: { value: 0 }, uFog: { value: 0.012 } },
            }),
          )
          m.position.set(FENCE_X - 0.082, 1.45, jobs[i] + 0.076) // on the post's turned face
          m.rotation.y = -Math.PI / 2 + 0.75 // nailed on askew, turned toward whoever walks up the path
          m.visible = false
          scene.add(m)
          return m
        })
      }
      jobs.forEach((jz, i) => targets.set(`post:${i}`, new THREE.Vector3(FENCE_X, 1.3, jz)))
      skull.position.set(FENCE_X - 0.088, 1.93, (jobs[1] ?? jobs[0] ?? fenceNear - 6) + 0.082) // on top of the second plaque's post (1.8 high)

      // the farm: the house 9 units ahead when the last education card is read
      houseZ = -(next.house * K) - 9
      house.position.set(HOUSE_X, 0, houseZ)
      // at night he stands on the porch (in the house model's own units: its floor 0.25 up, its front edge 5.6 out),
      // at the front a little left of the middle, facing the path; the grass before the steps is trodden down
      house.updateMatrixWorld(true)
      porchFigure.body.position.copy(house.localToWorld(new THREE.Vector3(-1.0, 0.25, 5.2)))
      porchFigure.body.rotation.y = house.rotation.y + 0.45
      const steps = house.localToWorld(new THREE.Vector3(-1.0, 0, 8.5))
      grassMat.uniforms.uClear4.value.set(steps.x, steps.z, 6)
      // a track worn through the yard from the path to the porch steps
      const doorstep = house.localToWorld(new THREE.Vector3(-1.0, 0, 6.2))
      shared.uTrack.value.set(-1.5, houseZ + 13, doorstep.x, doorstep.z)
      tree.position.set(7.5, 0, houseZ + 6) // across the path from the house, its crown reaching over the path
      tree.rotation.y = 0.6
      gate.position.set(-3.3, 0, houseZ + 5)
      shed.position.set(-4.4, 0, houseZ - 7.5)
      truck.position.set(HOUSE_X - 1.4, -0.06, houseZ + 16.3) // out in front of the house, seen just left of it from the fence (where she marked it)
      grassMat.uniforms.uClear3.value.set(truck.position.x, truck.position.z, 4.2)
      targets.set('house', new THREE.Vector3(HOUSE_X + 4.5, 3.4, houseZ)) // framed on a point right of the house, so the house sits further left
      millTower.position.set(HOUSE_X + 8.5, 0, houseZ - 13) // behind the house on its right, between it and the path
      millTower.rotation.y = 0.5
      // the ruins stand far off on the left, well away from the church, before it
      wallZ = chapelZ + 8
      ruin.position.set(-28, 0, wallZ)
      // the table stands 4.6 units ahead, on the left, when the writing card is read; the grass is trodden round it
      tableZ = -(next.table * K) - 4.6
      desk.position.set(TABLE_X, 0, tableZ)
      targets.set('table', new THREE.Vector3(TABLE_X + 1.0, 1.0, tableZ)) // framed on a point right of the table, so the table sits further left, clear of the card
      grassMat.uniforms.uClear.value.set(TABLE_X + 0.4, tableZ, 3.2)
      // the laundry on the near side of the fence, well left of the path so it is not in front of the farmhouse
      // seen beyond it, between the tutor's post and the volunteer's; the grass trodden round the middle of the line
      laundryZ = (jobs[1] ?? fenceNear - 20) - 9.5
      laundry.position.set(LAUNDRY_X, 0, laundryZ)
      grassMat.uniforms.uClear2.value.set(LAUNDRY_X + 2.45, laundryZ - 0.5, 3.2)
      // the barn and silo stand far off behind the fence, in the reeds
      barn.position.set(24, 0, fenceNear - 38)
      // two cows in the reeds between the fence and the barn, facing the path (only out at night)
      // between the fence and the barn, nearer the fence (so they are in sight from the walk), the reeds trodden down
      // round them
      cows[0].position.set(8.5, 0, fenceNear - 36)
      cows[0].rotation.y = -0.6
      cows[1].position.set(10.8, 0, fenceNear - 39)
      cows[1].rotation.y = -0.4
      // the reeds trodden down from the fence to them and on toward whoever comes up the path, so they are in sight
      grassMat.uniforms.uCowZone.value.set(FENCE_X + 0.4, Math.max(cows[0].position.x, cows[1].position.x) + 2.5, Math.min(cows[0].position.z, cows[1].position.z) - 4, Math.max(cows[0].position.z, cows[1].position.z) + 22)
      const eyePos: number[] = []
      cows.forEach((cow, i) => {
        cow.updateMatrixWorld(true)
        for (const e of cowEyes[i]) eyePos.push(...e.clone().applyMatrix4(cow.matrixWorld).toArray())
      })
      eyeGeo.setAttribute('position', new THREE.Float32BufferAttribute(eyePos, 3))
      eyeGeo.computeBoundingSphere()
      silo.position.set(30.5, 0, fenceNear - 45)
      // the marsh: the walk ends at the water's edge
      shoreZ = -(next.marsh * K) - 1.5
      marsh.position.set(0, 0, shoreZ)
      mirror.position.set(0, 0, shoreZ)
      shared.uShore.value.set(shoreZ, 1)
      targets.set('gate', new THREE.Vector3(1.8, 1.8, shoreZ - 8))
      // the corn: rows either side of a trodden path, for the length of languages and skills
      // between the church and the fence: not before the camera has swung back from round the church
      const near = chapelZ - 21 // the corn begins just past the church, once the walk is back on the path
      const far = Math.max(-(next.corn.to * K) - 4, fenceNear + 4)
      if (next.corn.to > next.corn.from) {
        // on the right the field comes forward to just behind the church (the camera swings round it on the left), at most 15 units
        const besideZ = near + THREE.MathUtils.clamp(chapelZ - 9 - near, 0, 15)
        // made again only if it has moved, and made in the background: until it is ready the old field stays where it was,
        // and the path through it, the figure and the walk's winding all move over to the new one together
        const key = [near, far, besideZ].map((v) => v.toFixed(2)).join()
        if (key !== cornKey) {
          cornKey = key
          const job = ++cornJob
          const b = new THREE.Vector4(near, far, 2.2, 0.055) // the corridor swings 2.2 m to either side, about every 57 m
          void cornGeometry(near, far, small ? 0.5 : 1, small ? 40 : 70, besideZ, { x: FIGURE_X, z: near - 15 }, (z) => bendX(z, b)).then((field) => {
            const made = [...field.stalks, ...field.leaves]
            if (job !== cornJob) {
              for (const p of made) p.geo.dispose()
              return
            }
            for (const p of cornPieces) {
              corn.remove(p.mesh)
              p.mesh.geometry.dispose()
            }
            cornPieces = [
              ...field.stalks.map((p) => ({ mesh: new THREE.Mesh(p.geo, stalkMat), box: p.box, count: p.count, leaves: false })),
              ...field.leaves.map((p) => ({ mesh: new THREE.Mesh(p.geo, leafMat), box: p.box, count: p.count, leaves: true })),
            ]
            for (const p of cornPieces) corn.add(p.mesh)
            cornNear = near
            cornFar = far
            shared.uBend.value.copy(b)
            grassMat.uniforms.uPath.value.set(near + 2, far - 2, 1.0)
            ground.material.uniforms.uCorn.value.set(near, far, 0.6 / Math.sqrt(small ? 0.5 : 1))
            if (opts.reducedMotion) render(performance.now())
          })
        }
      } else {
        cornNear = near
        cornFar = far
      }
      grassMat.uniforms.uYard.value.set(houseZ + 12, houseZ - 9, -3.4, next.shots.some((x) => x.target === 'house') ? 1 : 0)

      warm()
      if (opts.reducedMotion) render(performance.now())
    },
    setScroll(y) {
      scroll = y
    },
    setAlone(on) {
      aloneOn = on
    },
    setSkyLook(v) {
      skyLook = THREE.MathUtils.clamp(v, 0, 1)
      if (opts.reducedMotion) render(performance.now())
    },
    introShift(v) {
      return (H / 2 / halfFov()) * Math.tan(SKY_TILT * THREE.MathUtils.clamp(v, 0, 1))
    },
    introLook(rest) {
      return Math.atan(THREE.MathUtils.clamp(rest, 0, 1) * Math.tan(SKY_TILT)) / SKY_TILT
    },
    setDusk(dusk) {
      duskWant = THREE.MathUtils.clamp(dusk, 0, 1)
      if (opts.reducedMotion) shared.uDusk.value = duskWant
    },
    pick(px, py) {
      const shown = [house, truck].filter((m) => m.visible)
      if (!shown.length) return null
      raycaster.setFromCamera(new THREE.Vector2((px / W) * 2 - 1, -(py / H) * 2 + 1), camera)
      const hit = raycaster.intersectObjects(shown, false)[0]
      return hit ? (hit.object === truck ? 'truck' : 'house') : null
    },
    weather() {
      return { wind: shared.uWind.value, day: dayNow, blind: shared.uBlind.value, mill: millAngle, farm: nearFarm, marsh: nearMarsh, figure: nearFigure, figureSide, figureDist }
    },
    flash() {
      if (!opts.reducedMotion) flashAtMs = performance.now()
    },
    setDay(day, instant) {
      dayWant = day ? 1 : 0
      if (instant) dayNow = dayWant
      if (opts.reducedMotion) render(performance.now())
    },

  }
}

/** The name of the graphics chip, as far as the browser tells it ('' if it does not). */
function gpuName(renderer: THREE.WebGLRenderer): string {
  const gl = renderer.getContext()
  const plain = String(gl.getParameter(gl.RENDERER) ?? '')
  if (plain && !/^webkit webgl$/i.test(plain)) return plain // Chrome and Firefox name it here
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? '') : ''
}

/** Smooth normals for a loaded figure: averaged over every corner that shares a place (so the seams of its pictures do
 *  not show), but a corner whose own face points the other way (cloth made of two sheets back to back) keeps its own. */
function smoothNormals(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const index = g.getIndex()
  if (!index) return
  const key = new Map<string, number>()
  const group = new Int32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`
    let j = key.get(k)
    if (j === undefined) {
      j = key.size
      key.set(k, j)
    }
    group[i] = j
  }
  const shared = new Float32Array(key.size * 3)
  const own = new Float32Array(p.count * 3)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3()
  for (let t = 0; t < index.count; t += 3) {
    const i0 = index.getX(t), i1 = index.getX(t + 1), i2 = index.getX(t + 2)
    a.fromBufferAttribute(p, i0)
    b.fromBufferAttribute(p, i1)
    c.fromBufferAttribute(p, i2)
    n.subVectors(c, b).cross(a.sub(b)) // area-weighted
    for (const i of [i0, i1, i2]) {
      shared[group[i] * 3] += n.x
      shared[group[i] * 3 + 1] += n.y
      shared[group[i] * 3 + 2] += n.z
      own[i * 3] += n.x
      own[i * 3 + 1] += n.y
      own[i * 3 + 2] += n.z
    }
  }
  const out = new Float32Array(p.count * 3)
  const s = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    n.set(own[i * 3], own[i * 3 + 1], own[i * 3 + 2]).normalize()
    s.set(shared[group[i] * 3], shared[group[i] * 3 + 1], shared[group[i] * 3 + 2])
    if (s.lengthSq() > 1e-12 && s.normalize().dot(n) > 0.3) n.copy(s)
    out[i * 3] = n.x
    out[i * 3 + 1] = n.y
    out[i * 3 + 2] = n.z
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3))
}

/** A mesh made by the conversion scripts: int16 positions (quantised over its box), optional part kinds, uint16/32 indices. */
async function loadMesh(base: string): Promise<THREE.BufferGeometry | null> {
  try {
    const [head, bin] = await Promise.all([
      fetch(`${base}.json`).then((r) => r.json() as Promise<{ verts: number; tris: number; index: number; min: number[]; span: number[]; kinds?: number[]; colors?: boolean; uv?: boolean }>),
      fetch(`${base}.bin`).then((r) => r.arrayBuffer()),
    ])
    const n = head.verts
    const q = new Int16Array(bin, 0, n * 3)
    let off = n * 6
    off += (4 - (off % 4)) % 4
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n * 3; i++) pos[i] = head.min[i % 3] + ((q[i] + 32767) / 65534) * head.span[i % 3]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const kind = new Float32Array(n)
    if (head.kinds) {
      kind.set(new Uint8Array(bin, off, n))
      off += n
      off += (4 - (off % 4)) % 4
    }
    g.setAttribute('aMat', new THREE.BufferAttribute(kind, 1))
    if (head.colors) {
      // the model's own colours (from its textures), 0..255
      g.setAttribute('aColor', new THREE.BufferAttribute(new Uint8Array(bin, off, n * 3), 3, true))
      off += n * 3
      off += (4 - (off % 4)) % 4
    }
    if (head.uv) {
      g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(bin, off, n * 2), 2))
      off += n * 8
    }
    const count = head.tris * 3
    g.setIndex(new THREE.BufferAttribute(head.index === 32 ? new Uint32Array(bin, off, count) : new Uint16Array(bin, off, count), 1))
    g.computeBoundingSphere()
    return g
  } catch {
    return null
  }
}
