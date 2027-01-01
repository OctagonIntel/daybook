import test from 'node:test';
import assert from 'node:assert/strict';
import { learn, recall, swap } from '../public/js/modules/memory-read.js';
import { avoided, fill, rank } from '../public/js/modules/meal-plan.js';
import { STARTERS } from '../public/js/modules/starters.js';
import { findAll, pieces } from '../public/js/find-all.js';
import { read } from '../public/js/talk.js';

const now = '2027-01-01', kinds = t => learn(t, now).map(f => `${f.kind}:${f.value}`);
test('clear statements about you are kept, in your own words', () => {
  for (const [said, want] of [['I love Mangoes', ['like:Mangoes']], ['I’m vegetarian', ['avoid:vegetarian']], ['I’m allergic to nuts and shellfish', ['avoid:nuts', 'avoid:shellfish']], ['my sister is called mina', ['person:Mina']], ['call me Sam', ['name:Sam']], ['my birthday is 4 March', ['birthday:03-04']], ['remember that the key is under the mat', ['fact:the key is under the mat']], ['I can’t stand olives', ['dislike:olives']]]) assert.deepEqual(kinds(said), want, said);
});
test('passing remarks, moods and questions are not kept', () => {
  for (const t of ['I like it', 'I love you', 'I hate my life', 'I hate myself', 'my mum is angry', 'my sister is sick', 'I don’t eat much today', 'do I like cats?', 'call me back tomorrow', 'remember to buy milk', 'I want to die', 'today was good', '']) assert.deepEqual(kinds(t), [], t);
  assert.equal(read('remember to buy stamps tomorrow', { now }).do, 'plan');
});
test('asking what he knows, and forgetting', () => {
  assert.equal(recall('What do you know about me?').do, 'know');
  assert.deepEqual(recall('forget mushrooms'), { do: 'forget', text: 'mushrooms' });
  assert.equal(recall('forget everything').do, 'forgetall');
  for (const t of ['forget it', 'who are you', 'what’s next?', 'buy milk']) assert.equal(recall(t), null, t);
});
test('a taught word only replaces a whole message', () => {
  const taught = [{ who: 'busy', value: 'what’s on tomorrow?' }];
  assert.equal(swap('Busy!', taught), 'what’s on tomorrow?');
  assert.equal(swap('busy day, I want to die', taught), 'busy day, I want to die');
});
test('what you don’t eat stays out of plans', () => {
  const out = word => STARTERS.filter(s => avoided(s, [word])).map(s => s.title);
  for (const [word, yes, no] of [['vegetarian', 'Tuna pasta', 'Lentil soup'], ['vegan', 'Eggs on toast', 'Chickpea curry'], ['nuts', 'Apple and peanut butter', 'Chickpea curry'], ['dairy', 'Halloumi wraps', 'Chickpea curry'], ['eggs', 'Omelette and salad', 'Lentil soup'], ['mushrooms', 'Mushroom risotto', 'Lentil soup']]) { assert.ok(out(word).includes(yes), word); assert.ok(!out(word).includes(no), `${word}: ${no}`); }
  assert.equal(avoided({ title: 'Cake', ingredients: 'walnuts' }, ['nuts']), 'nuts');
  assert.equal(avoided({ title: 'Cake', ingredients: 'nutmeg\ncoconut' }, ['nuts']), '');
});
test('the week is filled from what is home, without repeats', () => {
  const pool = [{ title: 'A', ingredients: 'egg' }, { title: 'B', ingredients: 'rice\nbeans' }, { title: 'C', ingredients: 'fish\nchips' }];
  // One egg at home: once A is chosen, a second egg meal would have to be bought.
  const fit = (chosen, list) => list.map(m => m.ingredients.split('\n').filter(x => !(['egg', 'rice'].includes(x) && !chosen.some(c => c.ingredients.includes(x)))));
  const week = fill([{ date: now }, { date: '2027-01-02' }, { date: '2027-01-03' }, { date: '2027-01-04' }], pool, fit);
  assert.deepEqual(week.map(s => s.pick?.title), ['A', 'B', 'C', undefined]);
  assert.deepEqual(week[1].need, ['beans']);
  assert.ok(!rank(pool, fit([], pool), { date: now, used: ['a'] }).some(x => x.m.title === 'A'));
});
test('search finds every word, accents or not, and marks it', () => {
  const docs = [{ title: 'Café with Zoë', date: '2026-01-01' }, { title: 'Dentist', text: 'near the cafe', date: '2026-05-01' }];
  assert.deepEqual(findAll('cafe', docs).map(d => d.title), ['Café with Zoë', 'Dentist']);
  assert.equal(findAll('cafe zoe', docs).length, 1);
  assert.equal(findAll('x(', docs).length, 0);
  assert.equal(pieces('Café with Zoë', 'zoe').find(p => p.hit).text, 'Zoë');
});
