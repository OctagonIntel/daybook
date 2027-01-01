// Themes and display choices, applied as CSS variables.
import { settings } from './core.js';

// hue and tint colour the background; accent is for buttons and progress ('' follows the text colour); heat is Rough to Great.
// Heat runs dark to light in even steps and stays muted, so a full month reads as one picture. The ids are what gets saved: keep them.
export const THEMES = {
  ember: { name: 'Persimmon', about: 'Dried fruit and warm paper', hue: 60, tint: 0.008, accent: '#9a5f4c', heat: ['#54485a', '#8a6674', '#b98479', '#d9ab85', '#eccf98'] },
  tram: { name: 'Ding Ding', about: 'The old green tram at dusk', hue: 155, tint: 0.006, accent: '#4b7a66', heat: ['#3f4a45', '#557a69', '#7fa38d', '#b3c8ac', '#e6dba8'] },
  matcha: { name: 'Matcha', about: 'Whisked, not too sweet', hue: 120, tint: 0.014, accent: '#6b7d48', heat: ['#48503f', '#6b7859', '#93a077', '#bac49b', '#dde1b6'] },
  milktea: { name: 'Milk tea', about: 'Strong tea, soft light', hue: 70, tint: 0.016, accent: '#8a6a50', heat: ['#4f4139', '#7c6454', '#a88a72', '#cfb497', '#ead9b4'] },
  peony: { name: 'Lychee', about: 'Pink skin, pale fruit', hue: 10, tint: 0.01, accent: '#9c6070', heat: ['#574853', '#8a6977', '#b98a95', '#dab1b2', '#f0d3c4'] },
  plum: { name: 'Taro', about: 'Purple, but sleepy', hue: 315, tint: 0.011, accent: '#77689a', heat: ['#4b4656', '#6f6683', '#978cab', '#beb4cb', '#ddd2e4'] },
  mango: { name: 'Mango pudding', about: 'Late summer, in a cup', hue: 85, tint: 0.014, accent: '#8d6d2f', heat: ['#5b4d42', '#8a6e4b', '#bf9a5c', '#dcbd78', '#eedb9c'] },
  ink: { name: 'Newspaper', about: 'No colour, all calm', hue: 75, tint: 0.004, accent: '', heat: ['#45423f', '#6c6864', '#97928c', '#c0bbb4', '#dedad2'] },
};
const light = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const textOn = hex => (contrast(light(hex), 0.011) >= contrast(light(hex), 1) ? '#1d1a18' : '#ffffff');
const mix = (hex, to, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(to.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
// Nudges a chosen colour until it can be seen against the background.
function visible(hex, dark) { let c = hex; for (let k = 0.1; contrast(light(c), dark ? 0.012 : 0.89) < 4.5 && k < 1; k += 0.1) c = mix(hex, dark ? '#ffffff' : '#000000', k); return c; }

export const theme = () => { const s = settings(); return s.theme === 'own' ? { ...THEMES.ember, name: 'Your own', ...(s.own || {}) } : THEMES[s.theme] || THEMES.ember; };
// The colours one theme gives the page; the picker uses it for its previews too.
export function paper(t, dark) {
  const c = (l, k = 1) => `oklch(${l} ${(t.tint * k).toFixed(4)} ${t.hue})`, ink = dark ? '#efeae5' : '#2b2622', accent = t.accent ? visible(t.accent, dark) : ink;
  return {
    ground: dark ? c(0.19) : c(0.965), sheet: dark ? c(0.235, 1.1) : c(0.993, 0.35), line: dark ? c(0.345, 1.2) : c(0.882, 1.3), press: dark ? c(0.285, 1.2) : c(0.926, 1.3), soft: dark ? c(0.735) : c(0.48, 1.2),
    ink, act: accent, 'act-ink': textOn(accent), danger: dark ? '#eda292' : '#9c4636', met: dark ? '#86bb9b' : '#3d7657',
  };
}
export const isDark = () => { const m = settings().mode; return m === 'dark' || (m !== 'light' && night.matches); };
const night = matchMedia('(prefers-color-scheme: dark)');
let last = '';
export function applyLooks() {
  const s = settings(), t = theme(), dark = isDark(), root = document.documentElement;
  const now = JSON.stringify([t, dark, s.size, s.space, s.corners, s.font]);
  if (now === last) return;
  last = now;
  const vars = {
    ...paper(t, dark),
    r: { square: '2px', round: '18px' }[s.corners] || '8px', card: { square: '3px', round: '26px' }[s.corners] || '14px', gap: { tight: '.72', airy: '1.3' }[s.space] || '1',
    font: { serif: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif', rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, "Segoe UI Variable Text", system-ui, sans-serif', mono: 'ui-monospace, "Cascadia Code", Consolas, Menlo, monospace' }[s.font] || '"Segoe UI Variable Text", "Avenir Next", "Segoe UI", Roboto, system-ui, sans-serif',
  };
  t.heat.forEach((x, i) => { vars[`h${i + 1}`] = x; vars[`on${i + 1}`] = textOn(x); });
  for (const [k, v] of Object.entries(vars)) root.style.setProperty('--' + k, v);
  root.style.colorScheme = dark ? 'dark' : 'light';
  root.style.fontSize = { small: '15px', large: '18px', huge: '20px' }[s.size] || '16px';
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = dark ? '#171412' : '#f6f3f0'; });
}
night.addEventListener('change', applyLooks);
