// The building blocks every screen is made of.
import { t, fill } from './i18n.js';

const ICONS = {
  back: '<path d="M9 5l7 7-7 7"/>', next: '<path d="M15 5l-7 7 7 7"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', lessons: '<path d="M4 5.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4zM20 5.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6z"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.6v.2"/>',
  read: '<path d="M4 9.5v5h3.5L12 18V6L7.500 9.5z"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>', size: '<path d="M3 18l4.500-12L12 18M4.500 14.500h6M14 18l3-7.500L20 18M15 15.500h4"/>',
  edit: '<path d="M5 19l1-4L16.500 4.500l3 3L9 18z M14 7l3 3"/>', search: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>',
  mic: '<rect x="9" y="3.500" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>',
};

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
  return el;
}
// Fixed drawings from ICONS only, never text from people or the AI.
export function icon(name) { const s = document.createElement('span'); s.className = `icon ${name}`; s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`; return s; }
// A row in a list, as in a phone's settings screen. Rows always sit inside group().
export const key = (text, onclick, cls = '', small) => h('button', { type: 'button', class: `row ${cls}`, onclick }, h('span', { class: 'label' }, text, small && h('small', {}, small)), icon('check'), icon('next'));
export const group = (...rows) => h('div', { class: 'group' }, rows);
export const go = (text, fn) => h('button', { type: 'button', class: 'button go', onclick: fn }, text);
export const second = (text, fn) => h('button', { type: 'button', class: 'button second', onclick: fn }, text);
export const link = (text, onclick) => h('button', { type: 'button', class: 'link', onclick }, text);
export const p = (text, cls) => h('p', { class: cls }, text);
export const list = (items, tag = 'ul') => h(tag, { class: 'plain' }, items.map((x) => h('li', {}, fill(x))));
export const aiBox = (text) => h('div', { class: 'bubble ai' }, h('span', { class: 'who' }, 'AI'), h('span', {}, text));
export const myBox = (text) => h('div', { class: 'bubble me' }, h('span', { class: 'sr' }, t('you_label')), text);
export const card = (...kids) => h('div', { class: 'card' }, kids);
export const leadCard = (...kids) => h('div', { class: 'card lead' }, kids);
// Decoration only, so a screen reader skips it. The size keeps the place while it loads.
export const art = (name, width, height) => h('img', { class: `art ${name}`, src: `art/${name}.svg`, alt: '', width, height });
export const docBox = (text, label = t('document_title')) => h('div', { class: 'card doc' }, h('span', { class: 'who' }, label), text);
export const bar = (x) => h('div', { class: 'progress', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round(x * 100)}%` }));
