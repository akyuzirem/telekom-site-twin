// Layer 2 · Site conditions: the climate around the cabin and how reliable the grid is. Values are representative
// teaching figures for broad regions, not measurements of a real place.

export type ClimateId = 'sicak' | 'karasal' | 'soguk' | 'ilik'
export type Climate = { id: ClimateId; name: string; summerC: number; winterC: number; dailySwingC: number }

export const CLIMATES: Climate[] = [
  { id: 'sicak', name: 'Sıcak ve kuru (Güneydoğu)', summerC: 33, winterC: 6, dailySwingC: 14 },
  { id: 'karasal', name: 'Karasal (İç Anadolu)', summerC: 23, winterC: 0, dailySwingC: 14 },
  { id: 'soguk', name: 'Soğuk (Doğu Anadolu)', summerC: 19, winterC: -9, dailySwingC: 12 },
  { id: 'ilik', name: 'Ilıman ve nemli (kıyı)', summerC: 26, winterC: 9, dailySwingC: 8 },
]
export const climateById = (id: ClimateId) => CLIMATES.find((c) => c.id === id) ?? CLIMATES[0]

/** Mean outside temperature for a month (1–12): a cosine between the winter and summer means, warmest in late July. */
export function monthlyMeanC(climate: Climate, month: number) {
  const phase = Math.cos(((month - 7.5) / 12) * 2 * Math.PI)
  return climate.winterC + ((climate.summerC - climate.winterC) * (phase + 1)) / 2
}
/** Outside temperature at an hour of the day (0–24): coolest at dawn, warmest mid-afternoon. */
export function hourlyC(meanC: number, swingC: number, hour: number) {
  return meanC + (swingC / 2) * Math.cos(((hour - 15) / 24) * 2 * Math.PI)
}

export type GridId = 'saglam' | 'orta' | 'zayif'
export type GridProfile = { id: GridId; name: string; outagesPerYear: number; meanOutageH: number }
export const GRID_PROFILES: GridProfile[] = [
  { id: 'saglam', name: 'Sağlam şebeke', outagesPerYear: 4, meanOutageH: 0.5 },
  { id: 'orta', name: 'Orta', outagesPerYear: 25, meanOutageH: 1.5 },
  { id: 'zayif', name: 'Zayıf şebeke', outagesPerYear: 130, meanOutageH: 3 },
]
export const gridById = (id: GridId) => GRID_PROFILES.find((g) => g.id === id) ?? GRID_PROFILES[0]
