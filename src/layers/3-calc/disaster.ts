// Layer 3 · A region of sites through a long outage (days, as after an earthquake), with a few field crews that bring
// mobile generators and fuel. Each site lives on the grid, its generator or its battery; a site that reaches the core
// network through another (its hub) is up only while the hub is up. The crews pick their next site by a dispatch rule,
// and the run counts subscriber-hours without service. A time-stepped model, kept simple on purpose: a site's battery
// is a store of hours, and the crews do not know when the grid will return.

/** One site of the region. Distances in km, times in hours from the start of the outage. */
export type FieldSite = {
  id: number
  x: number
  y: number
  /** Subscribers the site serves itself (a weight for the loss count). */
  subscribers: number
  /** The site whose link this one uses to reach the core network, or null if it has its own. */
  hub: number | null
  /** Hours the full battery carries the site's load. */
  batteryH: number
  /** Hours on the grid or a generator to fill the battery from empty. */
  rechargeH: number
  fixedGen: boolean
  /** Fuel in the fixed generator's tank at the start, and the tank's size, litres. */
  fuelL: number
  tankL: number
  /** A generator's fuel use at this site's load, litres per hour (mobile or fixed alike). */
  genLph: number
  /** Hour the grid comes back at this site (Infinity: not within the run). */
  gridBackH: number
  /** The site itself is lost (its building collapsed): no crew can bring it back. */
  destroyed: boolean
}

export type FieldCrews = {
  count: number
  speedKmh: number
  /** Road distance over straight-line distance. */
  roadFactor: number
  /** Hours on site to connect a mobile generator, and to refuel a generator. */
  hookupH: number
  refuelH: number
  depot: { x: number; y: number }
  /** Mobile generators on hand, and the litres each brings in its tank. */
  mobileGens: number
  mobileTankL: number
  /** Fuel the crews can hand out: litres on hand at the start and litres arriving per hour (default: no limit). Mobile
   * generators are filled from the same stock. */
  fuelStockL?: number
  fuelSupplyLph?: number
}

/** How a free crew picks its next site: the closest; the one that goes dark first; or the most subscribers served
 * per hour of the crew's time, weighted by how soon the site goes dark. */
export type FieldPolicy = 'nearest' | 'deadline' | 'value'

/** Time step of the run, hours. */
const STEP_H = 0.05
/** A generator with less fuel than this many hours of running is due a refill (temsili). */
const REFUEL_BELOW_H = 24
/** A crew does not set out with less fuel than this to hand over, litres (temsili). */
const MIN_DELIVERY_L = 20

type State = { battery: number; fuel: number; gen: boolean; claimed: boolean; downAtH: number | null; downH: number }
type Crew = { x: number; y: number; freeAtH: number; job: { site: number; kind: 'gen' | 'fuel' } | null }

export function fieldRun(sites: FieldSite[], crews: FieldCrews, policy: FieldPolicy, horizonH: number) {
  const index = new Map(sites.map((s, i) => [s.id, i]))
  const children = sites.map((s) => sites.filter((c) => c.hub === s.id && !c.destroyed))
  const st: State[] = sites.map((s) => ({ battery: s.batteryH, fuel: s.fixedGen ? s.fuelL : 0, gen: s.fixedGen, claimed: false, downAtH: null, downH: 0 }))
  const team: Crew[] = Array.from({ length: crews.count }, () => ({ ...crews.depot, freeAtH: 0, job: null }))
  let gensLeft = crews.mobileGens
  let refuels = 0
  let fuelUsedL = 0
  let fuelDeliveredL = 0
  let stock = crews.fuelStockL ?? Number.POSITIVE_INFINITY
  let lost = 0
  const total = sites.reduce((sum, s) => sum + s.subscribers, 0)
  const servedShare: number[] = []

  const hoursToDark = (i: number) => st[i].battery + (st[i].gen ? st[i].fuel / sites[i].genLph : 0)
  const reach = (c: Crew, s: FieldSite) => (Math.hypot(s.x - c.x, s.y - c.y) * crews.roadFactor) / crews.speedKmh
  /** Subscribers that lose service if this site goes dark: its own and those of the sites behind it. */
  const weight = (i: number) => sites[i].subscribers + children[i].reduce((sum, c) => sum + c.subscribers, 0)

  const pick = (c: Crew, t: number) => {
    let best: { i: number; kind: 'gen' | 'fuel'; score: number } | null = null
    sites.forEach((s, i) => {
      if (s.destroyed || st[i].claimed || t >= s.gridBackH) return
      if (stock < MIN_DELIVERY_L) return
      const kind = !st[i].gen ? (gensLeft > 0 ? 'gen' : null) : st[i].fuel / s.genLph < REFUEL_BELOW_H ? 'fuel' : null
      if (!kind) return
      const cost = reach(c, s) + (kind === 'gen' ? crews.hookupH : crews.refuelH)
      const dark = hoursToDark(i)
      const score = policy === 'nearest' ? -reach(c, s)
        : policy === 'deadline' ? -dark - 1e-3 * cost
        : weight(i) / (cost * Math.max(1, dark - cost))
      if (!best || score > best.score) best = { i, kind, score }
    })
    return best as { i: number; kind: 'gen' | 'fuel'; score: number } | null
  }

  const steps = Math.round(horizonH / STEP_H)
  for (let k = 0; k < steps; k++) {
    const t = k * STEP_H
    stock += (crews.fuelSupplyLph ?? 0) * STEP_H
    // Crews: finish the job in hand, then take the next one.
    for (const c of team) {
      if (c.freeAtH > t + 1e-9) continue
      if (c.job) {
        const s = sites[c.job.site]
        const i = c.job.site
        const room = c.job.kind === 'gen' ? crews.mobileTankL : Math.max(0, (s.tankL || crews.mobileTankL) - st[i].fuel)
        const give = Math.min(room, stock)
        stock -= give
        fuelDeliveredL += give
        if (c.job.kind === 'gen') st[i].gen = true
        else refuels++
        st[i].fuel += give
        st[i].claimed = false
        c.x = s.x
        c.y = s.y
        c.job = null
      }
      const next = pick(c, t)
      if (!next) continue
      const s = sites[next.i]
      if (next.kind === 'gen') gensLeft--
      st[next.i].claimed = true
      c.freeAtH = t + reach(c, s) + (next.kind === 'gen' ? crews.hookupH : crews.refuelH)
      c.job = { site: next.i, kind: next.kind }
    }
    // Power: the grid, else a generator with fuel, else the battery.
    const powered = sites.map((s, i) => {
      if (s.destroyed) return false
      const x = st[i]
      if (t >= s.gridBackH - 1e-9) { x.battery = Math.min(s.batteryH, x.battery + (s.batteryH / s.rechargeH) * STEP_H); return true }
      if (x.gen && x.fuel > 0) {
        const burn = Math.min(x.fuel, s.genLph * STEP_H)
        x.fuel -= burn
        fuelUsedL += burn
        x.battery = Math.min(s.batteryH, x.battery + (s.batteryH / s.rechargeH) * STEP_H)
        return true
      }
      if (x.battery > 1e-9) { x.battery = Math.max(0, x.battery - STEP_H); return true }
      return false
    })
    // Service: powered, and the hub (if any) in service too.
    const up = (i: number, depth = 0): boolean => {
      if (!powered[i]) return false
      const h = sites[i].hub
      if (h === null || depth > sites.length) return true
      const j = index.get(h)
      return j === undefined ? true : up(j, depth + 1)
    }
    let served = 0
    sites.forEach((s, i) => {
      if (up(i)) { served += s.subscribers; return }
      st[i].downAtH ??= t
      st[i].downH += STEP_H
      lost += s.subscribers * STEP_H
    })
    if (k % Math.round(1 / STEP_H) === 0) servedShare.push(total ? served / total : 1)
  }

  return {
    lostSubscriberH: lost,
    /** Share of the region's subscribers in service at each whole hour. */
    servedShare,
    sites: sites.map((s, i) => ({ id: s.id, downAtH: st[i].downAtH, downH: st[i].downH })),
    mobileGensUsed: crews.mobileGens - gensLeft,
    refuels,
    fuelUsedL,
    fuelDeliveredL,
  }
}
