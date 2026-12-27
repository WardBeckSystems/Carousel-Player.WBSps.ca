/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * What the carousels keep in this browser: the sound files (IndexedDB), for each carousel its play order and its
 * crossfade time, the name of the playlist of the set, and the saved playlists.
 *
 * Why: the carts stay loaded from one night to the next. Used by: player.ts.
 */

import { carryOver, toOrder, type Order, type Playlist } from './order';
import type { Labels } from './labels';
export { SLOTS, PLAYERS } from './order';

/** One cart: a sound file with its name. A sample track has no `file` here: the sample library of the shell holds it. */
export interface Cart { identifier: string; name: string; file?: Blob; alias?: string; colour?: string }
// The keys with v1 are of the packed lists (no blank spaces). They are read when there is no v2, and never written.
const orderKey = (player: number) => `xtm.carousel.order.v2.${player}`, packedKey = (player: number) => `xtm.carousel.order.v1.${player}`, fadeKey = (player: number) => `xtm.carousel.crossfade.v1.${player}`;
const LABELS_KEY = 'xtm.carousel.labels.v1';
export const readLabels = (): Labels => JSON.parse(localStorage.getItem(LABELS_KEY) || '{}');
export const saveLabels = (labels: Labels): void => { localStorage.setItem(LABELS_KEY, JSON.stringify(labels)); };
const SET_KEY = 'xtm.carousel.set.v2', SAVED_KEY = 'xtm.carousel.saved.v2', PACKED_SAVED_KEY = 'xtm.carousel.saved.v1';

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('wbs-carousel', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('carts', { keyPath: 'identifier' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function inStore<Result>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<Result>): Promise<Result> {
  const opened = await database();
  return new Promise((resolve, reject) => {
    const request = action(opened.transaction('carts', mode).objectStore('carts'));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
/** Gives the files, by name. The four carousels share them. */
export async function readLibrary(): Promise<Cart[]> {
  const carts = await inStore<Cart[]>('readonly', (store) => store.getAll() as IDBRequest<Cart[]>);
  return carts.sort((first, second) => first.name.localeCompare(second.name));
}
export const saveCart = (cart: Cart) => inStore('readwrite', (store) => store.put(cart));
export const removeCart = (identifier: string) => inStore('readwrite', (store) => store.delete(identifier));
const listeners = new Set<() => void>();
/** Tells each carousel when the files change. */
export const onLibrary = (listener: () => void): void => { listeners.add(listener); };
export const libraryChanged = (): void => listeners.forEach((listener) => listener());

const stockKey = (player: number) => `xtm.carousel.stocked.v1.${player}`, speakerKey = (player: number) => `xtm.carousel.speaker.v1.${player}`;
/** True when the sample tracks were put in the free slots of this carousel one time. */
export const readStocked = (player: number): boolean => localStorage.getItem(stockKey(player)) !== null;
export const saveStocked = (player: number): void => { localStorage.setItem(stockKey(player), '1'); };
/** True when this carousel sounds on the speakers of this computer: at the start, carousel 1 only. */
export const readSpeaker = (player: number): boolean => (localStorage.getItem(speakerKey(player)) ?? (player === 1 ? '1' : '0')) === '1';
export const saveSpeaker = (player: number, on: boolean): void => { localStorage.setItem(speakerKey(player), on ? '1' : '0'); };

/** The play order of one carousel, blank spaces included. */
export const readOrder = (player: number): Order => toOrder(JSON.parse(localStorage.getItem(orderKey(player)) ?? localStorage.getItem(packedKey(player)) ?? '[]'));
export const saveOrder = (player: number, order: Order): void => { localStorage.setItem(orderKey(player), JSON.stringify(order)); };
/** The playlist of the set of carousels: its name, and whether it is the saved playlist of that name. */
export interface SetName { name: string; linked: boolean }
export const readSet = (): SetName => {
  const kept = localStorage.getItem(SET_KEY);
  // before the set had one name, each carousel had its own: the name of carousel 1 carries over
  return kept ? JSON.parse(kept) as SetName : { name: localStorage.getItem('xtm.carousel.name.v1.1') || 'PLAYLIST 1', linked: false };
};
export const saveSet = (set: SetName): void => { localStorage.setItem(SET_KEY, JSON.stringify(set)); };
export const readSaved = (): Record<string, Playlist> => {
  const kept = localStorage.getItem(SAVED_KEY);
  return kept ? JSON.parse(kept) as Record<string, Playlist> : carryOver(JSON.parse(localStorage.getItem(PACKED_SAVED_KEY) || '{}'));
};
export const writeSaved = (playlists: Record<string, Playlist>): void => { localStorage.setItem(SAVED_KEY, JSON.stringify(playlists)); };
export const readCrossfade = (player: number): number => Number(localStorage.getItem(fadeKey(player)) ?? 4);
export const saveCrossfade = (player: number, seconds: number): void => { localStorage.setItem(fadeKey(player), String(seconds)); };
