import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { PartId, Site } from '../1-equipment'
import { type CableId, FLOW_COLORS, type Flow, flows } from './flows'
import { CABIN, CABLE_ROUTES, FENCE, type Point, siteLayout } from './layout3d'
import {
  buildArray, buildAts, buildBattery, buildCabin, buildCooling, buildGenerator, buildGrid, buildRectifier, buildTelecomRack, buildTower, EXHAUST, kit,
} from './models3d'
import type { SceneInput } from './state'
import type { Direction } from './sun'
import { chainLink, dash, puff, randomStream, skyEnvironment, speckle } from './surfaces3d'

// Layer 4 · The site in three dimensions: it takes the same site and state as the flat drawing, so any simulated run
// plays in it. The class owns the WebGL side only; texts and buttons belong to SiteScene3D.vue.

export type ViewId = 'genel' | 'kabin' | 'ges' | 'jenerator'
export type LabelSpot = { id: PartId; x: number; y: number; visible: boolean }

const FOV = 32
const DASH_M = 0.8
/** Seconds the camera takes to move to a view. */
const FLY_S = 0.9
const LED_OFF = 0x39434a
const GREEN = 0x35c46a
const AMBER = 0xe39a1c
const RED = 0xe0402f

type Models = {
  root: THREE.Group
  tower: ReturnType<typeof buildTower>
  cabin: ReturnType<typeof buildCabin>
  rack: ReturnType<typeof buildTelecomRack>
  rectifier: ReturnType<typeof buildRectifier>
  ats: ReturnType<typeof buildAts>
  battery: ReturnType<typeof buildBattery>
  cooling: ReturnType<typeof buildCooling>
  generator: ReturnType<typeof buildGenerator> | null
  grid: ReturnType<typeof buildGrid> | null
}

function release(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) && !(o instanceof THREE.Sprite) && !(o instanceof THREE.LineSegments)) return
    if (!(o instanceof THREE.Sprite)) o.geometry.dispose()
    if (o instanceof THREE.InstancedMesh) o.dispose()
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose()
      m.dispose()
    }
  })
}

/** A cable route with its corners rounded. */
function routeCurve(points: Point[]) {
  const p = points.map((q) => new THREE.Vector3(...q))
  const path = new THREE.CurvePath<THREE.Vector3>()
  let from = p[0]
  for (let i = 1; i < p.length - 1; i++) {
    const r = Math.min(0.22, p[i].distanceTo(p[i - 1]) / 2.1, p[i].distanceTo(p[i + 1]) / 2.1)
    const a = p[i].clone().add(p[i - 1].clone().sub(p[i]).setLength(r))
    const b = p[i].clone().add(p[i + 1].clone().sub(p[i]).setLength(r))
    path.add(new THREE.LineCurve3(from, a))
    path.add(new THREE.QuadraticBezierCurve3(a, p[i], b))
    from = b
  }
  path.add(new THREE.LineCurve3(from, p[p.length - 1]))
  return path
}

export class Site3D {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 900)
  private controls: OrbitControls
  private environment: THREE.WebGLRenderTarget
  private sun = new THREE.DirectionalLight(0xffffff, 3)
  private moon = new THREE.DirectionalLight(0x9db9e6, 0)
  private hemi = new THREE.HemisphereLight(0xcfe4f5, 0x8c8b6c, 1)
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  private models: Models | null = null
  private cables = new Map<CableId, { mesh: THREE.Mesh<THREE.TubeGeometry, THREE.MeshBasicMaterial>; map: THREE.Texture; speed: number }>()
  private cableRoot = new THREE.Group()
  private smoke: { sprite: THREE.Sprite; age: number }[] = []
  private outline: THREE.LineSegments
  private colors: Record<Flow['source'], THREE.Color>
  private site: Site | null = null
  private state: SceneInput | null = null
  private selected: PartId | null = null
  private view: ViewId = 'genel'
  private flight: { t: number; from: [THREE.Vector3, THREE.Vector3]; to: [THREE.Vector3, THREE.Vector3] } | null = null
  private touched = false
  private light = { dir: new THREE.Vector3(0.3, 0.8, 0.5), clear: 1 }
  private lightGoal = { dir: new THREE.Vector3(0.3, 0.8, 0.5), clear: 1 }
  private time = 0
  private last = 0
  private frame = 0
  private running = false
  private size = { w: 1, h: 1 }

  constructor(canvas: HTMLCanvasElement, private calm: boolean, private onFrame: (spots: LabelSpot[]) => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.environment = skyEnvironment(this.renderer)
    this.scene.environment = this.environment.texture
    this.scene.fog = new THREE.Fog(0xffffff, 110, 520)

    const style = getComputedStyle(canvas)
    const css = (value: string) => new THREE.Color(style.getPropertyValue(value.slice(4, -1)).trim() || '#16a34a')
    this.colors = { grid: css(FLOW_COLORS.grid), gen: css(FLOW_COLORS.gen), battery: css(FLOW_COLORS.battery), pv: css(FLOW_COLORS.pv) }

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.normalBias = 0.03
    Object.assign(this.sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 110 })
    this.moon.position.set(-18, 30, 24)
    this.scene.add(this.sun, this.sun.target, this.moon, this.hemi)
    this.sky = this.buildSky()
    this.scene.add(this.sky, this.buildGround(), this.cableRoot)

    const smokeMap = puff()
    for (let i = 0; i < 16; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeMap, color: 0x767b7e, transparent: true, depthWrite: false, opacity: 0 }))
      this.scene.add(sprite)
      this.smoke.push({ sprite, age: i / 16 })
    }
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x0fb5a8, transparent: true, depthTest: false }))
    this.outline.visible = false
    this.outline.renderOrder = 5
    this.scene.add(this.outline)

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = !calm
    this.controls.minDistance = 3
    this.controls.maxDistance = 75
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03
    this.controls.addEventListener('start', () => { this.touched = true; this.flight = null })
  }

  private buildSky() {
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, glow: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 dir; uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 glow;
        void main() {
          vec3 d = normalize(dir);
          float s = max(dot(d, sunDir), 0.0);
          vec3 c = mix(horizon, top, pow(clamp(d.y, 0.0, 1.0), 0.8));
          c += glow * (pow(s, 900.0) * 3.0 + pow(s, 24.0) * 0.25);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    })
    return new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), material)
  }

  private buildGround() {
    const group = new THREE.Group()
    const fence = FENCE
    const next = randomStream(76171)
    // Flat around the site, rolling into low hills further out.
    const land = new THREE.PlaneGeometry(760, 760, 90, 90).rotateX(-Math.PI / 2)
    const at = land.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i)
      const z = at.getZ(i)
      const far = THREE.MathUtils.smoothstep(Math.hypot(x, z), 70, 300)
      at.setY(i, far * (9 + 11 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.017) + 5 * Math.sin(x * 0.05 + z * 0.04)) - 0.02)
    }
    land.computeVertexNormals()
    const field = new THREE.Mesh(land, new THREE.MeshStandardMaterial({ map: speckle([122, 128, 82], 30, [150, 150], true), roughness: 1 }))
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(fence.w + 1.2, fence.d + 1.2).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: speckle([176, 172, 162], 40, [13, 8]), roughness: 0.96 }),
    )
    pad.position.set(fence.x, 0.005, fence.z)
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 90).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: speckle([164, 154, 134], 34, [2, 45]), roughness: 1 }),
    )
    road.position.set(8.5, 0.003, fence.z + fence.d / 2 + 45)
    for (const m of [field, pad, road]) m.receiveShadow = true
    group.add(field, pad, road)

    // Fence with an open gate at the road.
    const posts = kit()
    const [x0, x1] = [fence.x - fence.w / 2, fence.x + fence.w / 2]
    const [z0, z1] = [fence.z - fence.d / 2, fence.z + fence.d / 2]
    const run = (ax: number, az: number, bx: number, bz: number) => {
      const length = Math.hypot(bx - ax, bz - az)
      const n = Math.max(1, Math.round(length / 2.6))
      for (let i = 0; i <= n; i++) posts.drum(ax + ((bx - ax) * i) / n, 0.95, az + ((bz - az) * i) / n, 0.03, 1.9, 0x98a2a7)
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(length, 1.7),
        new THREE.MeshStandardMaterial({ map: chainLink([length / 0.16, 1.7 / 0.16]), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6 }),
      )
      mesh.position.set((ax + bx) / 2, 0.95, (az + bz) / 2)
      mesh.rotation.y = -Math.atan2(bz - az, bx - ax)
      group.add(mesh)
    }
    run(x0, z0, x1, z0)
    run(x0, z0, x0, z1)
    run(x1, z0, x1, z1)
    run(x0, z1, 6.5, z1)
    run(10.5, z1, x1, z1)
    group.add(posts.finish(0.5, 0.5))

    // Low bushes in clumps around the field margins.
    const LOBES = 5
    const scrub = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial(), 130 * LOBES)
    const spot = new THREE.Object3D()
    for (let i = 0; i < scrub.count; i += LOBES) {
      const angle = next() * 2 * Math.PI
      const r = 30 + next() * 130
      const x = r * Math.cos(angle)
      let z = -8 + r * Math.sin(angle)
      // Keep the road and the view from the south clear.
      if (z > 4 && Math.abs(x) < 60) z = -34 - next() * 90
      const size = 0.35 + next() * 0.55
      const tone = 0.13 + next() * 0.07
      for (let l = 0; l < LOBES; l++) {
        const s = size * (0.6 + next() * 0.6)
        spot.position.set(x + (next() - 0.5) * size * 3, s * 0.6, z + (next() - 0.5) * size * 2)
        spot.rotation.set(next(), next() * 6, next())
        spot.scale.set(s * 1.2, s, s)
        spot.updateMatrix()
        scrub.setMatrixAt(i + l, spot.matrix)
        scrub.setColorAt(i + l, new THREE.Color().setHSL(0.23 + next() * 0.04, 0.3, tone + next() * 0.03))
      }
    }
    group.add(scrub)
    return group
  }

  private buildCables(site: Site) {
    release(this.cableRoot)
    this.cableRoot.clear()
    this.cables.clear()
    const strip = dash()
    const jacket = new THREE.MeshStandardMaterial({ color: 0x39434a, roughness: 0.7 })
    for (const f of flows(site, IDLE)) {
      if ((f.id === 'grid-ats' && !site.gridConnected) || (f.id === 'gen-ats' && !site.generator.installed) || (f.id === 'ats-klima' && site.cooling.type === 'esanjor')) continue
      const path = routeCurve(CABLE_ROUTES[f.id])
      const length = path.getLength()
      const steps = Math.max(24, Math.round(length * 10))
      if (f.id !== 'discharge') {
        const cable = new THREE.Mesh(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, steps, 0.028, 8), jacket)
        cable.castShadow = true
        this.cableRoot.add(cable)
      }
      const map = strip.clone()
      map.repeat.set(length / DASH_M, 1)
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, steps, 0.05, 8),
        new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
      )
      mesh.visible = false
      this.cableRoot.add(mesh)
      this.cables.set(f.id, { mesh, map, speed: 0 })
    }
  }

  setSite(site: Site) {
    if (this.models) {
      this.scene.remove(this.models.root)
      release(this.models.root)
    }
    this.site = site
    const root = new THREE.Group()
    const part = <T extends { group: THREE.Group }>(id: PartId, made: T): T => {
      made.group.userData.part = id
      root.add(made.group)
      return made
    }
    this.models = {
      root,
      tower: part('kule', buildTower()), cabin: part('kabin', buildCabin()), rack: part('kabin', buildTelecomRack()),
      rectifier: part('redresor', buildRectifier(site)), ats: part('ats', buildAts()), battery: part('aku', buildBattery(site)),
      cooling: part('klima', buildCooling(site)),
      generator: site.generator.installed ? part('jenerator', buildGenerator()) : null,
      grid: site.gridConnected ? part('sebeke', buildGrid()) : null,
    }
    if (site.pvKWp > 0) part('ges', buildArray(site))
    this.scene.add(root)
    this.buildCables(site)
    if (this.state) this.setState(this.state)
    this.select(this.selected)
  }

  setState(state: SceneInput) {
    this.state = state
    const m = this.models
    if (!m || !this.site) return
    const list = flows(this.site, state)
    for (const f of list) {
      const cable = this.cables.get(f.id)
      if (!cable) continue
      cable.mesh.visible = f.on
      cable.mesh.material.color.copy(this.colors[f.source])
      cable.speed = Math.min(3.2, 0.5 + 0.35 * f.kW)
    }
    const paint = (mesh: THREE.Mesh, color: number) => (mesh.material as THREE.MeshBasicMaterial).color.setHex(color)
    const acOn = state.source === 'grid' || state.source === 'gen'
    for (const led of m.rectifier.leds) paint(led, acOn ? GREEN : LED_OFF)
    m.rectifier.show(state.siteUp ? `${state.busV.toFixed(1).replace('.', ',')} V` : '––')
    paint(m.ats.grid, state.gridOn ? GREEN : LED_OFF)
    paint(m.ats.gen, state.gen === 'running' ? AMBER : LED_OFF)
    m.ats.lever.rotation.z = state.source === 'gen' ? -0.7 : 0.7
    if (m.grid) paint(m.grid.status, state.gridOn ? GREEN : RED)
    if (m.generator) {
      paint(m.generator.status, { off: LED_OFF, starting: AMBER, running: GREEN, cooldown: AMBER, failed: RED }[state.gen])
    }
    const soc = Math.min(1, Math.max(0.005, state.soc))
    m.battery.gauge.scale.y = soc
    for (const strip of m.battery.strips) strip.scale.x = soc
    m.battery.fill.color.setHex(soc < 0.2 ? RED : soc < 0.35 ? AMBER : 0x24b35c)
    m.cabin.strip.material.color.setHex(state.siteUp ? 0xfff4de : 0x59626a)
  }

  /** The sun's direction and how clear the sky is (0–1). `now` skips the fade. */
  setSky(dir: Direction, clear: number, now = false) {
    this.lightGoal.dir.copy(dir)
    this.lightGoal.clear = clear
    if (now || this.calm) {
      this.light.dir.copy(dir)
      this.light.clear = clear
    }
  }

  private paintSky() {
    const { dir, clear } = this.light
    const up = dir.clone().normalize()
    const day = THREE.MathUtils.smoothstep(up.y, -0.12, 0.22)
    const low = THREE.MathUtils.smoothstep(up.y, -0.14, 0.04) * (1 - THREE.MathUtils.smoothstep(up.y, 0.08, 0.38))
    const { top, horizon, sunDir, glow } = this.sky.material.uniforms
    const mix = (night: number, dull: number, bright: number) => new THREE.Color(night).lerp(new THREE.Color(dull).lerp(new THREE.Color(bright), clear), day)
    top.value = mix(0x0a1526, 0x8b9aa8, 0x3f7fc0)
    horizon.value = mix(0x1c2c42, 0xc3cbd1, 0xcfe2ee).lerp(new THREE.Color(0xe8b592), low * (0.15 + 0.35 * clear))
    sunDir.value.copy(up)
    glow.value = new THREE.Color(0xffe6bd).multiplyScalar(clear * THREE.MathUtils.smoothstep(up.y, -0.05, 0.05))
    if (this.scene.fog) this.scene.fog.color.copy(horizon.value)
    this.sun.position.copy(up).multiplyScalar(52)
    this.sun.color.set(0xfff3e0).lerp(new THREE.Color(0xffb071), low)
    this.sun.intensity = 3.3 * THREE.MathUtils.smoothstep(up.y, 0, 0.16) * (0.12 + 0.88 * clear)
    this.moon.intensity = 1 * (1 - day)
    this.hemi.intensity = 0.65 + (1.02 - 0.45 * clear) * day
    this.scene.environmentIntensity = 0.1 + 0.62 * day
    if (this.models) this.models.cabin.light.intensity = this.state?.siteUp ? 7 - 2.5 * day : 0
  }

  select(part: PartId | null) {
    this.selected = part
    const box = part && this.site ? siteLayout(this.site).parts[part] : undefined
    this.outline.visible = !!box
    if (!box) return
    const floor = box.h < CABIN.topY && part !== 'jenerator' && part !== 'ges' ? CABIN.floorY : 0
    this.outline.position.set(box.x, (box.h + floor) / 2, box.z)
    this.outline.scale.set(box.w + 0.16, box.h - floor + 0.1, box.d + 0.16)
  }

  private viewpoint(view: ViewId): [THREE.Vector3, THREE.Vector3] {
    const array = this.site ? siteLayout(this.site).array : null
    // Centre of the view, direction to the camera, and the width and height that have to fit, m.
    const { at, dir, w, h } = {
      genel: { at: [-0.5, 6.5, -2.5], dir: [-0.2, 0.2, 1], w: 27, h: 19.6 },
      kabin: { at: [5, 1.45, 0], dir: [-0.06, 0.14, 1], w: 7, h: 4.2 },
      ges: { at: [array?.modules ? array.x : -4, 1.6, 0], dir: [-0.55, 0.38, 1], w: Math.max(9, (array?.width ?? 0) + 3), h: 6 },
      jenerator: { at: [9.6, 1.3, 0.3], dir: [0.18, 0.24, 1], w: 6.5, h: 4 },
    }[view]
    const half = Math.tan((FOV * Math.PI) / 360)
    const distance = Math.max(h / 2 / half, w / 2 / (half * this.camera.aspect))
    const target = new THREE.Vector3().fromArray(at)
    return [target.clone().add(new THREE.Vector3().fromArray(dir).setLength(distance)), target]
  }

  look(view: ViewId, now = false) {
    this.view = view
    this.touched = false
    const to = this.viewpoint(view)
    if (now || this.calm) {
      this.camera.position.copy(to[0])
      this.controls.target.copy(to[1])
      this.flight = null
    } else this.flight = { t: 0, from: [this.camera.position.clone(), this.controls.target.clone()], to }
  }

  resize(w: number, h: number) {
    if (w < 1 || h < 1) return
    this.size = { w, h }
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h, false)
    if (!this.touched) this.look(this.view, true)
  }

  /** The part under a point of the canvas, in CSS pixels from its corner. */
  pick(x: number, y: number): PartId | null {
    if (!this.models) return null
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2), this.camera)
    for (let o: THREE.Object3D | null = ray.intersectObject(this.models.root, true)[0]?.object ?? null; o; o = o.parent) {
      if (o.userData.part) return o.userData.part as PartId
    }
    return null
  }

  private spots(): LabelSpot[] {
    if (!this.site) return []
    return (Object.entries(siteLayout(this.site).parts) as [PartId, { x: number; z: number; d: number; h: number }][]).map(([id, p]) => {
      const anchor = new THREE.Vector3(p.x, p.h + 0.35, p.z)
      // Low in front of the racks, so a label never covers what it names.
      if (id === 'aku') anchor.set(p.x, this.view === 'kabin' ? 0.05 : -0.1, this.view === 'kabin' ? 1.35 : 2.9)
      if (id === 'redresor' || id === 'ats') anchor.set(p.x, 0.05, 1.35)
      if (id === 'kabin' && this.view === 'kabin') anchor.set(p.x + 0.7, 2.78, 1.2)
      if (id === 'kule') anchor.set(p.x + 2.9, 13.2, p.z)
      if (id === 'sebeke') anchor.set(p.x, p.h * 0.62, p.z)
      anchor.project(this.camera)
      const visible = anchor.z < 1 && Math.abs(anchor.x) < 0.98 && Math.abs(anchor.y) < 0.98
      return { id, x: ((anchor.x + 1) / 2) * this.size.w, y: ((1 - anchor.y) / 2) * this.size.h, visible }
    })
  }

  start() {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    const tick = (now: number) => {
      if (!this.running) return
      this.frame = requestAnimationFrame(tick)
      this.step(Math.min(0.1, (now - this.last) / 1000))
      this.last = now
    }
    this.frame = requestAnimationFrame(tick)
  }
  stop() {
    this.running = false
    cancelAnimationFrame(this.frame)
  }

  private step(dt: number) {
    const state = this.state
    const m = this.models
    const motion = this.calm ? 0 : dt
    this.time += motion
    if (this.flight) {
      this.flight.t = Math.min(1, this.flight.t + dt / FLY_S)
      const s = THREE.MathUtils.smootherstep(this.flight.t, 0, 1)
      this.camera.position.lerpVectors(this.flight.from[0], this.flight.to[0], s)
      this.controls.target.lerpVectors(this.flight.from[1], this.flight.to[1], s)
      if (this.flight.t >= 1) this.flight = null
    }
    this.controls.update()
    const ease = 1 - Math.exp(-dt * 7)
    this.light.dir.lerp(this.lightGoal.dir, ease)
    this.light.clear += (this.lightGoal.clear - this.light.clear) * ease
    this.paintSky()
    if (m && state) {
      for (const c of this.cables.values()) if (c.mesh.visible) c.map.offset.x -= (motion * c.speed) / DASH_M
      if (state.cooler === 'klima' || state.cooler === 'dcklima') for (const f of m.cooling.klimaFans) f.rotation.z += motion * 16
      if (state.cooler === 'esanjor') for (const f of m.cooling.exchangerFans) f.rotation.z += motion * 13
      const blink = Math.sin(this.time * 7)
      m.rack.leds.forEach((led, i) => {
        (led.material as THREE.MeshBasicMaterial).color.setHex(!state.siteUp || (state.shed && i > 3) ? LED_OFF : Math.sin(this.time * 9 + i * 2.1) > -0.7 ? GREEN : LED_OFF)
      })
      m.tower.beacon.material.color.setHex(state.siteUp && Math.sin(this.time * 2.4) > 0.2 ? 0xff4a3a : 0x4a2220)
      m.tower.waves.forEach((ring, i) => {
        const s = (this.time * 0.28 + i / 3) % 1
        ring.visible = state.siteUp
        ring.scale.setScalar(1.6 + s * 4.6)
        ring.material.opacity = (state.shed ? 0.3 : 0.6) * (1 - s)
      })
      if (m.generator) m.generator.body.position.y = state.gen === 'running' && motion ? 0.0035 * blink : 0
      const fuming = state.gen === 'running' || state.gen === 'cooldown'
      for (const p of this.smoke) {
        p.age += motion * 0.38
        if (p.age > 1) p.age -= 1
        p.sprite.visible = fuming
        p.sprite.position.set(EXHAUST.x + p.age * 1.1 + 0.12 * Math.sin(p.age * 9), EXHAUST.y + 0.1 + p.age * 2.6, EXHAUST.z)
        p.sprite.scale.setScalar(0.18 + p.age * 1.1)
        p.sprite.material.opacity = 0.42 * (1 - p.age)
      }
    }
    this.renderer.render(this.scene, this.camera)
    this.onFrame(this.spots())
  }

  dispose() {
    this.stop()
    this.controls.dispose()
    release(this.scene)
    this.environment.dispose()
    this.renderer.dispose()
  }
}

const IDLE: SceneInput = {
  gridOn: false, source: 'none', gen: 'off', genLoadShare: 0, soc: 0, batteryKW: 0, cabinC: 20, siteUp: false, shed: false, pvKW: 0, cooler: 'yok', busV: 0, loadKW: 0,
}
