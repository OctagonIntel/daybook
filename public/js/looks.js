// Themes and display choices, applied as CSS variables.
import { settings } from './core.js';
import { heatOf } from './blend.js';

// hue and tint colour the background; accent is for buttons and progress ('' follows the text colour); heat colours the days.
// Heat is one blend per theme (see blend.js), so a full month reads as one picture. The ids are what gets saved: keep them.
export const THEMES = {
  ember: { name: 'Persimmon', about: 'Dried fruit and warm paper', hue: 60, tint: 0.008, accent: '#9a5f4c', heat: { from: 20, to: 58, strong: 0.105 } },
  tram: { name: 'Ding Ding', about: 'The old green tram at dusk', hue: 155, tint: 0.006, accent: '#4b7a66', heat: { from: 172, to: 150, strong: 0.07 } },
  matcha: { name: 'Matcha', about: 'Whisked, not too sweet', hue: 120, tint: 0.014, accent: '#6b7d48', heat: { from: 128, to: 112, strong: 0.085 } },
  milktea: { name: 'Milk tea', about: 'Strong tea, soft light', hue: 70, tint: 0.016, accent: '#8a6a50', heat: { from: 50, to: 68, strong: 0.06 } },
  peony: { name: 'Lychee', about: 'Pink skin, pale fruit', hue: 10, tint: 0.01, accent: '#9c6070', heat: { from: -10, to: 18, strong: 0.1 } },
  plum: { name: 'Taro', about: 'Purple, but sleepy', hue: 315, tint: 0.011, accent: '#77689a', heat: { from: 325, to: 306, strong: 0.095 } },
  mango: { name: 'Mango pudding', about: 'Late summer, in a cup', hue: 85, tint: 0.014, accent: '#8d6d2f', heat: { from: 52, to: 76, strong: 0.115 } },
  ink: { name: 'Newspaper', about: 'No colour, all calm', hue: 75, tint: 0.004, accent: '', heat: { from: 70, to: 80, strong: 0.007 } },
};
const light = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const textOn = hex => (contrast(light(hex), 0.011) >= contrast(light(hex), 1) ? '#1d1a18' : '#ffffff');
const mix = (hex, to, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(to.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
// Nudges a chosen colour until it can be seen against the background.
function visible(hex, dark) { let c = hex; for (let k = 0.1; contrast(light(c), dark ? 0.012 : 0.89) < 4.5 && k < 1; k += 0.1) c = mix(hex, dark ? '#ffffff' : '#000000', k); return c; }

// Your own colours may come from a restored file, so anything that isn't a plain colour or number is ignored.
const HEX = /^#[0-9a-f]{6}$/i, num = (v, base) => (typeof v === 'number' && Number.isFinite(v) ? v : base);
export const safeOwn = (o, base) => ({ hue: num(o?.hue, base.hue), tint: num(o?.tint, base.tint), accent: o?.accent === '' || HEX.test(o?.accent) ? o.accent : base.accent, heat: Array.isArray(o?.heat) ? (o.heat.length === 5 && o.heat.every(c => HEX.test(c)) ? o.heat : base.heat) : o?.heat && ['from', 'to', 'strong'].every(k => Number.isFinite(o.heat[k])) ? o.heat : base.heat });
export const theme = () => { const s = settings(); return s.theme === 'own' ? { ...THEMES.ember, name: 'Your own', ...safeOwn(s.own, THEMES.ember) } : THEMES[s.theme] || THEMES.ember; };
// The colours one theme gives the page; the picker uses it for its previews too.
export function paper(t, dark, strong) {
  const c = (l, k = 1) => `oklch(${l} ${(t.tint * k).toFixed(4)} ${t.hue})`, ink = dark ? '#efeae5' : '#2b2622', accent = t.accent ? visible(t.accent, dark) : ink;
  return {
    ground: dark ? c(0.19) : c(0.965), sheet: dark ? c(0.235, 1.1) : c(0.993, 0.35), line: strong ? (dark ? c(0.62) : c(0.55)) : dark ? c(0.345, 1.2) : c(0.882, 1.3), press: dark ? c(0.285, 1.2) : c(0.926, 1.3), soft: strong ? (dark ? c(0.9) : c(0.34)) : dark ? c(0.735) : c(0.48, 1.2),
    ink: strong ? (dark ? '#ffffff' : '#120f0d') : ink, act: accent, 'act-ink': textOn(accent), danger: dark ? '#eda292' : '#9c4636', met: dark ? '#86bb9b' : '#3d7657',
  };
}
export const isDark = () => { const m = settings().mode; return m === 'dark' || (m !== 'light' && night.matches); };
const night = matchMedia('(prefers-color-scheme: dark)');
const sharp = matchMedia('(prefers-contrast: more)');
let last = '';
export function applyLooks() {
  const s = settings(), t = theme(), dark = isDark(), strong = s.contrast === 'strong' || (s.contrast !== 'normal' && sharp.matches), root = document.documentElement;
  const now = JSON.stringify([t, dark, s.size, s.space, s.corners, s.font, strong]);
  if (now === last) return;
  last = now;
  const vars = {
    ...paper(t, dark, strong), blank: dark ? `oklch(0.222 ${(t.tint * 1.05).toFixed(4)} ${t.hue})` : `oklch(0.981 ${(t.tint * 0.6).toFixed(4)} ${t.hue})`,
    r: { square: '2px', round: '18px' }[s.corners] || '8px', card: { square: '3px', round: '26px' }[s.corners] || '14px', gap: { tight: '.72', airy: '1.3' }[s.space] || '1',
    font: { serif: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif', rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, "Segoe UI Variable Text", system-ui, sans-serif', mono: 'ui-monospace, "Cascadia Code", Consolas, Menlo, monospace' }[s.font] || '"Segoe UI Variable Text", "Avenir Next", "Segoe UI", Roboto, system-ui, sans-serif',
  };
  heatOf(t, dark).forEach((x, i) => { vars[`h${i + 1}`] = x; vars[`on${i + 1}`] = textOn(x); });
  for (const [k, v] of Object.entries(vars)) root.style.setProperty('--' + k, v);
  root.style.colorScheme = dark ? 'dark' : 'light';
  root.style.fontSize = { small: '15px', large: '18px', huge: '20px' }[s.size] || '16px';
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = dark ? '#171412' : '#f6f3f0'; });
}
night.addEventListener('change', applyLooks); sharp.addEventListener('change', applyLooks);
