// Medicine and symptoms, tucked under the day's rating next to sleep.
import { all, get, set, newId, h, ui, settings, settle, fmt, toast, remove, today, requestRender } from '../core.js';
import { SYMPTOMS, doseId, dueMeds, symptomCounts } from '../care.js';

export const asksCare = () => !settings().nocare;
export const medsOn = date => (asksCare() ? dueMeds(all('med'), date) : []);
export const taken = (m, date) => !!get(doseId(m, date))?.on;
export const symptomsOn = date => (asksCare() && get('day:' + date)?.symptoms) || [];
const save = (date, patch) => set('day:' + date, { type: 'day', date, ...patch });
const names = l => (l.length < 3 ? l.join(' and ') : `${l.slice(0, 2).join(', ')} and ${l.length - 2} more`);
export function careButton(date) {
  const key = 'care' + date, daily = medsOn(date).filter(m => m.when !== 'needed'), got = daily.filter(m => taken(m, date)).length, s = symptomsOn(date);
  return h('button', { class: 'quiet', k: key, 'aria-expanded': String(!!ui.open[key]), onclick: () => { ui.open[key] = !ui.open[key]; requestRender(); } }, [daily.length && `Medicine ${got} of ${daily.length}`, s.length && names(s)].filter(Boolean).join(' · ') || 'Medicine or symptoms');
}
function medForm(m) {
  const k = m?.id || 'newmed', name = h('input', { k: k + 'n', required: true, maxlength: 60, 'aria-label': 'Medicine', placeholder: 'e.g. Vitamin D', value: m?.name || '' }), dose = h('input', { k: k + 'd', maxlength: 40, 'aria-label': 'How much (optional)', placeholder: 'How much', value: m?.dose || '' }), time = h('input', { k: k + 't', type: 'time', 'aria-label': 'Time (optional)', value: m?.time || '' }), when = h('select', { k: k + 'w', 'aria-label': 'How often', value: m?.when || 'daily' }, h('option', { value: 'daily' }, 'Every day'), h('option', { value: 'needed' }, 'When needed'));
  return h('form', { class: 'medform', onsubmit: e => { e.preventDefault(); if (!name.value.trim()) return; const v = { type: 'med', name: name.value.trim(), dose: dose.value.trim(), time: when.value === 'needed' ? '' : time.value, when: when.value, ...(!m && { from: ui.date <= today() ? ui.date : today() }) }; settle(name, dose, time, when); ui.medopen = ''; set(m?.id || newId('med'), v); } },
    name, h('div', { class: 'row' }, dose, when, time), h('div', { class: 'row' }, h('button', { class: 'primary' }, m ? 'Save' : 'Add'), h('button', { type: 'button', onclick: () => { settle(name, dose, time, when); ui.medopen = ''; requestRender(); } }, 'Cancel'),
      m && h('button', { type: 'button', onclick: () => { ui.medopen = ''; set(m.id, { until: today() }); toast(`${m.name} stopped. The days you took it are kept.`, () => set(m.id, { until: '' })); } }, 'Stop taking it'), m && h('button', { type: 'button', class: 'danger', onclick: () => { ui.medopen = ''; remove([m.id], `${m.name} deleted`); } }, 'Delete')));
}
export function carePanel(date) {
  if (!asksCare() || !ui.open['care' + date]) return null;
  const meds = medsOn(date), now = symptomsOn(date), mine = [...new Set([...SYMPTOMS, ...all('day').flatMap(d => d.symptoms || [])])], counts = symptomCounts(all('day'), date).slice(0, 4);
  const flip = s => save(date, { symptoms: now.includes(s) ? now.filter(x => x !== s) : [...now, s].slice(0, 30) }), other = h('input', { k: 'sym' + date, maxlength: 30, 'aria-label': 'Another symptom', placeholder: 'Something else' });
  return h('div', { class: 'care' },
    meds.length > 0 && h('ul', { class: 'list' }, meds.map(m => { if (ui.medopen === m.id) return h('li', { class: 'editing' }, medForm(m)); const b = h('input', { type: 'checkbox', k: 'med' + m.id + date, 'aria-label': `Taken: ${m.name}`, onchange: e => set(doseId(m, date), { type: 'dose', med: m.id, date, on: e.target.checked }) }); b.checked = taken(m, date);
      return h('li', { class: b.checked ? 'done' : '' }, b, h('button', { class: 'itemtext', k: 'medit' + m.id, title: 'Edit', onclick: () => { ui.medopen = m.id; requestRender(); } }, h('span', { class: 'title' }, m.name), h('span', { class: 'meta' }, [m.dose, m.when === 'needed' ? 'When needed' : m.time].filter(Boolean).join(' · ')))); })),
    ui.medopen === 'new' ? medForm() : h('button', { class: 'quiet', onclick: () => { ui.medopen = 'new'; requestRender(); } }, '+ Medicine'),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Symptoms' }, mine.slice(0, 40).map(s => h('button', { k: 'symp' + s, 'aria-pressed': String(now.includes(s)), onclick: () => flip(s) }, s))),
    h('form', { class: 'row add', onsubmit: e => { e.preventDefault(); const v = other.value.trim(); if (!v) return; const s = mine.find(x => x.toLowerCase() === v.toLowerCase()) || v[0].toUpperCase() + v.slice(1); other.value = ''; settle(other); if (!now.includes(s)) flip(s); } }, other, h('button', {}, 'Add')),
    counts.length > 0 && h('p', { class: 'meta' }, `Last 30 days: ${counts.map(c => `${c.name} ${c.n === 1 ? 'once' : `${c.n} times`}`).join(', ')}. Latest ${fmt(counts.map(c => c.last).sort().at(-1), { day: 'numeric', month: 'short' })}.`));
}
