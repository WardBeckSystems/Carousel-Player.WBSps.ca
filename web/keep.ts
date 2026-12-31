/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * KEEP: gives a sound of this browser to the Audio Tap, and gets it back when the copy in this browser is gone
 * (WardBeckSystems/WBSps.ca-Site-building-tools#141).
 *
 * Why: a sound that was dropped on the page is only in the database of this browser, which the browser can clear. A kept
 * sound is an asset of the Tap: it went through the import, has its UUID (Universally Unique Identifier) and is
 * registered. The carousel then holds a reference to it (`xtm.carousel.kept.v1`), and its file here is only a copy.
 *
 * - A sound counts as kept only after the Tap gave the same checksum back, SHA-256 (Secure Hash Algorithm, 256 bits), and
 *   registered it. Nothing here deletes a copy of this browser.
 * - Without a Tap everything plays as before, and the list says that the sound is only in this browser.
 *
 * Used by: player.ts, card.ts.
 */
import { tapBase } from '../../src/core/tap-base';
import { readLibrary, type Cart } from './store';

/** The reference to a kept sound. */
export interface Kept { uuid: string; sha256: string; bytes: number; name: string; type: string }
/** The answers of the Tap, as far as they are read here. */
interface Store { store: string; open: boolean }
interface Result { outcome: string; uuid?: string; reasons?: string[]; error?: string }
interface Job { job: number; state: string; results: Result[] }

const KEPT_KEY = 'xtm.carousel.kept.v1';
/** One part of a file on its way, as large as the Tap takes it. */
const PART_BYTES = 4 * 1024 * 1024;
const LOOK_MILLISECONDS = 300;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, CHECKSUM = /^[0-9a-f]{64}$/;

/** Gives the references, by the identifier of the file. The storage can hold other text: what is not a reference is left out. */
export function readKept(): Record<string, Kept> {
  let stored: unknown;
  try { stored = JSON.parse(localStorage.getItem(KEPT_KEY) || '{}'); } catch { return {}; }
  if (!stored || typeof stored !== 'object') return {};
  const isKept = (kept: Partial<Kept> | null): boolean => !!kept && UUID.test(String(kept.uuid)) && CHECKSUM.test(String(kept.sha256))
    && Number.isSafeInteger(kept.bytes) && kept.bytes! > 0 && typeof kept.name === 'string' && typeof kept.type === 'string';
  return Object.fromEntries(Object.entries(stored as Record<string, Kept>).filter(([, kept]) => isKept(kept)));
}
const saveKept = (all: Record<string, Kept>): void => { localStorage.setItem(KEPT_KEY, JSON.stringify(all)); };
/** Drops the reference. The asset stays in the Tap. */
export function forgetKept(identifier: string): void {
  const all = readKept();
  if (!all[identifier]) return;
  delete all[identifier];
  saveKept(all);
}

/** What happens to a sound now, or why it was not kept, by its identifier. */
const states = new Map<string, { text: string; working: boolean }>();
export const isWorking = (identifier: string): boolean => states.get(identifier)?.working ?? false;
/** Says where a sound of the user is. It can have text of the Tap in it: escape it. */
export function whereItIs(cart: Cart): string {
  const state = states.get(cart.identifier);
  if (state?.working) return state.text;
  if (readKept()[cart.identifier]) return cart.file ? 'IN THE AUDIO TAP' : 'IN THE AUDIO TAP, NO COPY HERE';
  return state ? `ONLY IN THIS BROWSER: ${state.text}` : 'ONLY IN THIS BROWSER';
}

/** Gives the SHA-256 of a file. A page on plain http from another computer has no way to make it. */
async function checksumOf(file: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('THIS PAGE CANNOT CHECK A COPY. OPEN IT WITH HTTPS, OR ON THE COMPUTER OF THE TAP');
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function call(path: string, request?: RequestInit): Promise<Response> {
  let response: Response;
  try { response = await fetch(tapBase() + path, { cache: 'no-store', ...request }); } catch { throw new Error('NO AUDIO TAP ANSWERS'); }
  if (response.ok) return response;
  const { error } = await response.json().catch(() => ({})) as { error?: unknown };
  throw new Error(typeof error === 'string' ? error : response.status === 404 ? 'THIS AUDIO TAP CANNOT KEEP SOUNDS: UPDATE IT' : `THE AUDIO TAP ANSWERS ${response.status}`);
}
const ask = async <Answer>(path: string): Promise<Answer> => await (await call(path)).json() as Answer;
const send = async <Answer>(path: string, body: object): Promise<Answer> =>
  await (await call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json() as Answer;

/** Sends the file to the first open store of the Tap, and gives what became of it. */
async function importFile(cart: Cart, file: Blob, sha256: string, say: (text: string) => void): Promise<Result> {
  const { stores, error } = await ask<{ stores: Store[]; error: string | null }>('/api/import');
  const store = stores.find((candidate) => candidate.open);
  if (!store) throw new Error(error ?? 'THE AUDIO TAP HAS NO OPEN STORE FOR SOUNDS');
  // the name of the file has its ending; the name of the cart does not
  const name = file instanceof File && file.name ? file.name : cart.name;
  const { upload } = await send<{ upload: string }>('/api/import', { action: 'upload', store: store.store, name, bytes: file.size, sha256 });
  let job: number | undefined;
  for (let from = 0; from < file.size; from += PART_BYTES) {
    say(`SENDING ${Math.floor(100 * from / file.size)} %`);
    const answer = await call(`/api/ingest/import/${encodeURIComponent(upload)}/${from}`, { method: 'POST', body: file.slice(from, from + PART_BYTES) });
    ({ job } = await answer.json() as { job?: number });
  }
  say('THE AUDIO TAP CHECKS IT');
  for (;;) {
    const { jobs } = await ask<{ jobs: Job[] }>('/api/import');
    const found = jobs.find((candidate) => candidate.job === job);
    if (!found) throw new Error('THE AUDIO TAP NO LONGER KNOWS THIS IMPORT: PUSH KEEP AGAIN');
    if (found.results[0]) return found.results[0];
    if (found.state === 'done' || found.state === 'stopped') throw new Error('THE IMPORT WAS STOPPED');
    await new Promise((wake) => setTimeout(wake, LOOK_MILLISECONDS));
  }
}

/** Does all the steps for one sound, and gives its reference. An error says why it is not kept. */
async function give(cart: Cart, file: Blob, say: (text: string) => void): Promise<Kept> {
  const sha256 = await checksumOf(file);
  const { outcome, uuid, reasons, error } = await importFile(cart, file, sha256, say);
  if (!uuid || !UUID.test(uuid)) throw new Error(error ?? `THE IMPORT SAYS ${outcome}`);
  const record = await ask<{ state: string; reasons?: string[]; asset: { file_sha256: string } }>(`/api/import?uuid=${uuid}`);
  if (record.state !== 'imported') throw new Error(`THE AUDIO TAP PUT ITS COPY IN QUARANTINE: ${(reasons ?? record.reasons ?? []).join('; ')}`);
  // the Tap can have the same audio in a file with other texts: that is another file, so both stay
  if (record.asset.file_sha256 !== sha256) throw new Error('THE AUDIO TAP HAS THIS AUDIO IN ANOTHER FILE. BOTH STAY');
  const asset = await send<{ uuid: string }>('/api/catalogue/unregistered', { uuid });
  if (asset.uuid !== uuid) throw new Error('THE AUDIO TAP DID NOT REGISTER IT');
  return { uuid, sha256, bytes: file.size, name: cart.name, type: file.type };
}

/** Gives one sound to the Tap. `changed` runs at each change of what `whereItIs` says. It never fails: it says why. */
export async function keepCart(cart: Cart, changed: () => void): Promise<void> {
  const { identifier, file } = cart;
  if (!file || isWorking(identifier) || readKept()[identifier]) return;
  const say = (text: string, working = true): void => { states.set(identifier, { text, working }); changed(); };
  say('ASKING THE AUDIO TAP');
  try {
    const kept = await give(cart, file, say);
    // the user can have deleted it on the page while it was on its way
    if ((await readLibrary()).some((candidate) => candidate.identifier === identifier)) saveKept({ ...readKept(), [identifier]: kept });
    states.delete(identifier);
    changed();
  } catch (problem) {
    say(problem instanceof Error ? problem.message : String(problem), false);
  }
}

/** Reads a kept sound from the Tap again. What does not have its checksum is not used. */
export async function fetchKept(identifier: string): Promise<Blob> {
  const kept = readKept()[identifier];
  if (!kept) throw new Error(`${identifier}: NOT KEPT`);
  const parts: ArrayBuffer[] = [];
  for (let from = 0; from < kept.bytes;) {
    const part = await (await call(`/api/import/file?uuid=${kept.uuid}&from=${from}`)).arrayBuffer();
    if (!part.byteLength || from + part.byteLength > kept.bytes) throw new Error('THE FILE IN THE AUDIO TAP HAS ANOTHER LENGTH');
    parts.push(part);
    from += part.byteLength;
  }
  const file = new Blob(parts, { type: kept.type });
  if (await checksumOf(file) !== kept.sha256) throw new Error('THE FILE IN THE AUDIO TAP HAS CHANGED');
  return file;
}
