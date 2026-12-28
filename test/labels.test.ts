/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The tests of web/labels.ts: the name, alias and colour of a cart.
 *
 *     node test/labels.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeLabel, labelled, shownName } from '../web/labels.ts';

const cart = { identifier: 'file-one', name: 'news_bed_v3' };

test('an alias shows in place of the name, and an empty alias shows the name again', () => {
  const labels = changeLabel({}, 'file-one', { alias: ' NEWS BED ' });
  assert.equal(shownName(labelled(cart, labels)), 'NEWS BED');
  assert.equal(shownName(labelled(cart, changeLabel(labels, 'file-one', { alias: '' }))), 'news_bed_v3');
});
test('a new name replaces the file name; emptied, the file name comes back', () => {
  const labels = changeLabel({}, 'file-one', { name: 'Evening news', colour: '#e8432e' });
  assert.equal(labelled(cart, labels).name, 'Evening news');
  assert.equal(labelled(cart, labels).colour, '#e8432e');
  assert.equal(labelled(cart, changeLabel(labels, 'file-one', { name: '  ' })).name, 'news_bed_v3');
});
test('a change keeps the other fields; a label with nothing left is removed', () => {
  const labels = changeLabel(changeLabel({}, 'file-one', { alias: 'BED' }), 'file-one', { colour: '#4a8fe0' });
  assert.deepEqual(labels, { 'file-one': { alias: 'BED', colour: '#4a8fe0' } });
  assert.deepEqual(changeLabel(labels, 'file-one', { alias: '', colour: '' }), {});
});
test('the label of one file leaves the others, and the file keeps its identifier', () => {
  const labels = changeLabel({ 'file-two': { alias: 'TWO' } }, 'file-one', { alias: 'ONE' });
  assert.equal(labels['file-two']!.alias, 'TWO');
  assert.equal(labelled(cart, labels).identifier, 'file-one');
});
test('a stored colour that is not a hexadecimal colour is not used', () => {
  assert.equal(labelled(cart, { 'file-one': { colour: 'red" onload="x' } }).colour, undefined);
  assert.equal(labelled(cart, { 'file-one': { colour: '#e8d9a0' } }).colour, '#e8d9a0');
});
