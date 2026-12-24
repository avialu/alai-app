import he from '../locales/he.js';

const locales = { he };
export let locale = he;
let feminine = false;

export function setLanguage(code) { locale = locales[code] || he; document.documentElement.lang = locale.code; document.documentElement.dir = locale.dir; }
export function setGender(g) { feminine = g === 'f'; }

// Fills {name} values and picks one side of {masculine|feminine}.
export function fill(text, values = {}) {
  return String(text)
    .replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, m, f) => (feminine ? f : m))
    .replace(/\{(\w+)\}/g, (all, k) => (k in values ? values[k] : all));
}
export const t = (key, values) => fill(locale.ui[key] ?? key, values);
