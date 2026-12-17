// The reader's last choices, kept in this browser only. Storage can be missing or full (private mode); the app then
// simply starts fresh.
const KEY = 'telekom-site-twin:v1'

export function load<T>(fallback: T): T {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch {
    return fallback
  }
}

export function save(value: unknown) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // Nothing to do: the page works without storage.
  }
}
