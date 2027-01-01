// The five day colours of a theme, blended in OKLCH so every step looks equally far from the next.
// They start close to the page and grow stronger towards Great, so light and dark each get their own set.
const LIGHT = [0.885, 0.81, 0.73, 0.65, 0.56], DARK = [0.335, 0.425, 0.53, 0.655, 0.79], FULL = { light: [0.36, 0.58, 0.8, 1, 1], dark: [0.42, 0.62, 0.82, 1, 0.95] };
export function oklch(l, c, hue) {
  const rgb = k => {
    const a = k * Math.cos(hue * Math.PI / 180), b = k * Math.sin(hue * Math.PI / 180), L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
  };
  while (c > 0 && rgb(c).some(v => v < -0.0005 || v > 1.0005)) c -= 0.004; // as strong as a screen can show
  return '#' + rgb(Math.max(0, c)).map(v => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0')).join('');
}
// heat is { from, to, strong }: the hue on a rough day, the hue on a great one, and how colourful. Or five colours picked by hand.
export const heatOf = (t, dark) => (Array.isArray(t.heat) ? t.heat : (dark ? DARK : LIGHT).map((l, i) => oklch(l, t.heat.strong * FULL[dark ? 'dark' : 'light'][i], t.heat.from + (t.heat.to - t.heat.from) * i / 4)));
