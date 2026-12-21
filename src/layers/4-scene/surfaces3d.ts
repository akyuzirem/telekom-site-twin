import * as THREE from 'three'

// Layer 4 · Painted textures of the 3D site. The module face and the ground follow ges-twin's scene, scaled down to
// one small site.

function canvas(w: number, h: number) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')
  return ctx
}
function texture(ctx: CanvasRenderingContext2D, repeat?: [number, number]) {
  const map = new THREE.CanvasTexture(ctx.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  if (repeat) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(...repeat)
  }
  return map
}
/** A repeatable stream of numbers in 0–1, so the site looks the same on every visit. */
export function randomStream(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Front of one half-cut mono module, portrait: 6 cells across, 24 half cells up. */
export function moduleFace() {
  const ctx = canvas(256, 512)
  ctx.fillStyle = '#929da1'
  ctx.fillRect(0, 0, 256, 512)
  ctx.fillStyle = '#526678'
  ctx.fillRect(4, 4, 248, 504)
  for (let col = 0; col < 6; col++) for (let row = 0; row < 24; row++) {
    const x = 5 + col * 41.1
    const y = 6 + row * 20.85 + (row >= 12 ? 1.6 : 0)
    const tone = (col * 7 + row * 3) % 5
    ctx.fillStyle = `rgb(${19 + tone},${37 + tone},${51 + tone})`
    ctx.fillRect(x, y, 40.15, 20.1)
    ctx.fillStyle = '#445666'
    for (let bus = 1; bus <= 5; bus++) ctx.fillRect(x + bus * 6.8, y, 0.55, 20.1)
  }
  return texture(ctx)
}

export function speckle(base: [number, number, number], spread: number, repeat: [number, number], blades = false) {
  const ctx = canvas(256, 256)
  const next = randomStream(2189)
  const pixels = ctx.createImageData(256, 256)
  for (let i = 0; i < 256 * 256; i++) {
    const n = (next() - 0.5) * spread
    pixels.data.set([base[0] + n, base[1] + n, base[2] + n, 255], i * 4)
  }
  ctx.putImageData(pixels, 0, 0)
  for (let i = 0; i < (blades ? 5200 : 2600); i++) {
    const x = next() * 256
    const y = next() * 256
    const light = next() > 0.5
    if (blades) {
      ctx.strokeStyle = light ? 'rgba(190,196,128,.35)' : 'rgba(62,84,44,.4)'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + next() * 4 - 2, y - 2 - next() * 6)
      ctx.stroke()
    } else {
      ctx.fillStyle = light ? 'rgba(236,232,222,.45)' : 'rgba(88,86,80,.4)'
      ctx.fillRect(x, y, 1 + next() * 3, 1 + next() * 2.4)
    }
  }
  return texture(ctx, repeat)
}

/** Diagonal chain-link mesh on a clear ground. */
export function chainLink(repeat: [number, number]) {
  const ctx = canvas(64, 64)
  ctx.strokeStyle = 'rgba(150,160,166,.85)'
  ctx.lineWidth = 3
  ctx.beginPath()
  for (const [a, b, c, d] of [[0, 32, 32, 0], [32, 0, 64, 32], [64, 32, 32, 64], [32, 64, 0, 32]]) {
    ctx.moveTo(a, b)
    ctx.lineTo(c, d)
  }
  ctx.stroke()
  return texture(ctx, repeat)
}

/** One dash and its gap: slid along a cable it reads as energy on the move. */
export function dash() {
  const ctx = canvas(64, 4)
  const run = ctx.createLinearGradient(0, 0, 64, 0)
  run.addColorStop(0, 'rgba(255,255,255,.28)')
  run.addColorStop(0.35, 'rgba(255,255,255,.28)')
  run.addColorStop(0.5, 'rgba(255,255,255,1)')
  run.addColorStop(0.92, 'rgba(255,255,255,1)')
  run.addColorStop(1, 'rgba(255,255,255,.28)')
  ctx.fillStyle = run
  ctx.fillRect(0, 0, 64, 4)
  return texture(ctx, [1, 1])
}

export function puff() {
  const ctx = canvas(64, 64)
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31)
  g.addColorStop(0, 'rgba(255,255,255,.9)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return texture(ctx)
}

/** The rectifier's display, redrawn when its reading changes. */
export function readout() {
  const ctx = canvas(128, 48)
  const map = texture(ctx)
  let shown = ''
  const show = (text: string) => {
    if (text === shown) return
    shown = text
    ctx.fillStyle = '#0d2b2c'
    ctx.fillRect(0, 0, 128, 48)
    ctx.fillStyle = '#8ff0cf'
    ctx.font = '600 30px ui-monospace, monospace'
    ctx.textAlign = 'center'
    ctx.fillText(text, 64, 35)
    map.needsUpdate = true
  }
  return { map, show }
}

/** Sky and ground radiance for reflections on glass and metal. */
export function skyEnvironment(renderer: THREE.WebGLRenderer) {
  const ctx = canvas(256, 128)
  const sky = ctx.createLinearGradient(0, 0, 0, 128)
  for (const [at, tone] of [[0, '#497fae'], [0.28, '#81b0d3'], [0.49, '#e0e8e9'], [0.53, '#91927a'], [1, '#5a5c4e']] as const) sky.addColorStop(at, tone)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 256, 128)
  const map = texture(ctx)
  map.mapping = THREE.EquirectangularReflectionMapping
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromEquirectangular(map)
  generator.dispose()
  map.dispose()
  return target
}
