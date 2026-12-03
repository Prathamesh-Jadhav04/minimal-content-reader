// Storage can be unavailable in private browsing or when opening a local file.
const memory = new Map();
export function loadValue(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('minimal-reader:' + key)) ?? fallback;
  } catch {
    return memory.get(key) ?? fallback;
  }
}
export function storeValue(key, value) {
  memory.set(key, value);
  try { localStorage.setItem('minimal-reader:' + key, JSON.stringify(value)); } catch {}
}
