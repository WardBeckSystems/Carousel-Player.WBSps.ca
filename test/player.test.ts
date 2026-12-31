/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The tests of the rotation in web/player.ts: blank spaces, the preload of the two decks, and what the user does while
 * the carts load. The shell of the XTM (Ward-Beck XTM console), the audio and the storage of the browser are replaced
 * here, so Node alone runs it.
 *
 *     node test/player.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import type { Player, Side } from '../web/player.ts';

const substitutes: Record<string, string> = {
  'sample-library': 'export const isSample = () => false, onSamples = () => {}, sampleFile = async () => null, sampleList = () => [], sampleName = () => "";',
  'tab-uplink': 'export class TabUplink { sync() {} }',
  'tap-base': 'export const tapBase = () => "";',
  decoded: 'export const decodeCart = (identifier) => globalThis.decodeSubstitute(identifier);',
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    const name = specifier.split('/').pop()!;
    if (substitutes[name]) return { url: `substitute:${name}`, shortCircuit: true };
    return nextResolve(['./store', './order', './labels', './keep'].includes(specifier) ? `${specifier}.ts` : specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('substitute:')) return { format: 'module', source: substitutes[url.slice('substitute:'.length)]!, shortCircuit: true };
    // the player has a parameter property, which Node does not strip
    if (url.endsWith('/web/player.ts')) return { format: 'module', source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'), { mode: 'transform' }), shortCircuit: true };
    return nextLoad(url, context);
  },
});

const stored = new Map<string, string>();
const carts = ['one', 'two', 'three', 'four'].map((identifier) => ({ identifier, name: identifier, file: new Blob() }));
const answered = (result: unknown) => {
  const request: { result: unknown; onsuccess?: () => void } = { result };
  queueMicrotask(() => request.onsuccess?.());
  return request;
};
const node = () => ({
  gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} },
  connect: (next: unknown) => next, disconnect() {}, start() {}, stop() {},
});
/** The decodes that wait, by cart: a test lets each one through, or makes it fail. */
let waiting: { identifier: string; succeed: () => void; fail: () => void }[] = [];
Object.assign(globalThis, {
  localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) },
  indexedDB: { open: () => answered({ transaction: () => ({ objectStore: () => ({ getAll: () => answered([...carts]) }) }) }) },
  setInterval: () => 0,
  fetch: async () => ({ ok: false }),
  AudioContext: class {
    currentTime = 0;
    destination = {};
    resume = async () => {};
    createGain = node;
    createBufferSource = node;
    createAnalyser = node;
    createMediaStreamDestination = () => ({ stream: {} });
  },
  decodeSubstitute: (identifier: string) => new Promise((resolve, reject) => {
    waiting.push({ identifier, succeed: () => resolve({ duration: 100 }), fail: () => reject(new Error('no sound')) });
  }),
});
const { Player: CarouselPlayer, moveCart } = await import('../web/player.ts');

const settle = () => new Promise((resolve) => setImmediate(resolve));
/** Lets the decodes through, until none waits. */
async function decodeAll(): Promise<void> {
  for (await settle(); waiting.length; await settle()) waiting.splice(0).forEach((decode) => decode.succeed());
}
/** A carousel with these carts from slot 1; '' is a blank space. */
async function carousel(order: string[]): Promise<Player> {
  stored.clear();
  waiting = [];
  stored.set('xtm.carousel.order.v2.1', JSON.stringify(order));
  const player = new CarouselPlayer(1, () => {});
  await settle();
  return player;
}
const deck = (player: Player, side: Side) => `${player.decks[side].identifier}${player.decks[side].source ? ' plays' : ''}`;
const decks = (player: Player) => [deck(player, 'a'), deck(player, 'b')];
/** What the timer of the player does. */
const watch = (player: Player) => (player as unknown as { watch(): Promise<void> }).watch();
/** The cart on a deck comes to its end. */
const end = (player: Player, side: Side) => (player.decks[side].source as unknown as { onended(): void }).onended();

test('START loads two carts; a blank space has no cross fade, and the two carts after it load before the first plays', async () => {
  const player = await carousel(['one', '', 'three', 'four']);
  void player.roll();
  await decodeAll();
  assert.deepEqual(decks(player), ['one plays', 'three']);
  end(player, 'a');
  await decodeAll();
  assert.deepEqual(decks(player), ['four', 'three plays']);
});
test('STOP and START while the first cart loads: the new START plays', async () => {
  const player = await carousel(['one', 'two']);
  void player.roll();
  player.stop();
  void player.roll();
  await decodeAll();
  assert.equal(player.running, true);
  assert.deepEqual(decks(player), ['one plays', 'two']);
});
test('STOP and START while the second cart loads: the new START plays the cart at the gate', async () => {
  const player = await carousel(['one', 'two']);
  void player.roll();
  await settle();
  waiting.shift()!.succeed();
  await settle();
  player.stop();
  void player.roll();
  await decodeAll();
  assert.deepEqual(decks(player), ['one plays', 'two']);
});
for (const [name, loaded] of [['first', 0], ['second', 1]] as const) {
  test(`UNLOAD of the first cart while the ${name} cart loads: the rotation goes on with the next`, async () => {
    const player = await carousel(['one', 'two', 'three']);
    void player.roll();
    await settle();
    for (let count = 0; count < loaded; count++) { waiting.shift()!.succeed(); await settle(); }
    player.unload('a');
    await decodeAll();
    assert.equal(player.running, true);
    void watch(player);
    await decodeAll();
    assert.equal(player.decks.a.source ? player.decks.a.identifier : player.decks.b.identifier, 'two');
  });
}
test('a first cart that does not decode stops the rotation', async () => {
  const player = await carousel(['one', 'two']);
  void player.roll();
  await settle();
  waiting.shift()!.fail();
  await settle();
  assert.equal(player.running, false);
  assert.equal(player.message, 'CANNOT PLAY one');
});
test('START while the user plays a deck puts the next cart on the other deck', async () => {
  const player = await carousel(['one', 'two']);
  void player.load('a');
  await decodeAll();
  player.start('a');
  void player.roll();
  await decodeAll();
  assert.deepEqual(decks(player), ['one plays', 'two']);
});
test('a cart that the user loaded on the other deck stays when the carousels are drawn again', async () => {
  const player = await carousel(['one', 'two', 'three']);
  void player.roll();
  await decodeAll();
  player.unload('b');
  player.turn = 2;
  void player.load('b');
  await decodeAll();
  player.refresh();
  await decodeAll();
  assert.deepEqual(decks(player), ['one plays', 'three']);
});

/** A rotation in which the user has put 'four' on deck B by hand, while 'one' plays on deck A. */
async function handLoaded(): Promise<Player> {
  const player = await carousel(['one', 'two', 'three', 'four']);
  void player.roll();
  await decodeAll();
  player.unload('b');
  player.turn = 3;
  void player.load('b');
  await decodeAll();
  assert.deepEqual(decks(player), ['one plays', 'four']);
  return player;
}
test('a move while the rotation runs leaves the cart that the user loaded on the other deck', async () => {
  const player = await handLoaded();
  assert.equal(moveCart({ carousel: 1, slot: 2 }, { carousel: 1, slot: 1 }), true);
  await decodeAll();
  assert.deepEqual(decks(player), ['one plays', 'four']);
});
test('a cart put in a slot while the rotation runs leaves the cart that the user loaded on the other deck', async () => {
  const player = await handLoaded();
  player.put('two');
  await decodeAll();
  assert.equal(player.carts[4]?.identifier, 'two');
  assert.deepEqual(decks(player), ['one plays', 'four']);
});
test('a move into the blank space ahead puts that cart on the deck that the rotation loaded', async () => {
  const player = await carousel(['one', '', 'three', 'four']);
  void player.roll();
  await decodeAll();
  assert.deepEqual(decks(player), ['one plays', 'three']);
  assert.equal(moveCart({ carousel: 1, slot: 3 }, { carousel: 1, slot: 1 }), true);
  await decodeAll();
  assert.deepEqual(decks(player), ['one plays', 'four']);
});
