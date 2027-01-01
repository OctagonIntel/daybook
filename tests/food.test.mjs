import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, portions, foodKey } from '../public/js/modules/food-text.js';

test('ingredient lines are read as an amount and a food', () => {
  const read = s => { const p = parse(s); return [p.qty, p.unit, p.name]; };
  assert.deepEqual(read('2 eggs'), [2, '', 'eggs']);
  assert.deepEqual(read('200 g beef'), [200, 'g', 'beef']);
  assert.deepEqual(read('200g beef'), [200, 'g', 'beef']);
  assert.deepEqual(read('1,5 l milk'), [1.5, 'l', 'milk']);
  assert.deepEqual(read('2 cans of beans'), [2, '', 'beans']);
  assert.deepEqual(read('3 x yoghurt'), [3, '', 'yoghurt']);
  assert.deepEqual(read('3x yoghurt'), [3, '', 'yoghurt']);
  assert.deepEqual(read('Beans x3'), [3, '', 'Beans']);
  assert.deepEqual(read('½ onion'), [0.5, '', 'onion']);
  assert.deepEqual(read('Olive oil'), [1, '', 'Olive oil']);
  assert.deepEqual(read('2 lemons'), [2, '', 'lemons']);
});
test('singular and plural are one food', () => {
  for (const [a, b] of [['Eggs', 'egg'], ['Tomatoes', 'tomato'], ['Berries', 'berry'], ['Cookies', 'cookie'], ['Hummus', 'hummus'], ['Watercress', 'watercress']]) assert.equal(foodKey(a), foodKey(b));
  assert.notEqual(foodKey('rice'), foodKey('ricotta'));
});
test('weights become portions', () => {
  assert.equal(portions(parse('200 g beef'), '100 g'), 2);
  assert.equal(portions(parse('1 kg rice'), '75 g'), 13.33);
  assert.equal(portions(parse('200 g beef'), 'steak'), 1);
  assert.equal(portions(parse('500 ml milk'), '100 g'), 1);
  assert.equal(portions(parse('3 eggs'), ''), 3);
});
