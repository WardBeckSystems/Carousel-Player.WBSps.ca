/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Tests KEEP (web/keep.ts) in headless Chrome: a sound that is only in this browser goes to the Audio Tap, and deleting
 * every copy of this browser then loses nothing (WardBeckSystems/WBSps.ca-Site-building-tools#141).
 *
 *     node Carousel-Player.WBSps.ca/test/keep.test.mjs      in a checkout of the XTM (Ward-Beck XTM console)
 *
 * The server of this test is the stand-in for the Tap: it has the routes of IMPORT and of the catalogue, with the answers
 * of the Tap's own code. The port of a real Tap (8467) is shut in Chrome; the first test proves it.
 */
import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const module = resolve(dirname(fileURLToPath(import.meta.url)), '..'), shell = resolve(module, '..');
const { startChrome } = await import(pathToFileURL(join(shell, 'tools', 'check-looks.mjs')).href);
const { createServer: createVite } = await import(pathToFileURL(join(shell, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href);
const sleep = (milliseconds) => new Promise((wake) => setTimeout(wake, milliseconds));
const web = JSON.stringify(`/${basename(module)}/web/`).slice(0, -1);
const PAGE = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/xtm.css"><div id="stage"></div><div id="card"></div>
  <script type="module">
    import { CarouselView } from ${web}index.ts"; import { carouselPlayer, keepSounds } from ${web}player.ts"; import { cardHtml } from ${web}card.ts"; import { readLibrary } from ${web}store.ts";
    new CarouselView(document.getElementById('stage')).build();
    const card = document.getElementById('card'), player = carouselPlayer(1);
    Object.assign(window, { player, keepSounds, readLibrary, draw: () => { card.innerHTML = cardHtml(player, player, null); return card.innerText; }, built: true });
  </script>`;
const HEADERS = { 'content-type': 'text/html' };
const TAP_PORT = 8467;
const HOSTILE = '<img src=x onerror=window.hacked=1>';

/** What the stand-in keeps, and how it answers. */
let tap;
const newTap = () => ({ stores: [{ store: '/store', open: true, assets: 0 }], uploads: new Map(), jobs: [], assets: new Map(), registered: [], calls: [], quarantine: null, damage: false, registers: true });

function finish(upload) {
  const sha256 = createHash('sha256').update(upload.bytes).digest('hex'), job = tap.jobs.length + 1;
  const there = [...tap.assets.values()].find((asset) => asset.sha256 === (tap.sameAudio ?? sha256));
  let result;
  if (sha256 !== upload.sha256) result = { source: 'upload', outcome: 'failed', error: 'what came is not what the sender announced: the checksums differ' };
  else if (there) result = { source: 'upload', outcome: 'already_there', uuid: there.uuid, file: there.name, state: there.state, headers_differ: there.sha256 !== sha256 };
  else {
    const asset = { uuid: randomUUID(), sha256, bytes: upload.bytes, name: upload.name, state: tap.quarantine ? 'quarantined' : 'imported' };
    tap.assets.set(asset.uuid, asset);
    result = { source: 'upload', outcome: asset.state, uuid: asset.uuid, file: `/store/${upload.name}`, reasons: tap.quarantine ? [tap.quarantine] : [] };
  }
  tap.jobs.unshift({ job, store: '/store', state: 'done', files: 1, results: [result] });
  return job;
}

/** Answers as apps/import and apps/catalogue of the Tap do. */
function answerOf(method, url, body) {
  const asset = tap.assets.get(url.searchParams.get('uuid'));
  if (url.pathname === '/api/import/file') return asset?.state === 'imported' ? asset.bytes.subarray(Number(url.searchParams.get('from'))).subarray(0, 4 << 20) : [404, { error: 'no such asset in an open store' }];
  if (url.pathname.startsWith('/api/ingest/import/')) {
    const [identifier, from] = url.pathname.split('/').slice(4), upload = tap.uploads.get(identifier);
    if (Number(from) !== upload.bytes.length || body.length > 4 << 20) return [400, { error: 'the wrong part' }];
    upload.bytes = Buffer.concat([upload.bytes, body]);
    return [200, { received: upload.bytes.length, ...(upload.bytes.length === upload.size ? { job: finish(upload) } : {}) }];
  }
  if (url.pathname === '/api/import' && method === 'GET') {
    if (!url.searchParams.has('uuid')) return [200, { error: tap.stores.length ? null : 'no store is set', sources: [], stores: tap.stores, uploads: 0, jobs: tap.jobs }];
    return asset ? [200, { schema: 'wbs-ingest/1', state: asset.state, file: asset.name, asset: { uuid: asset.uuid, file_sha256: asset.sha256 } }] : [404, { error: 'no such asset' }];
  }
  if (url.pathname === '/api/import') {
    const { name, bytes, sha256 } = JSON.parse(body), identifier = randomUUID();
    tap.uploads.set(identifier, { name, size: bytes, sha256, bytes: Buffer.alloc(0) });
    return [200, { upload: identifier, parts: `/api/ingest/import/${identifier}/<offset>` }];
  }
  if (url.pathname === '/api/catalogue/unregistered' && method === 'POST' && tap.registers) {
    const { uuid } = JSON.parse(body);
    tap.registered.push(uuid);
    return [200, { uuid, role: 'archived', files: [] }];
  }
  return [404, { detail: 'not found' }];
}

let vite, server, chrome, send, cache, browserContextId;
async function read(expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}
async function until(expression, what, milliseconds = 10000) {
  for (const end = Date.now() + milliseconds; Date.now() < end; await sleep(30)) if (await read(expression)) return;
  assert.fail(`did not come: ${what}: ${await read('window.draw?.()')}`);
}
const open = async (path) => {
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}${path}` });
  await until(path === '/empty' ? `location.pathname === '/empty' && document.readyState === 'complete'` : 'window.built', path, 60000);
};
/** Adds a sound of `seconds` as a user does, with a file. */
const add = (name, seconds = 1) => read(`(async () => {
  const rate = 48000, sound = new DataView(new ArrayBuffer(44 + rate * ${seconds} * 2)), text = (at, letters) => [...letters].forEach((letter, position) => sound.setUint8(at + position, letter.charCodeAt(0)));
  text(0, 'RIFF'); sound.setUint32(4, sound.byteLength - 8, true); text(8, 'WAVEfmt '); sound.setUint32(16, 16, true); sound.setUint16(20, 1, true); sound.setUint16(22, 1, true); sound.setUint32(24, rate, true); sound.setUint32(28, rate * 2, true); sound.setUint16(32, 2, true); sound.setUint16(34, 16, true); text(36, 'data'); sound.setUint32(40, rate * ${seconds} * 2, true);
  for (let frame = 0; frame < rate * ${seconds}; frame++) sound.setInt16(44 + frame * 2, 3000 * Math.sin(frame / ${10 + seconds}), true);
  await player.add([new File([sound.buffer], ${JSON.stringify(name)}, { type: 'audio/wav' })]);
})()`);
const card = () => read('draw()');
const local = () => read(`readLibrary().then((carts) => carts.map((cart) => cart.name + ' ' + cart.file.size))`);
const DELETE_DATABASE = `new Promise((done, failed) => { const request = indexedDB.deleteDatabase('wbs-carousel'); request.onsuccess = done; request.onerror = failed; })`;

before(async () => {
  cache = mkdtempSync(join(tmpdir(), 'carousel-keep-'));
  vite = await createVite({ root: shell, configFile: false, logLevel: 'error', cacheDir: cache, appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
  server = createServer(async (request, answer) => {
    if (request.url === '/keep-test') { answer.writeHead(200, HEADERS).end(PAGE); return; }
    if (request.url === '/empty') { answer.writeHead(200, HEADERS).end(''); return; }
    if (!request.url.startsWith('/api/')) { vite.middlewares(request, answer, () => answer.writeHead(404).end()); return; }
    const parts = [];
    for await (const part of request) parts.push(part);
    tap.calls.push(`${request.method} ${request.url}`);
    if (tap.off) { request.socket.destroy(); return; }
    let result = answerOf(request.method, new URL(request.url, 'http://tap'), Buffer.concat(parts));
    if (Buffer.isBuffer(result)) { if (tap.damage) { result = Buffer.from(result); result[50] ^= 1; } answer.writeHead(200, { 'content-type': 'application/octet-stream' }).end(result); } else answer.writeHead(result[0], { 'content-type': 'application/json' }).end(JSON.stringify(result[1]));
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
beforeEach(async () => {
  tap = newTap();
  ({ browserContextId } = await chrome.send('Target.createBrowserContext'));
  const { targetId } = await chrome.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await chrome.send('Target.attachToTarget', { targetId, flatten: true });
  send = (method, parameters) => chrome.send(method, parameters, sessionId);
  await send('Page.enable');
  await open('/empty');
  await read(`localStorage.setItem('xtm.tap', location.origin); localStorage.setItem('xtm.samples', location.origin + '/no-samples/');`);
});
afterEach(() => chrome.send('Target.disposeBrowserContext', { browserContextId }));

test('no name of this computer leads to a real Tap', async () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]', hostname()]) {
    assert.equal(await read(`fetch('http://${host}:${TAP_PORT}/api/version', { mode: 'no-cors' }).then(() => true, () => false)`), false, `${host} is shut`);
  }
});

test('done when: a kept sound outlives every copy of this browser, and one that was not kept is named before', async () => {
  await open('/keep-test');
  await add('HORN.wav', 60);
  await until(`draw().includes('1 ONLY IN THIS BROWSER')`, 'the page says where the sound is');
  await read('keepSounds()');
  assert.match(await card(), /IN THE AUDIO TAP/);
  assert.doesNotMatch(await card(), /ONLY IN THIS BROWSER|KEEP/);
  const [asset] = tap.assets.values();
  assert.deepEqual([tap.registered, asset.name, asset.bytes.length], [[asset.uuid], 'HORN.wav', 44 + 48000 * 60 * 2]);
  assert.equal(tap.calls.filter((call) => call.startsWith('POST /api/ingest/import/')).length, 2, 'a file above 4 mebibytes goes in parts');
  assert.deepEqual(await local(), [`HORN ${asset.bytes.length}`], 'the copy of this browser stays');
  // every cache goes: the database, and the memory of the page
  await open('/empty');
  await read(DELETE_DATABASE);
  tap.off = true;
  await open('/keep-test');
  await until(`draw().includes('NO COPY HERE')`, 'the reference is still in the list');
  assert.deepEqual(await local(), [], 'the copy is really gone');
  assert.equal(await read(`player.load('a', 0)`), false);
  assert.match(await card(), /CANNOT PLAY HORN: NO AUDIO TAP ANSWERS/);
  tap.off = false;
  assert.equal(await read(`player.load('a', 0)`), true, 'it plays');
  await until(`readLibrary().then((carts) => carts.length === 1)`, 'the copy is here again');
  assert.equal(await read(`readLibrary().then(async ([cart]) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await cart.file.arrayBuffer()))].map((byte) => byte.toString(16).padStart(2, '0')).join(''))`), asset.sha256, 'the same bytes');
  // DELETE on the page takes the copy and the reference, and never the asset
  await read(`player.unload('a'); player.deleteFile(player.library[0].identifier)`);
  assert.deepEqual([await local(), await read(`localStorage.getItem('xtm.carousel.kept.v1')`), tap.assets.size], [[], '{}', 1]);
});

test('without a Tap everything works as before, and the reason is on the page', async () => {
  tap.off = true;
  await open('/keep-test');
  await add('HORN.wav');
  await read('keepSounds()');
  assert.match(await card(), /ONLY IN THIS BROWSER: NO AUDIO TAP ANSWERS/);
  assert.equal(await read(`player.load('a', 0)`), true, 'it plays from this browser');
  assert.equal((await local()).length, 1);
  // it answers again: the same key works
  tap.off = false;
  await read('keepSounds()');
  assert.match(await card(), /IN THE AUDIO TAP/);
});

test('a sound that the Tap did not take whole, good and registered is not kept, and its copy stays', async () => {
  await open('/keep-test');
  await add('HORN.wav');
  const keeps = async (reason) => {
    await read('keepSounds()');
    assert.match(await card(), reason);
    assert.equal(await read(`localStorage.getItem('xtm.carousel.kept.v1')`), null);
    assert.equal((await local()).length, 1);
  };
  tap.stores = [];
  await keeps(/ONLY IN THIS BROWSER: no store is set/);
  tap = { ...newTap(), quarantine: `it is not audio ${HOSTILE}` };
  await keeps(/QUARANTINE: it is not audio <img/);
  assert.equal(await read(`document.querySelectorAll('#card img').length + (window.hacked ?? 0)`), 0, 'the text of the Tap is text');
  tap = { ...newTap(), registers: false };
  await keeps(/UPDATE IT/);
  tap = newTap();
  tap.sameAudio = 'f'.repeat(64);
  tap.assets.set('019b7141-0000-7000-8000-000000000001', { uuid: '019b7141-0000-7000-8000-000000000001', sha256: tap.sameAudio, bytes: Buffer.from('x'), name: 'other.wav', state: 'imported' });
  await keeps(/ANOTHER FILE. BOTH STAY/);
});

test('a file that changed in the Tap is not played, and hostile names and references are text or nothing', async () => {
  await open('/keep-test');
  await add(`${HOSTILE}.wav`);
  await read('keepSounds()');
  assert.equal(await read(`draw().includes('onerror') && !document.querySelector('#card img') && !window.hacked`), true);
  tap.damage = true;
  await open('/empty');
  await read(DELETE_DATABASE);
  await open('/keep-test');
  await until(`draw().includes('NO COPY HERE')`, 'the reference');
  assert.equal(await read(`player.load('a', 0)`), false);
  assert.match(await card(), /CANNOT PLAY .*HAS CHANGED/);
  assert.deepEqual(await local(), [], 'nothing wrong is kept');
  await read(`localStorage.setItem('xtm.carousel.kept.v1', JSON.stringify({ a: { uuid: '../../x', sha256: 'y', bytes: 1, name: 'z', type: '' }, b: null }))`);
  await open('/keep-test');
  await sleep(200);
  assert.doesNotMatch(await card(), /NO COPY HERE/);
});
