/** Run by test/run.mjs: the patches of the carousels to the radio mixers. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carouselPatches } from '../web/patch.ts';
import { stockOrder, toOrder } from '../web/order.ts';

test('one carousel for each radio mixer, from the right, and a patched input stays', () => {
  const radios = Array.from({ length: 10 }, () => ({ flow_a: '' }));
  assert.deepEqual(carouselPatches({ radios }).map((patch) => [patch.flow_a, patch['n']]), [['wbs-flow-carousel-1', 10], ['wbs-flow-carousel-2', 9], ['wbs-flow-carousel-3', 8], ['wbs-flow-carousel-4', 7]]);
  radios[9] = { flow_a: 'other' };
  assert.deepEqual(carouselPatches({ radios }).map((patch) => patch['n']), [9, 8, 7]);
  assert.deepEqual(carouselPatches({}), []);
});

test('stocking puts five carts and then a space', () => {
  const order = toOrder([]);
  stockOrder(order, ['a', 'b', 'c', 'd', 'e', 'f', 'g'], 0);
  assert.deepEqual(order.slice(0, 12), ['a', 'b', 'c', 'd', 'e', null, 'f', 'g', 'a', 'b', 'c', null]);
  assert.equal(order.filter((held) => held === null).length, 4);
});
