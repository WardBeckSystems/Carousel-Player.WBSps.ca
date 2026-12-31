/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Tests the large label of a cart (web/big-label.ts) and the drag of a cart (web/drag.ts) in headless Chrome, with the
 * input of the browser itself and not with events that a script makes. Also while the drum turns under a mouse that stands still.
 *
 *     node Carousel-Player.WBSps.ca/test/page.test.mjs      in a checkout of the XTM (Ward-Beck XTM console)
 *
 * The CAROUSEL view alone is on the page: Vite, the build tool of the XTM, serves its source on a free port of this
 * computer. Its carts are short tones made here. That server is also the stand-in for the Audio Tap: it answers each call
 * of /api with 404. The port of a real Tap (8467) is blocked under every host name before the first page loads, because
 * a page of the XTM calls it by itself; the first test proves the block.
 */
import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const module = resolve(dirname(fileURLToPath(import.meta.url)), '..'), shell = resolve(module, '..');
const { startChrome } = await import(pathToFileURL(join(shell, 'tools', 'check-looks.mjs')).href);
const { createServer: createVite } = await import(pathToFileURL(join(shell, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href);
const sleep = (milliseconds) => new Promise((wake) => setTimeout(wake, milliseconds));

const PAGE = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/xtm.css"><style>
    body { margin: 0; overflow: hidden; } #stage { height: 900px; } #stage .cr-bay { display: flex; height: 100%; } #stage .ir-slot { flex: 0 0 390px; height: 100%; } #stage .cr-mod { height: 100%; }
  </style><div id="stage"></div>
  <script type="module">import { CarouselView } from ${JSON.stringify(`/${basename(module)}/web/index.ts`)}; new CarouselView(document.getElementById('stage')).build(); window.built = true;</script>`;
/** The port of an Audio Tap: one can run on this computer with live sound. */
const TAP_PORT = 8467;
const HEADERS = { 'content-type': 'text/html', 'content-security-policy': "default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'" };

/** Fills the slots of the four carousels before the page loads: 24 carts in carousels 1 and 2, none in 3 and 4. */
const FILL = `(async () => {
  const rate = 8000, seconds = 2, sound = new DataView(new ArrayBuffer(44 + rate * seconds * 2));
  const text = (at, letters) => [...letters].forEach((letter, position) => sound.setUint8(at + position, letter.charCodeAt(0)));
  text(0, 'RIFF'); sound.setUint32(4, 36 + rate * seconds * 2, true); text(8, 'WAVEfmt '); sound.setUint32(16, 16, true); sound.setUint16(20, 1, true); sound.setUint16(22, 1, true);
  sound.setUint32(24, rate, true); sound.setUint32(28, rate * 2, true); sound.setUint16(32, 2, true); sound.setUint16(34, 16, true); text(36, 'data'); sound.setUint32(40, rate * seconds * 2, true);
  for (let frame = 0; frame < rate * seconds; frame++) sound.setInt16(44 + frame * 2, 3000 * Math.sin(frame / 3), true);
  localStorage.setItem('xtm.tap', location.origin);
  localStorage.setItem('xtm.samples', location.origin + '/no-samples/');
  await new Promise((done) => { const request = indexedDB.open('wbs-carousel', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('carts', { keyPath: 'identifier' });
    request.onsuccess = () => { const change = request.result.transaction('carts', 'readwrite');
      for (let cart = 1; cart <= 48; cart++) change.objectStore('carts').put({ identifier: 'cart-' + cart, name: 'CART ' + cart, file: new Blob([sound.buffer]) });
      change.oncomplete = () => { request.result.close(); done(); }; }; });
  for (let carousel = 1; carousel <= 4; carousel++) {
    localStorage.setItem('xtm.carousel.order.v2.' + carousel, JSON.stringify(Array.from({ length: 24 }, (_, slot) => (carousel < 3 ? 'cart-' + ((carousel - 1) * 24 + slot + 1) : null))));
    localStorage.setItem('xtm.carousel.stocked.v2.' + carousel, '1');
    localStorage.setItem('xtm.carousel.crossfade.v1.' + carousel, '0');
  }
})()`;

let vite, server, chrome, send, cache;
const errors = [], tapCalls = [];

/** Gives the value of an expression in the page. */
async function read(expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}
/** Waits until the expression is true, and says what did not come. */
async function until(expression, what, milliseconds = 10000) {
  for (const end = Date.now() + milliseconds; Date.now() < end; await sleep(30)) if (await read(expression)) return;
  assert.fail(`did not come: ${what}`);
}
const mouse = (type, { left, top }, more = {}) => send('Input.dispatchMouseEvent', { type, x: left, y: top, pointerType: 'mouse', ...more });
const HELD = { button: 'left', buttons: 1, clickCount: 1 };
const click = async (place) => { await mouse('mouseMoved', place); await mouse('mousePressed', place, HELD); await mouse('mouseReleased', place, { button: 'left', clickCount: 1 }); };
const finger = (type, place) => send('Input.dispatchTouchEvent', { type, touchPoints: place ? [{ x: place.left, y: place.top }] : [] });
/** The middle of an element on the screen. */
const middleOf = (selector) => read(`(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { left: box.left + box.width / 2, top: box.top + box.height / 2 }; })()`);
const cartAt = (place) => middleOf(`.cr-slot[data-cr-place="${place}"] .cr-tray`);
/** A place of the page with no cart: the foot of the module. */
const away = () => middleOf('.cr-mod .wbs-mod-does');
/** The title of the open label, or null. */
const label = () => read(`document.querySelector('.cr-big-title')?.textContent ?? null`);
const labelIs = (name, milliseconds) => until(`document.querySelector('.cr-big-title')?.textContent === ${JSON.stringify(name)}`, `the label of ${name}`, milliseconds);
const labelGone = () => until(`!document.querySelector('.cr-big')`, 'the label closed');
/** The name on the cart of a slot of a drum. */
const onDrum = (place) => read(`document.querySelector('.cr-slot[data-cr-place="${place}"]').getAttribute('data-cr-filled')`);
const underMouse = ({ left, top }) => `document.elementFromPoint(${left}, ${top})?.closest('.cr-slot')?.getAttribute('data-cr-filled')`;
/** How far the drum of carousel 1 is turned now, in slots. */
const TURN = `Number(document.querySelector('.cr-rotor').style.transform.match(/-?[\\d.]+/)[0]) / 15`;

/** Loads the page, and waits until its drums stand still. */
async function load() {
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/carousel-test` });
  await until(`window.built && document.querySelectorAll('.cr-slot[data-cr-filled]').length > 0`, 'the carousels', 60000);
  await until(`${TURN} === 0 && document.querySelector('.cr-rotor').getAnimations().length === 0`, 'the drum came home');
}

before(async () => {
  cache = mkdtempSync(join(tmpdir(), 'carousel-page-'));
  vite = await createVite({ root: shell, configFile: false, logLevel: 'error', cacheDir: cache, appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
  server = createServer((request, answer) => {
    if (request.url === '/carousel-test') answer.writeHead(200, HEADERS).end(PAGE);
    else if (request.url === '/empty') answer.writeHead(200, HEADERS).end('');
    else if (request.url.startsWith('/api/')) { tapCalls.push(request.url); answer.writeHead(404).end(); }
    else vite.middlewares(request, answer, () => answer.writeHead(404).end());
  });
  await new Promise((listening) => server.listen(0, '127.0.0.1', listening));
  chrome = await startChrome();
});
after(async () => {
  await chrome?.close();
  server?.close();
  await vite?.close();
  if (cache) rmSync(cache, { recursive: true, force: true });
});
/** The storage and the one page of a test. Why one for each: a page that still plays, or its storage, would hold up the next. */
let browserContextId;
beforeEach(async () => {
  ({ browserContextId } = await chrome.send('Target.createBrowserContext'));
  const { targetId } = await chrome.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await chrome.send('Target.attachToTarget', { targetId, flatten: true });
  send = (method, parameters) => chrome.send(method, parameters, sessionId);
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: [`*:${TAP_PORT}/*`] });
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/empty` });
  await until(`location.pathname === '/empty' && document.readyState === 'complete'`, 'the empty page');
  await read(FILL);
  await load();
});
afterEach(() => chrome.send('Target.disposeBrowserContext', { browserContextId }));

test('the page cannot call a Tap of this computer, and calls the stand-in', async () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]', hostname()]) {
    const reached = await read(`fetch('http://${host}:${TAP_PORT}/api/version', { mode: 'no-cors' }).then(() => true, () => false)`);
    assert.equal(reached, false, `${host} is blocked`);
  }
  await click(await middleOf('[data-cr="start"]'));
  for (const end = Date.now() + 5000; !tapCalls.includes('/api/ingest/carousel-1') && Date.now() < end;) await sleep(50);
  assert.ok(tapCalls.includes('/api/ingest/carousel-1'), 'the player asked the stand-in');
});

test('a mouse that rests on a cart opens its label; it stays on the label and closes away from it', async () => {
  const cart = await cartAt('1:0');
  await mouse('mouseMoved', cart);
  await labelIs('CART 1');
  await mouse('mouseMoved', await middleOf('.cr-big-title'));
  await sleep(600);
  assert.equal(await label(), 'CART 1', 'the label stays while the mouse is on it');
  await mouse('mouseMoved', await away());
  await labelGone();
  // a mouse that only goes over a cart opens nothing
  await mouse('mouseMoved', cart);
  await sleep(50);
  await mouse('mouseMoved', await away());
  await sleep(400);
  assert.equal(await label(), null);
});

test('an alias and a colour show on the drum, and are there after the page loads again', async () => {
  await mouse('mouseMoved', await cartAt('1:2'));
  await labelIs('CART 3');
  await click(await middleOf('[data-cr-big="alias"]'));
  await send('Input.insertText', { text: 'JINGLE' });
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await labelGone();
  assert.equal(await onDrum('1:2'), 'JINGLE');
  await mouse('mouseMoved', await away());
  await mouse('mouseMoved', await cartAt('1:2'));
  await labelIs('JINGLE');
  const swatch = '.cr-swatch:nth-of-type(3)', colour = await read(`document.querySelector('${swatch}').dataset.crColour`);
  await click(await middleOf(swatch));
  assert.equal(await read(`document.querySelector('${swatch}').getAttribute('aria-pressed')`), 'true');
  // Escape drops what is typed and not yet kept
  await click(await middleOf('[data-cr-big="name"]'));
  await send('Input.insertText', { text: 'NOT KEPT' });
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await labelGone();
  await load();
  assert.equal(await onDrum('1:2'), 'JINGLE');
  assert.equal(await read(`document.querySelector('.cr-slot[data-cr-place="1:2"] rect[fill="${colour}"]') !== null`), true, `the cart is ${colour}`);
  assert.deepEqual(await read(`JSON.parse(localStorage.getItem('xtm.carousel.labels.v1'))`), { 'cart-3': { alias: 'JINGLE', colour } });
});

test('a finger that holds a cart opens its label; a finger that moves drags the cart', async () => {
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  try {
    const from = await cartAt('1:0'), to = await cartAt('3:0');
    await finger('touchStart', from);
    await sleep(200);
    assert.equal(await label(), null, 'not before the hold');
    await labelIs('CART 1');
    await finger('touchEnd');
    assert.equal(await label(), 'CART 1', 'the label stays when the finger leaves');
    await finger('touchStart', await away());
    await finger('touchEnd');
    await labelGone();
    await finger('touchStart', from);
    await finger('touchMove', { left: from.left + 20, top: from.top });
    await finger('touchMove', to);
    assert.equal(await read(`document.querySelector('.cr-ghost')?.textContent`), 'CART 1');
    await sleep(600);
    assert.equal(await label(), null, 'a drag opens no label');
    await finger('touchEnd');
    await until(`document.querySelector('.cr-slot[data-cr-place="3:0"]').getAttribute('data-cr-filled') === 'CART 1'`, 'the cart in carousel 3');
    assert.equal(await onDrum('1:0'), null);
  } finally { await send('Emulation.setTouchEmulationEnabled', { enabled: false }); }
});

test('the mouse drags a cart to another carousel, and the page keeps it', async () => {
  const from = await cartAt('1:1'), to = await cartAt('3:5');
  await mouse('mouseMoved', from);
  await mouse('mousePressed', from, HELD);
  await mouse('mouseMoved', { left: from.left + 3, top: from.top }, { buttons: 1 });
  assert.equal(await read(`document.querySelector('.cr-ghost') === null`), true, 'a short move is no drag');
  await mouse('mouseMoved', { left: from.left + 30, top: from.top }, { buttons: 1 });
  await mouse('mouseMoved', to, { buttons: 1 });
  assert.equal(await read(`document.querySelector('.cr-drop')?.getAttribute('data-cr-place')`), '3:5');
  await mouse('mouseReleased', to, { button: 'left', clickCount: 1 });
  assert.equal(await read(`document.querySelector('.cr-ghost, .cr-drop') === null`), true, 'the drag leaves nothing on the page');
  assert.deepEqual([await onDrum('1:1'), await onDrum('3:5')], [null, 'CART 2']);
  await load();
  assert.deepEqual([await onDrum('1:1'), await onDrum('3:5')], [null, 'CART 2']);
  // let go beside the drums: nothing moves
  const third = await cartAt('1:2');
  await mouse('mousePressed', third, HELD);
  await mouse('mouseMoved', await away(), { buttons: 1 });
  await mouse('mouseReleased', await away(), { button: 'left', clickCount: 1 });
  assert.equal(await onDrum('1:2'), 'CART 3');
});

test('the drum turns under a mouse that stands still: the label is that of the cart under it', async () => {
  await click(await middleOf('[data-cr="start"]'));
  const cart = await cartAt('1:20');
  await mouse('mouseMoved', cart);
  await labelIs('CART 21');
  const turn = await read(TURN);
  await until(`${TURN} > ${turn} && document.querySelector('.cr-rotor').getAnimations().length === 0`, 'the next cart plays');
  await until(`document.querySelector('.cr-big-title') && document.querySelector('.cr-big-title').textContent === ${underMouse(cart)}`, 'the label of the cart under the mouse', 1500);
  assert.notEqual(await label(), 'CART 21');
});

test('the drum turns while the user types in a label: that label stays and is of the same cart', async () => {
  await click(await middleOf('[data-cr="start"]'));
  const cart = await cartAt('1:20');
  await mouse('mouseMoved', cart);
  await labelIs('CART 21');
  await read(`document.querySelector('[data-cr-big="alias"]').focus()`);
  await send('Input.insertText', { text: 'LATE' });
  const turn = await read(TURN);
  await until(`${TURN} > ${turn} && document.querySelector('.cr-rotor').getAnimations().length === 0`, 'the next cart plays');
  await sleep(500);
  assert.equal(await label(), 'CART 21');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  assert.equal(await onDrum('1:20'), 'LATE');
});

test('the drum turns during a drag: the cart that was pressed moves, to the slot where it is let go', async () => {
  const from = await cartAt('1:20');
  await click(await middleOf('[data-cr="start"]'));
  await mouse('mouseMoved', from);
  await mouse('mousePressed', from, HELD);
  await mouse('mouseMoved', { left: from.left + 10, top: from.top }, { buttons: 1 });
  const turn = await read(TURN);
  await until(`${TURN} > ${turn} && document.querySelector('.cr-rotor').getAnimations().length === 0`, 'the next cart plays');
  assert.notEqual(await read(underMouse(from)), 'CART 21', 'another cart is under the mouse now');
  const to = await cartAt('4:3');
  await mouse('mouseMoved', to, { buttons: 1 });
  await mouse('mouseReleased', to, { button: 'left', clickCount: 1 });
  assert.deepEqual([await onDrum('1:20'), await onDrum('4:3')], [null, 'CART 21']);
});

test('no script of the page failed', () => assert.deepEqual(errors, []));
