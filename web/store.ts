/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * What the carousels keep in this browser: the sound files (IndexedDB), and for each carousel its slots, the name of
 * its playlist and its crossfade time; and the saved playlists.
 *
 * Why: the carts stay loaded from one night to the next. Used by: player.ts.
 */

/** The number of carts the carousel holds. */
export const SLOTS = 24;
/** The number of carousels in the bucket. */
export const PLAYERS = 4;
/** One cart: a sound file with its name. A sample track has no `file` here: the sample library of the shell holds it. */
export interface Cart { identifier: string; name: string; file?: Blob }
const orderKey = (player: number) => `xtm.carousel.order.v1.${player}`, fadeKey = (player: number) => `xtm.carousel.crossfade.v1.${player}`;
const nameKey = (player: number) => `xtm.carousel.name.v1.${player}`, SAVED_KEY = 'xtm.carousel.saved.v1';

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

/** The files in the slots of one carousel, slot 1 first. */
export const readSlots = (player: number): string[] => JSON.parse(localStorage.getItem(orderKey(player)) || '[]');
export const saveSlots = (player: number, identifiers: string[]): void => { localStorage.setItem(orderKey(player), JSON.stringify(identifiers)); };
export const readName = (player: number): string => localStorage.getItem(nameKey(player)) || `PLAYLIST ${player}`;
export const saveName = (player: number, name: string): void => { localStorage.setItem(nameKey(player), name); };
export const readSaved = (): Record<string, string[]> => JSON.parse(localStorage.getItem(SAVED_KEY) || '{}');
export const writeSaved = (playlists: Record<string, string[]>): void => { localStorage.setItem(SAVED_KEY, JSON.stringify(playlists)); };
export const readCrossfade = (player: number): number => Number(localStorage.getItem(fadeKey(player)) ?? 4);
export const saveCrossfade = (player: number, seconds: number): void => { localStorage.setItem(fadeKey(player), String(seconds)); };
