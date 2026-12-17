import { ref } from 'vue'
import { EN } from './messages'

// Texts are written in Turkish and looked up in English when the reader picks English. A host application can switch
// the language with setLanguage; a missing translation falls back to the Turkish text.
export type Language = 'tr' | 'en'
export const language = ref<Language>('tr')
// The page's language follows, so the browser upper-cases and hyphenates by the right rules (Turkish turns i into İ).
export const setLanguage = (next: Language) => {
  language.value = next
  if (typeof document !== 'undefined') document.documentElement.lang = next
}

export function t(text: string, params: Record<string, string | number> = {}) {
  return translate(language.value, text, params)
}
/** A text in the language given, whatever the page shows: for files written in both languages. */
export function translate(lang: Language, text: string, params: Record<string, string | number> = {}) {
  const base = lang === 'en' ? (EN[text] ?? text) : text
  return base.replace(/\{(\w+)\}/g, (all, key: string) => (key in params ? String(params[key]) : all))
}
