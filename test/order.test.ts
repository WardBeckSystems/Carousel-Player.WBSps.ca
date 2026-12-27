/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The tests of web/order.ts: the play order with its blank spaces, the moves and the first format carried over.
 *
 *     node test/order.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SLOTS, blankInPlaylists, carryOver, followsDirectly, freeSlot, occupiedAfter, occupiedFrom, swapPlaces, toOrder, type Order } from '../web/order.ts';

/** A play order with carts in these slots only (slot from 0 → name). */
const orderWith = (carts: Record<number, string>): Order => toOrder(Array.from({ length: SLOTS }, (_, slot) => carts[slot] ?? null));

test('a packed list of the first format keeps its places and gets blank spaces at the end', () => {
  const order = toOrder(['first', 'second']);
  assert.equal(order.length, SLOTS);
  assert.deepEqual(order.slice(0, 3), ['first', 'second', null]);
  assert.deepEqual(toOrder(undefined), Array(SLOTS).fill(null));
});
test('blank spaces stay when an order is stored and read again', () => {
  const order = orderWith({ 0: 'first', 5: 'second' });
  assert.deepEqual(toOrder(JSON.parse(JSON.stringify(order))), order);
});
test('saved playlists of the first format carry over as playlists of one carousel', () => {
  assert.deepEqual(carryOver({ NIGHT: ['first'] }), { NIGHT: { order: toOrder(['first']) } });
});
test('the carts follow each other to a blank space, then the next cart is past all the blanks', () => {
  const order = orderWith({ 0: 'first', 1: 'second', 5: 'third' });
  assert.equal(followsDirectly(order, 0), true);
  assert.equal(followsDirectly(order, 1), false);
  assert.equal(occupiedAfter(order, 1), 5);
  assert.equal(occupiedAfter(order, 5), 0);
  assert.equal(occupiedFrom(order, 5), 5);
  assert.equal(followsDirectly(orderWith({ 0: 'first', [SLOTS - 1]: 'last' }), SLOTS - 1), true);
});
test('one cart follows itself; an empty carousel has no next cart', () => {
  assert.equal(occupiedAfter(orderWith({ 3: 'only' }), 3), 3);
  assert.equal(occupiedFrom(orderWith({}), 0), null);
});
test('a new cart goes after the last one, then into the first blank space, then nowhere', () => {
  assert.equal(freeSlot(orderWith({ 0: 'first', 4: 'second' })), 5);
  assert.equal(freeSlot(orderWith({ 0: 'first', [SLOTS - 1]: 'last' })), 1);
  assert.equal(freeSlot(toOrder(Array(SLOTS).fill('cart'))), null);
});
test('a move to a blank slot of another carousel leaves a blank space', () => {
  const orders = { 1: orderWith({ 0: 'first', 1: 'second' }), 2: orderWith({}) };
  assert.equal(swapPlaces(orders, { carousel: 1, slot: 0 }, { carousel: 2, slot: 7 }), true);
  assert.deepEqual(orders[1], orderWith({ 1: 'second' }));
  assert.deepEqual(orders[2], orderWith({ 7: 'first' }));
});
test('a move to a slot with a cart swaps the two and moves no other cart', () => {
  const orders = { 1: orderWith({ 0: 'first', 1: 'second', 3: 'third' }) };
  assert.equal(swapPlaces(orders, { carousel: 1, slot: 0 }, { carousel: 1, slot: 3 }), true);
  assert.deepEqual(orders[1], orderWith({ 0: 'third', 1: 'second', 3: 'first' }));
});
test('nothing moves from a blank slot, to its own slot, or outside the drum', () => {
  const orders = { 1: orderWith({ 0: 'first' }) };
  assert.equal(swapPlaces(orders, { carousel: 1, slot: 1 }, { carousel: 1, slot: 2 }), false);
  assert.equal(swapPlaces(orders, { carousel: 1, slot: 0 }, { carousel: 1, slot: 0 }), false);
  assert.equal(swapPlaces(orders, { carousel: 1, slot: 0 }, { carousel: 1, slot: -1 }), false);
  assert.equal(swapPlaces(orders, { carousel: 1, slot: 0 }, { carousel: 1, slot: SLOTS }), false);
  assert.deepEqual(orders[1], orderWith({ 0: 'first' }));
});
test('a deleted file leaves blank spaces in each saved playlist', () => {
  const playlists = { NIGHT: { orders: [orderWith({ 0: 'gone', 1: 'kept' })] }, OLD: { order: orderWith({ 2: 'gone' }) } };
  assert.deepEqual(blankInPlaylists(playlists, 'gone'), { NIGHT: { orders: [orderWith({ 1: 'kept' })] }, OLD: { order: orderWith({}) } });
});
