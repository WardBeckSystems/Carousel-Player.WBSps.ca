/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The playlist of the carousel, kept in this browser: the sound files (IndexedDB), their order and the crossfade time.
 *
 * Why: the carts stay loaded from one night to the next. Used by: player.ts.
 */

/** The number of carts the carousel holds. */
export const SLOTS = 24;
/** One cart: a sound file with its name. */
export interface Cart { identifier: string; name: string; file: Blob }
const ORDER_KEY = 'xtm.carousel.order.v1', FADE_KEY = 'xtm.carousel.crossfade.v1';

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
/** Gives the carts in playlist order. */
export async function readPlaylist(): Promise<Cart[]> {
  const carts = await inStore<Cart[]>('readonly', (store) => store.getAll() as IDBRequest<Cart[]>);
  const order: string[] = JSON.parse(localStorage.getItem(ORDER_KEY) || '[]');
  return carts.sort((first, second) => order.indexOf(first.identifier) - order.indexOf(second.identifier));
}
export const saveOrder = (carts: Cart[]): void => { localStorage.setItem(ORDER_KEY, JSON.stringify(carts.map((cart) => cart.identifier))); };
export const saveCart = (cart: Cart) => inStore('readwrite', (store) => store.put(cart));
export const removeCart = (identifier: string) => inStore('readwrite', (store) => store.delete(identifier));
export const readCrossfade = (): number => Number(localStorage.getItem(FADE_KEY) ?? 4);
export const saveCrossfade = (seconds: number): void => { localStorage.setItem(FADE_KEY, String(seconds)); };
