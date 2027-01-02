// Draws the app icons and the notification pictures from Bao's own drawing. Run after changing bao-art.js:
//   node tools/pictures.mjs "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
// Any Chrome or Edge works. Writes public/icon-*.png and public/notes/*.png.
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { baoArt, asText, BODY, KNOT, GLASSES, P, L } from '../public/js/bao-art.js';

const browser = process.argv[2], out = resolve('public'), work = mkdtempSync(join(tmpdir(), 'bao-'));
if (!browser) throw new Error('Give the path of Chrome or Edge.');
mkdirSync(join(out, 'notes'), { recursive: true });
const HEAT = ['#54485a', '#8a6674', '#b98479', '#d9ab85', '#eccf98'];
const figure = (o, x, y, size) => `<svg x="${x}" y="${y}" width="${size}" height="${size * 1.14}" viewBox="0 -14 100 114" overflow="visible" color="#8a7768">${asText(baoArt(o))}</svg>`;
const page = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

// kind: [background, how Bao looks]
const KINDS = {
  plan: ['#ecd3bf', { hold: 'calendar' }], morning: ['#f0dfb6', { mood: 'party' }], step: ['#d9ddc2', { hold: 'goals' }], checkin: ['#e9d0cb', { mood: 'love' }], rate: ['#dcd3e0', { mood: 'happy' }],
  study: ['#cfdccf', { hold: 'study', worn: [{ where: 'face', kids: GLASSES.art }] }], training: ['#e6d5bd', { hold: 'training' }], copy: ['#ddd8cf', { hold: 'insights' }], wander: ['#d9d3dd', { mood: 'nap' }], hello: ['#f0d9c2', { mood: 'party' }],
  // For the shortcuts on the app's icon: a calendar page for a new event, a pencil for a new note.
  event: ['#d6ddc4', { worn: [{ where: 'body', kids: [['rect', { x: 62, y: 62, width: 32, height: 30, rx: 4, fill: '#fffaf0', stroke: '#6b452e', 'stroke-width': 1.6 }], P('M62.800 70v-4q0-3.200 3.200-3.200h24q3.200 0 3.200 3.200v4z', '#c65f41'), L('M78 75v12M72 81h12', '#6b452e', 3)] }] }], note: ['#e9dcb8', { hold: 'calendar' }],
};
const icon = ([bg, look], n = 192, fill = 0.84) => page(n, n, `<rect width="${n}" height="${n}" fill="${bg}"/><circle cx="${n / 2}" cy="${n * 0.56}" r="${n * 0.43}" fill="#fff" opacity=".34"/>${figure({ shadow: true, ...look }, (n * (1 - fill)) / 2, n * (0.47 - fill * 0.57), n * fill)}`);

// Wide pictures, shown when a notification is opened out.
const week = (x, y, s, upTo = 7) => [2, 3, 1, 4, 3, 5, 4].map((v, i) => `<rect x="${x + i * (s + s * 0.22)}" y="${y}" width="${s}" height="${s}" rx="${s * 0.24}" fill="${i < upTo ? HEAT[v - 1] : '#fff'}" ${i < upTo ? '' : 'opacity=".6"'}/>`).join('');
const hill = (c, y, d = 60) => `<path d="M0 ${y}q256 -${d} 512 0t512 0V512H0z" fill="${c}"/>`;
const cloud = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})" fill="#fff" opacity=".6"><ellipse cx="0" cy="0" rx="60" ry="20"/><ellipse cx="-18" cy="-14" rx="26" ry="20"/><ellipse cx="18" cy="-18" rx="30" ry="24"/></g>`;
const steamer = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-110 0h220v64q0 16-16 16H-94q-16 0-16-16z" fill="#c99f6d"/><path d="M-110 0h220v16h-220zM-110 52h220v12h-220z" fill="#ab7f4f"/><ellipse rx="110" ry="24" fill="#e6c797"/><ellipse rx="92" ry="17" fill="#b98f5e"/>${[-46, 2, 48].map(i => `<path d="M${i - 26} 2c0-22 12-32 26-32s26 10 26 32z" fill="#fdf2de" stroke="#c39a6e" stroke-width="3"/>`).join('')}<path d="M-40-52c-10-14 10-22 0-38M4-60c-10-14 10-22 0-38M46-52c-10-14 10-22 0-38" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".75"/></g>`;
const teapot = (x, y) => `<g transform="translate(${x} ${y})"><path d="M62-6c44-34 56 6 84-38" fill="none" stroke="#8f5a5e" stroke-width="18" stroke-linecap="round"/><path d="M-70-22c-56-8-56 58 4 48" fill="none" stroke="#8f5a5e" stroke-width="14"/><ellipse rx="80" ry="58" fill="#a96d70"/><ellipse cx="-26" cy="-18" rx="20" ry="12" fill="#fff" opacity=".3"/><ellipse cy="-52" rx="40" ry="10" fill="#8f5a5e"/><circle cy="-66" r="11" fill="#8f5a5e"/><path d="M150-58c-10-14 10-22 0-38" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".8"/></g>`;
const weight = (x, y) => `<g transform="translate(${x} ${y})" fill="#6b625d"><rect x="-120" y="-7" width="240" height="14" rx="7" fill="#9a918b"/><rect x="-112" y="-52" width="28" height="104" rx="10"/><rect x="-144" y="-36" width="24" height="72" rx="9"/><rect x="84" y="-52" width="28" height="104" rx="10"/><rect x="120" y="-36" width="24" height="72" rx="9"/></g>`;
const flag = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 0v-150" stroke="#8d5a3a" stroke-width="9" stroke-linecap="round"/><path d="M4-148q44-16 84 4-22 22-10 46-40-14-74 4z" fill="#b5646a"/></g>`;
const WIDE = {
  morning: ['#f3e2bd', `<circle cx="770" cy="210" r="86" fill="#fbf0cf"/><circle cx="770" cy="210" r="62" fill="#ecc987"/>${cloud(620, 120)}${cloud(900, 310, 0.8)}${hill('#d8d6b0', 380)}${hill('#bdc39a', 440, 40)}`, 210],
  checkin: ['#ecd6d0', `<rect x="560" y="96" width="390" height="120" rx="26" fill="#fff" opacity=".55"/>${week(586, 134, 42)}${hill('#d8b3ab', 410, 20)}${teapot(730, 366)}`, 170],
  study: ['#d5e0d3', `<rect x="560" y="120" width="360" height="12" rx="6" fill="#a98560"/>${[['#8a6674', 84], ['#b98479', 70], ['#7fa38d', 92], ['#d9ab85', 76], ['#6f6683', 88]].map(([c, t], i) => `<rect x="${590 + i * 44}" y="${120 - t}" width="34" height="${t}" rx="5" fill="${c}"/>`).join('')}${hill('#b7c8b4', 420, 20)}${steamer(740, 352)}`, 170],
  training: ['#ecdcc4', `${cloud(640, 110)}${cloud(880, 170, 0.8)}${hill('#d3c3a0', 400, 70)}${hill('#bfae88', 452, 20)}${weight(750, 380)}`, 170],
  step: ['#dfe3ca', `${cloud(560, 110)}<path d="M500 500c180-20 60-110 220-130s60-90 130-116" fill="none" stroke="#f6efd9" stroke-width="30" stroke-linecap="round" stroke-dasharray="2 46"/>${hill('#c5cda6', 430, 90).replace('/>', ' opacity=".55"/>')}${flag(862, 262)}`, 170],
  hello: ['#f2dfca', `${Array.from({ length: 26 }, (_, i) => `<rect x="${(i * 397) % 1000}" y="${(i * 211) % 400}" width="18" height="28" rx="6" fill="${HEAT[i % 5]}" opacity=".8" transform="rotate(${(i * 47) % 180} ${(i * 397) % 1000} ${(i * 211) % 400})"/>`).join('')}${hill('#e2c4a6', 430, 30)}`, 340],
};
const wide = (kind, [bg, scene, x]) => page(1024, 512, `<rect width="1024" height="512" fill="${bg}"/>${scene}${figure({ ...KINDS[kind][1], shadow: true }, x, 80, 345)}`);

// The small mark in the status bar: one colour, shape only.
const badge = page(96, 96, `<mask id="m"><rect x="-20" y="-20" width="140" height="140" fill="#fff"/>${[36, 64].map(x => `<ellipse cx="${x}" cy="57" rx="6.500" ry="8" fill="#000"/>`).join('')}<path d="M43 69q7 7 14 0" fill="none" stroke="#000" stroke-width="4.500" stroke-linecap="round"/></mask><g transform="translate(-4 -14) scale(1.04)"><g mask="url(#m)" fill="#fff"><path d="${BODY}"/><path d="${KNOT}" stroke="#fff" stroke-width="3"/></g></g>`);

// The app's own icon: Bao boiled down to one shape in two colours, so it stays clear at any size. cut is the colour of the lines.
const mark = cut => `<path d="M40 29C36 19 43 12 51 12s13 7 9 17zM50 25C61 25 67 31 75 38 87 48 92 58 92 69 92 85 77 90 50 90S8 85 8 69C8 58 13 48 25 38 33 31 39 25 50 25z" fill="#fff6e6"/><path d="M50 34v10M39 35q-3 7-11 10M61 35q3 7 11 10" fill="none" stroke="${cut}" stroke-width="3.600" stroke-linecap="round"/><ellipse cx="36" cy="63" rx="5" ry="6.600" fill="${cut}"/><ellipse cx="64" cy="63" rx="5" ry="6.600" fill="${cut}"/><path d="M44 70q3 4 6 .5 3 3.500 6-.5" fill="none" stroke="${cut}" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/>`;
const placed = (n, k, body) => `<g transform="scale(${n / 100}) translate(${50 - 50 * k} ${50 - 51 * k}) scale(${k})">${body}</g>`, RED = '#c65f41';
const app = (n, k) => page(n, n, `<rect width="${n}" height="${n}" fill="${RED}"/>${placed(n, k, mark(RED))}`);
const mono = page(512, 512, `<mask id="m"><rect width="512" height="512" fill="#000"/>${placed(512, 0.62, mark('#000').replace('#fff6e6', '#fff'))}</mask><rect width="512" height="512" fill="#fff" mask="url(#m)"/>`);
const jobs = { 'icon-192': [app(192, 0.84), 192, 192], 'icon-512': [app(512, 0.84), 512, 512], 'icon-maskable': [app(512, 0.64), 512, 512], 'icon-mono': [mono, 512, 512], 'notes/badge': [badge, 96, 96] };
for (const [k, v] of Object.entries(KINDS)) jobs['notes/' + k] = [icon(v), 192, 192];
for (const [k, v] of Object.entries(WIDE)) jobs['notes/wide-' + k] = [wide(k, v), 1024, 512];

// Small windows are not allowed, so everything goes on one page and is cut out of a canvas there.
const html = `<!doctype html><body><script>
const jobs = ${JSON.stringify(jobs)};
(async () => { const got = {};
  for (const [k, [s, w, h]] of Object.entries(jobs)) { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(i, 0, 0, w, h); got[k] = c.toDataURL('image/png').split(',')[1]; }
  document.body.textContent = JSON.stringify(got); })();
</script>`;
writeFileSync(join(work, 'p.html'), html);
const { stdout } = await promisify(execFile)(browser, ['--headless=new', '--disable-gpu', `--user-data-dir=${join(work, 'profile')}`, '--virtual-time-budget=20000', '--dump-dom', pathToFileURL(join(work, 'p.html')).href], { maxBuffer: 1 << 28 });
const made = JSON.parse(stdout.match(/\{"icon-192".*?\}/s)[0]);
for (const [k, v] of Object.entries(made)) { const b = Buffer.from(v, 'base64'); writeFileSync(join(out, k + '.png'), b); console.log(k, Math.round(b.length / 1024) + ' KB'); }
try { rmSync(work, { recursive: true, force: true }); } catch { /* the browser may still be closing */ }
