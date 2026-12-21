import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Site } from '../1-equipment'
import { arrayLayout, batteryModules, CABIN, GENERATOR, MODULE, POLE, RACKS, TOWER } from './layout3d'
import { moduleFace, readout } from './surfaces3d'

// Layer 4 · The equipment of the 3D site. Each builder returns a group and, where something moves or lights up, the
// handles the scene drives. Shapes are generic; no manufacturer's product is drawn.

const STEEL = 0xa9b2b8
const DARK = 0x2b353c
const SHELL = 0xe3e6e4
const CONCRETE = 0xb5b2a8

/** Collects boxes and rods into one mesh with a colour per piece, after ges-twin's yard geometry. */
export function kit() {
  const pieces: THREE.BufferGeometry[] = []
  let place = new THREE.Matrix4()
  function add(g: THREE.BufferGeometry, color: number) {
    g.applyMatrix4(place)
    const rgb = new THREE.Color(color)
    const colors = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    pieces.push(g)
  }
  return {
    /** Later pieces are built in this frame. */
    frame(m: THREE.Matrix4) { place = m },
    box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
      add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color)
    },
    drum(x: number, y: number, z: number, r: number, h: number, color: number, axis: 'x' | 'y' | 'z' = 'y') {
      const g = new THREE.CylinderGeometry(r, r, h, 24)
      if (axis === 'x') g.rotateZ(Math.PI / 2)
      if (axis === 'z') g.rotateX(Math.PI / 2)
      add(g.translate(x, y, z), color)
    },
    rod(a: THREE.Vector3Like, b: THREE.Vector3Like, r: number, color: number) {
      const from = new THREE.Vector3().copy(a)
      const run = new THREE.Vector3().copy(b).sub(from)
      const g = new THREE.CylinderGeometry(r, r, run.length(), 6)
      const mid = from.clone().addScaledVector(run, 0.5)
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), run.normalize()))
      add(g.translate(mid.x, mid.y, mid.z), color)
    },
    finish(roughness = 0.65, metalness = 0.15) {
      const geometry = mergeGeometries(pieces)
      for (const g of pieces) g.dispose()
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness }))
      mesh.castShadow = mesh.receiveShadow = true
      return mesh
    },
  }
}
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const lamp = (r: number, color = 0x222a2e) => new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshBasicMaterial({ color }))

export function buildTower() {
  const group = new THREE.Group()
  group.position.set(TOWER.x, 0, TOWER.z)
  const k = kit()
  const half = (y: number) => THREE.MathUtils.lerp(TOWER.base / 2, TOWER.top / 2, y / TOWER.h)
  const corner = (i: number, y: number) => v(i === 0 || i === 3 ? -half(y) : half(y), y, i < 2 ? half(y) : -half(y))
  const levels = [0.35, 2.5, 4.6, 6.6, 8.5, 10.3, 12, 13.6, 15]
  for (let i = 0; i < 4; i++) {
    const foot = corner(i, 0)
    k.box(foot.x, 0.17, foot.z, 0.7, 0.34, 0.7, CONCRETE)
    k.rod(corner(i, 0.2), corner(i, TOWER.h), 0.065, STEEL)
    for (const [n, y] of levels.entries()) {
      k.rod(corner(i, y), corner((i + 1) % 4, y), 0.028, STEEL)
      const up = levels[n + 1]
      if (up === undefined) continue
      k.rod(corner(i, y), corner((i + 1) % 4, up), 0.024, STEEL)
      k.rod(corner((i + 1) % 4, y), corner(i, up), 0.024, STEEL)
    }
  }
  // Ladder on the east face, platform and lightning rod.
  for (const dz of [-0.18, 0.18]) k.rod(v(half(0.4) + 0.05, 0.4, dz), v(half(14) + 0.05, 14, dz), 0.018, 0x8c979e)
  for (let y = 0.7; y < 14; y += 0.42) k.rod(v(half(y) + 0.05, y, -0.18), v(half(y) + 0.05, y, 0.18), 0.012, 0x8c979e)
  k.box(0, 12.35, 0, 1.75, 0.05, 1.75, 0x7f8a91)
  k.rod(v(0, 14.9, 0), v(0, 16.4, 0), 0.022, STEEL)
  // Three sectors: a tall panel antenna and an active 5G antenna each, radios behind them.
  for (let s = 0; s < 3; s++) {
    k.frame(new THREE.Matrix4().makeRotationY((s * 2 * Math.PI) / 3))
    for (const y of [12.7, 14.6]) k.rod(v(-0.75, y, 0.95), v(0.75, y, 0.95), 0.035, STEEL)
    k.rod(v(0, 12.7, 0.3), v(0, 12.7, 0.95), 0.035, STEEL)
    k.rod(v(0, 14.6, 0.3), v(0, 14.6, 0.95), 0.035, STEEL)
    for (const x of [-0.62, 0.62]) k.rod(v(x, 12.4, 1), v(x, 15, 1), 0.04, STEEL)
    k.box(-0.62, 13.75, 1.16, 0.34, 2.1, 0.16, 0xf0f2f1)
    k.box(0.62, 14.15, 1.18, 0.46, 0.95, 0.2, 0xe9ecec)
    k.box(-0.62, 13.3, 0.83, 0.3, 0.45, 0.18, 0xc9cfd1)
    k.box(0.62, 13.05, 0.86, 0.32, 0.5, 0.18, 0xc9cfd1)
  }
  k.frame(new THREE.Matrix4())
  // Microwave link.
  k.drum(-half(9.4) - 0.3, 9.4, 0.35, 0.42, 0.26, 0xeef0ef, 'x')
  k.drum(-half(9.4) - 0.46, 9.4, 0.35, 0.4, 0.05, 0xd5dadc, 'x')
  k.rod(v(-half(9.4), 9.4, 0.35), v(-half(9.4) - 0.2, 9.4, 0.35), 0.05, STEEL)
  group.add(k.finish(0.5, 0.35))
  const beacon = lamp(0.12)
  beacon.position.y = 15.2
  group.add(beacon)
  // Radio waves leaving the antennas while the site is on air.
  const waves = Array.from({ length: 3 }, () => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.012, 6, 72),
      new THREE.MeshBasicMaterial({ color: 0x4bb8d8, transparent: true, depthWrite: false }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.y = 13.8
    group.add(ring)
    return ring
  })
  return { group, beacon, waves }
}

export function buildCabin() {
  const group = new THREE.Group()
  const { x, w, d, floorY, topY } = CABIN
  const k = kit()
  k.box(x, floorY / 2 - 0.02, 0, w + 0.3, floorY - 0.04, d + 0.3, CONCRETE)
  k.box(x, floorY - 0.01, 0, w, 0.04, d, 0x6d777d)
  const wallH = topY - floorY - 0.12
  const wallY = floorY + wallH / 2
  k.box(x, wallY, -d / 2 + 0.04, w, wallH, 0.08, SHELL)
  for (const side of [-1, 1]) {
    k.box(x + side * (w / 2 - 0.04), wallY, 0, 0.08, wallH, d, SHELL)
    k.box(x + side * (w / 2 - 0.04), wallY, d / 2 + 0.01, 0.12, wallH, 0.06, 0x72808a)
    for (let z = -0.9; z <= 0.9; z += 0.3) k.box(x + side * (w / 2 + 0.005), wallY, z, 0.02, wallH - 0.1, 0.03, 0xcfd4d3)
  }
  k.box(x, topY - 0.06, 0, w + 0.24, 0.12, d + 0.3, 0xd2d7d6)
  k.box(x, topY - 0.17, d / 2 + 0.01, w, 0.1, 0.06, 0x72808a)
  // Overhead tray for the DC bus.
  k.box(x, 2.36, 0.35, w - 0.5, 0.02, 0.24, 0x8b969d)
  group.add(k.finish(0.7, 0.1))
  const light = new THREE.PointLight(0xfff1da, 6, 7, 1.6)
  light.position.set(x, 2.5, 0.9)
  const strip = new THREE.Mesh(new THREE.BoxGeometry(w - 1, 0.04, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }))
  strip.position.set(x, topY - 0.15, 0.75)
  group.add(light, strip)
  return { group, light, strip }
}

function rackFrame(x: number) {
  const k = kit()
  const { w, d, h } = RACKS
  const y = CABIN.floorY
  k.box(x, y + 0.05, 0, w, 0.1, d, DARK)
  k.box(x, y + h - 0.35, 0, w, 0.06, d, DARK)
  k.box(x, y + h / 2 - 0.15, -d / 2 + 0.02, w, h - 0.4, 0.03, 0x3a464e)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(x + sx * (w / 2 - 0.02), y + h / 2 - 0.15, sz * (d / 2 - 0.02), 0.04, h - 0.4, 0.04, DARK)
  return k
}

export function buildTelecomRack() {
  const group = new THREE.Group()
  const k = rackFrame(RACKS.telecom)
  const leds: THREE.Mesh[] = []
  for (let i = 0; i < 6; i++) {
    const y = CABIN.floorY + 0.28 + i * 0.235
    k.box(RACKS.telecom, y, 0.02, 0.5, 0.19, 0.5, i % 2 ? 0x55626b : 0x46525a)
    for (let p = 0; p < 7; p++) k.box(RACKS.telecom - 0.19 + p * 0.045, y - 0.02, 0.275, 0.032, 0.05, 0.012, 0x161d21)
    const led = lamp(0.016)
    led.position.set(RACKS.telecom + 0.19, y, 0.28)
    leds.push(led)
  }
  group.add(k.finish(0.5, 0.3), ...leds)
  return { group, leds }
}

export function buildRectifier(site: Site) {
  const group = new THREE.Group()
  const k = rackFrame(RACKS.rectifier)
  const leds: THREE.Mesh[] = []
  for (let i = 0; i < Math.min(site.rectifier.modules, 6); i++) {
    const y = CABIN.floorY + 0.26 + i * 0.18
    k.box(RACKS.rectifier, y, 0.02, 0.5, 0.15, 0.5, 0xb9c1c5)
    for (let s = 0; s < 6; s++) k.box(RACKS.rectifier - 0.2 + s * 0.045, y, 0.275, 0.022, 0.1, 0.01, 0x5b676f)
    const led = lamp(0.018)
    led.position.set(RACKS.rectifier + 0.19, y, 0.28)
    leds.push(led)
  }
  k.box(RACKS.rectifier, CABIN.floorY + 1.45, 0.02, 0.5, 0.24, 0.5, 0x38444c)
  const display = readout()
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.135), new THREE.MeshBasicMaterial({ map: display.map }))
  screen.position.set(RACKS.rectifier, CABIN.floorY + 1.45, 0.275)
  group.add(k.finish(0.5, 0.3), screen, ...leds)
  return { group, leds, show: display.show }
}

export function buildAts() {
  const group = new THREE.Group()
  const k = kit()
  const y = CABIN.floorY
  k.box(RACKS.ats, y + 0.72, 0, 0.5, 1.44, 0.34, 0xc8cecf)
  k.box(RACKS.ats, y + 0.72, 0.172, 0.44, 1.36, 0.012, 0xd8dcdc)
  k.drum(RACKS.ats, y + 0.72, 0.19, 0.09, 0.03, DARK, 'z')
  group.add(k.finish(0.5, 0.3))
  // The lever leans to the source in use: the grid cable on the west, the generator cable on the east.
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.05).translate(0, 0.1, 0), new THREE.MeshStandardMaterial({ color: 0xd7482f, roughness: 0.5 }))
  lever.position.set(RACKS.ats, y + 0.72, 0.225)
  const grid = lamp(0.03)
  const gen = lamp(0.03)
  grid.position.set(RACKS.ats - 0.12, y + 1.15, 0.185)
  gen.position.set(RACKS.ats + 0.12, y + 1.15, 0.185)
  group.add(lever, grid, gen)
  return { group, lever, grid, gen }
}

/** Width of a string's charge strip when full, m. */
const STRIP_W = 0.4
export const GAUGE = { x: CABIN.x - CABIN.w / 2 - 0.02, z: 1.33, y: 0.45, w: 0.24, h: 2.2 }
export function buildBattery(site: Site) {
  const group = new THREE.Group()
  const lfp = site.battery.chemistry === 'lfp'
  const strips: THREE.Mesh[] = []
  const fill = new THREE.MeshBasicMaterial({ color: 0x16a34a })
  const racks = site.battery.strings > 1 ? [RACKS.batteryA, RACKS.batteryB] : [RACKS.batteryA]
  const k = kit()
  for (const b of batteryModules(site.battery.chemistry, site.battery.strings)) {
    k.box(b.x, b.y, b.z, b.w, b.h, b.d, lfp ? 0x4d6b7c : 0x434a4f)
    if (lfp) {
      k.box(b.x, b.y, b.d / 2 + 0.005, b.w - 0.03, b.h - 0.04, 0.012, 0x6d8b9b)
      for (const s of [-1, 1]) k.box(b.x + s * 0.2, b.y + 0.05, b.d / 2 + 0.03, 0.02, 0.1, 0.05, DARK)
    } else {
      k.box(b.x - 0.025, b.y + b.h / 2 - 0.05, b.d / 2 + 0.008, 0.035, 0.035, 0.02, 0xb8402f)
      k.box(b.x + 0.025, b.y + b.h / 2 - 0.05, b.d / 2 + 0.008, 0.035, 0.035, 0.02, 0x20262a)
    }
    k.box(b.x, b.y - b.h / 2 - 0.02, 0, b.w, 0.02, 0.56, DARK)
  }
  for (let s = 0; s < site.battery.strings; s++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(STRIP_W, 0.035, 0.012).translate(STRIP_W / 2, 0, 0), fill)
    strip.position.set(racks[s % racks.length] - STRIP_W / 2, CABIN.floorY + 0.36 + Math.floor(s / 2) * 0.56 - 0.06, 0.278)
    strips.push(strip)
  }
  group.add(k.finish(0.55, 0.15), ...strips)
  for (const x of racks) group.add(rackFrame(x).finish(0.5, 0.3))
  // A tall gauge at the cabin's corner shows the same fill from across the site.
  const back = new THREE.Mesh(new THREE.BoxGeometry(GAUGE.w + 0.08, GAUGE.h + 0.08, 0.05), new THREE.MeshStandardMaterial({ color: 0x1d272d, roughness: 0.6 }))
  back.position.set(GAUGE.x, GAUGE.y + GAUGE.h / 2, GAUGE.z)
  const gauge = new THREE.Mesh(new THREE.BoxGeometry(GAUGE.w, GAUGE.h, 0.04).translate(0, GAUGE.h / 2, 0), fill)
  gauge.position.set(GAUGE.x, GAUGE.y, GAUGE.z + 0.02)
  group.add(back, gauge)
  return { group, strips, gauge, fill }
}

/** The swept blade of bess-twin's cooling fans. */
function fanRotor(radius: number) {
  const outline = new THREE.Shape()
  outline.moveTo(0.07, -0.035)
  outline.bezierCurveTo(0.19, -0.125, 0.36, -0.115, 0.392, -0.045)
  outline.quadraticCurveTo(0.406, 0.026, 0.356, 0.143)
  outline.bezierCurveTo(0.264, 0.047, 0.195, 0.039, 0.07, 0.035)
  outline.closePath()
  const blade = new THREE.ExtrudeGeometry(outline, { depth: 0.013, bevelEnabled: false, curveSegments: 6 })
  const blades = Array.from({ length: 5 }, (_, i) => blade.clone().rotateX(0.24).rotateZ((i * 2 * Math.PI) / 5))
  const geometry = mergeGeometries([...blades, new THREE.CylinderGeometry(0.1, 0.1, 0.05, 16).rotateX(Math.PI / 2).toNonIndexed()])
  const rotor = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xdfe4e6, roughness: 0.5 }))
  rotor.scale.setScalar(radius / 0.4)
  return rotor
}

export function buildCooling(site: Site) {
  const group = new THREE.Group()
  const type = site.cooling.type
  const face = CABIN.x + CABIN.w / 2
  const k = kit()
  const klimaFans: THREE.Mesh[] = []
  const exchangerFans: THREE.Mesh[] = []
  // Fans face south, towards the viewer, on units hung on the east wall.
  const fan = (x: number, y: number, r: number, list: THREE.Mesh[]) => {
    k.drum(x, y, 0.38, r + 0.03, 0.02, 0x2c363c, 'z')
    const rotor = fanRotor(r)
    rotor.position.set(x, y, 0.4)
    list.push(rotor)
    group.add(rotor)
  }
  if (type !== 'esanjor') {
    k.box(face + 0.26, 0.95, 0, 0.52, 0.95, 0.75, 0xe9ecea)
    fan(face + 0.26, 0.98, 0.2, klimaFans)
    for (let i = 0; i < 5; i++) k.box(face + 0.26, 0.56 + i * 0.035, 0.38, 0.42, 0.012, 0.015, 0x7e8a91)
  }
  if (type !== 'klima') {
    k.box(face + 0.2, 2, 0, 0.4, 0.95, 0.75, 0xd3dadb)
    for (const y of [1.78, 2.22]) fan(face + 0.2, y, 0.15, exchangerFans)
  }
  group.add(k.finish(0.55, 0.2))
  return { group, klimaFans, exchangerFans }
}

export const EXHAUST = v(GENERATOR.x + 0.85, 2.15, GENERATOR.z - 0.25)
export function buildGenerator() {
  const group = new THREE.Group()
  const { x, z, w, d } = GENERATOR
  const pad = kit()
  pad.box(x, 0.09, z, w + 0.5, 0.18, d + 0.5, CONCRETE)
  const k = kit()
  k.box(x, 0.32, z, w, 0.26, d - 0.06, DARK)
  k.box(x, 1.02, z, w, 1.14, d, 0xcf8a3a)
  k.box(x, 1.61, z, w - 0.08, 0.05, d - 0.08, 0xb87930)
  for (let i = 0; i < 9; i++) k.box(x - 0.92 + i * 0.085, 1.02, z + d / 2 + 0.008, 0.045, 0.78, 0.02, 0x7e5622)
  for (const dx of [0.02, 0.62]) {
    k.box(x + dx, 1.02, z + d / 2 + 0.006, 0.55, 0.98, 0.014, 0xd9974a)
    k.box(x + dx + 0.2, 1.02, z + d / 2 + 0.022, 0.035, 0.14, 0.02, DARK)
  }
  k.box(x + 1.02, 1.2, z + d / 2 + 0.012, 0.26, 0.34, 0.02, 0x28333a)
  k.drum(EXHAUST.x, 1.85, EXHAUST.z, 0.05, 0.5, 0x5a6268)
  k.drum(EXHAUST.x, 2.12, EXHAUST.z, 0.065, 0.05, 0x3e464b)
  const body = k.finish(0.55, 0.2)
  const status = lamp(0.045)
  status.position.set(x + 1.02, 1.28, z + d / 2 + 0.04)
  group.add(pad.finish(0.95, 0), body, status)
  return { group, body, status }
}

export function buildGrid() {
  const group = new THREE.Group()
  const { x, z, h } = POLE
  const k = kit()
  k.rod(v(x, 0, z), v(x, h, z), 0.13, 0xa39f94)
  k.box(x, h - 0.55, z, 1.7, 0.09, 0.09, 0x7d6f5c)
  k.box(x - 0.28, 1.35, z + 0.18, 0.36, 0.5, 0.2, 0xc4cbcc)
  k.box(x - 0.28, 1.45, z + 0.285, 0.2, 0.14, 0.01, 0x27323a)
  const far = v(x + 21, h + 0.2, z - 34)
  k.rod(v(far.x, 0, far.z), v(far.x, far.y, far.z), 0.13, 0xa39f94)
  k.box(far.x, h - 0.55, far.z, 1.7, 0.09, 0.09, 0x7d6f5c)
  for (const dx of [-0.72, -0.24, 0.24, 0.72]) {
    k.drum(x + dx, h - 0.42, z, 0.045, 0.16, 0x7a5a48)
    let last = v(x + dx, h - 0.34, z)
    for (let i = 1; i <= 14; i++) {
      const s = i / 14
      const next = v(x + dx + 21 * s, h - 0.34 - 4 * 0.9 * s * (1 - s), z - 34 * s)
      k.rod(last, next, 0.014, 0x3a4248)
      last = next
    }
  }
  k.rod(v(x - 0.24, h - 0.36, z), v(x, 5.6, z + 0.2), 0.02, 0x2a3136)
  group.add(k.finish(0.8, 0.05))
  const status = lamp(0.09)
  status.position.set(x - 0.28, 1.72, z + 0.2)
  group.add(status)
  return { group, status }
}

export function buildArray(site: Site) {
  const a = arrayLayout(site.pvKWp)
  const group = new THREE.Group()
  const tilt = (a.tiltDeg * Math.PI) / 180
  const midY = 0.7 + (a.slope / 2) * Math.sin(tilt)
  const frame = new THREE.MeshStandardMaterial({ color: 0xb6bdc0, roughness: 0.4, metalness: 0.6 })
  const glass = new THREE.MeshStandardMaterial({ map: moduleFace(), roughness: 0.16, metalness: 0.15 })
  const rear = new THREE.MeshStandardMaterial({ color: 0xcdd0c9, roughness: 0.8 })
  const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(MODULE.widthM, 0.035, MODULE.lengthM), [frame, frame, glass, rear, frame, frame], a.modules)
  panels.castShadow = panels.receiveShadow = true
  const m = new THREE.Matrix4()
  for (let i = 0; i < a.modules; i++) {
    // Fill the lower row first; an odd module leaves its gap at the top.
    const col = i % a.columns
    const row = Math.floor(i / a.columns)
    m.makeTranslation((col - (a.columns - 1) / 2) * a.pitchX, 0, (0.5 - row) * a.pitchSlope)
    panels.setMatrixAt(i, m)
  }
  const table = new THREE.Group()
  table.position.set(a.x, midY, a.z)
  table.rotation.x = tilt
  table.add(panels)
  const rails = kit()
  for (const s of [-1.75, -0.55, 0.55, 1.75]) rails.box(0, -0.055, s, a.width, 0.06, 0.05, STEEL)
  const posts = kit()
  const frames = Math.max(2, Math.ceil(a.width / 3) + 1)
  for (let i = 0; i < frames; i++) {
    const dx = (i / (frames - 1) - 0.5) * (a.width - 0.8)
    rails.box(dx, -0.12, 0, 0.06, 0.08, a.slope - 0.6, 0x99a3a8)
    for (const s of [-1.45, 1.45]) {
      const top = v(a.x + dx, midY - s * Math.sin(tilt) - 0.15, a.z + s * Math.cos(tilt))
      posts.rod(v(top.x, 0, top.z), top, 0.045, STEEL)
      posts.box(top.x, 0.06, top.z, 0.34, 0.12, 0.34, CONCRETE)
    }
  }
  table.add(rails.finish(0.45, 0.5))
  group.add(table, posts.finish(0.5, 0.4))
  // Junction box where the strings join, under the east edge.
  const box = kit()
  box.box(0.5, 1.35, 0.1, 0.32, 0.42, 0.14, 0xd3d9da)
  group.add(box.finish())
  return { group }
}
