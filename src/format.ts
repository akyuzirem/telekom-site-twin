import { type Language, language } from './i18n'

// Numbers in the reader's language: decimal comma in Turkish, an em dash for a missing value.
export function number(value: number | null | undefined, digits = 1, lang: Language = language.value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
/** Hours as "5 sa 48 dk", or minutes alone under an hour. */
export function duration(hours: number | null | undefined) {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return '—'
  const total = Math.round(hours * 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  return h === 0 ? `${m} dk` : `${h} sa ${String(m).padStart(2, '0')} dk`
}
/** A clock time from minutes since the start of a run: 00:00, 13:45, +1g 02:10. */
export function clock(minutes: number) {
  const day = Math.floor(minutes / 1440)
  const rest = Math.round(minutes - day * 1440)
  const hh = String(Math.floor(rest / 60) % 24).padStart(2, '0')
  const mm = String(rest % 60).padStart(2, '0')
  return day > 0 ? `+${day}g ${hh}:${mm}` : `${hh}:${mm}`
}
