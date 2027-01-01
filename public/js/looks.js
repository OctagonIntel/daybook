// Themes and display choices, applied as CSS variables.
import { settings } from './core.js';

// hue and tint colour the background; accent is for buttons and progress ('' follows the text colour); heat is Rough to Great.
export const THEMES = {
  ember: { name: 'Ember', hue: 60, tint: 0.004, accent: '', heat: ['#5b3b52', '#96475a', '#d0654f', '#f0994f', '#fbd36b'] },
  tram: { name: 'Night tram', hue: 165, tint: 0.014, accent: '#12a06b', heat: ['#3d3552', '#7d3f74', '#c9486b', '#f0825a', '#ffd166'] },
  matcha: { name: 'Matcha', hue: 125, tint: 0.018, accent: '#5f8a2f', heat: ['#5a4636', '#8b6b43', '#b9a04c', '#93b04a', '#5f9a4a'] },
  milktea: { name: 'Milk tea', hue: 65, tint: 0.022, accent: '#a5683a', heat: ['#4a3a34', '#7c5644', '#b17d56', '#d9ab77', '#f3d9a8'] },
  peony: { name: 'Peony', hue: 355, tint: 0.016, accent: '#c43d72', heat: ['#55405f', '#8c4a7e', '#c95586', '#ee8b9b', '#ffc9b0'] },
  plum: { name: 'Plum', hue: 310, tint: 0.02, accent: '#8d4fb5', heat: ['#3f3a46', '#6a4a78', '#9a5aa0', '#d07aa8', '#f6b8b0'] },
  ink: { name: 'Ink', hue: 0, tint: 0, accent: '', heat: ['#3d3d3d', '#666666', '#8f8f8f', '#b9b9b9', '#e3e3e3'] },
};
const light = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const textOn = hex => (contrast(light(hex), 0.011) >= contrast(light(hex), 1) ? '#1d1a18' : '#ffffff');
const mix = (hex, to, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(to.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
// Nudges a chosen colour until it can be seen against the background.
function visible(hex, dark) { let c = hex; for (let k = 0.1; contrast(light(c), dark ? 0.012 : 0.89) < 3.2 && k < 1; k += 0.1) c = mix(hex, dark ? '#ffffff' : '#000000', k); return c; }

export const theme = () => { const s = settings(); return s.theme === 'own' ? { ...THEMES.ember, name: 'Your own', ...(s.own || {}) } : THEMES[s.theme] || THEMES.ember; };
const night = matchMedia('(prefers-color-scheme: dark)');
let last = '';
export function applyLooks() {
  const s = settings(), t = theme(), dark = s.mode === 'dark' || (s.mode !== 'light' && night.matches), root = document.documentElement;
  const now = JSON.stringify([t, dark, s.size, s.space, s.corners, s.font]);
  if (now === last) return;
  last = now;
  const c = (l, k = 1) => `oklch(${l} ${(t.tint * k).toFixed(4)} ${t.hue})`, ink = dark ? '#f3efec' : '#1d1a18', accent = t.accent ? visible(t.accent, dark) : ink;
  const vars = {
    ground: dark ? c(0.178) : c(0.962), sheet: dark ? c(0.225, 1.1) : c(0.995, 0.3), line: dark ? c(0.335, 1.2) : c(0.875, 1.2), press: dark ? c(0.275, 1.2) : c(0.918, 1.2), soft: dark ? c(0.715) : c(0.485, 1.2),
    ink, act: accent, 'act-ink': textOn(accent), danger: dark ? '#ff9d87' : '#a5301c', met: dark ? '#5fbf8a' : '#1f7a4d',
    r: { square: '2px', round: '18px' }[s.corners] || '8px', card: { square: '3px', round: '26px' }[s.corners] || '14px', gap: { tight: '.72', airy: '1.3' }[s.space] || '1',
    font: { serif: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif', rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, "Segoe UI Variable Text", system-ui, sans-serif', mono: 'ui-monospace, "Cascadia Code", Consolas, Menlo, monospace' }[s.font] || '"Segoe UI Variable Text", "Avenir Next", "Segoe UI", Roboto, system-ui, sans-serif',
  };
  t.heat.forEach((x, i) => { vars[`h${i + 1}`] = x; vars[`on${i + 1}`] = textOn(x); });
  for (const [k, v] of Object.entries(vars)) root.style.setProperty('--' + k, v);
  root.style.colorScheme = dark ? 'dark' : 'light';
  root.style.fontSize = { small: '15px', large: '18px', huge: '20px' }[s.size] || '16px';
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = dark ? '#151413' : '#f3f2f1'; });
}
night.addEventListener('change', applyLooks);
