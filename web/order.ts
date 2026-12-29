/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The play order of a carousel (its 24 slots, blank spaces included) and the playlists of the set of carousels.
 *
 * Why: the user asked for it (XTM (Ward-Beck XTM console) #360: "a play list is for one set of carousels and a play order is the order on the
 * carousel. including the spaces"). No page and no shell here, so test/order.test.ts runs it with Node alone.
 * Used by: store.ts, player.ts.
 */

/** The number of carts the carousel holds. */
export const SLOTS = 24;
/** The number of carousels in the bucket. */
export const PLAYERS = 4;
/** The play order of one carousel: SLOTS places, slot 1 first. null is a blank space. */
export type Order = (string | null)[];
/** One slot of one carousel: the carousel from 1, the slot from 0. */
export interface Place { carousel: number; slot: number }
/**
 * A saved playlist: the play orders of the four carousels, carousel 1 first. `order` alone is a playlist that was saved
 * when each carousel had its own playlists: it opens in one carousel.
 */
export type Playlist = { orders: Order[] } | { order: Order };

/** Gives a list from the storage as a play order. A packed list (the first format) gets its blank spaces at the end. */
export const toOrder = (list: unknown): Order =>
  Array.from({ length: SLOTS }, (_, slot) => {
    const identifier: unknown = Array.isArray(list) ? list[slot] : null;
    return typeof identifier === 'string' && identifier ? identifier : null;
  });

/** Gives the playlists of the first format (name → the packed list of one carousel) in the present format. */
export const carryOver = (saved: Record<string, unknown>): Record<string, Playlist> =>
  Object.fromEntries(Object.entries(saved).map(([name, list]) => [name, { order: toOrder(list) }]));

/** The number of carts that are stocked before each blank space. */
export const STOCK_RUN = 5;
/**
 * Puts the sample tracks in the slots after the last cart of `order`: STOCK_RUN carts, then a blank space, round the
 * drum. `first` is the track that the first of them takes. A blank space takes no track.
 */
export function stockOrder(order: Order, tracks: readonly string[], first: number): void {
  let track = first;
  for (let slot = lastOccupied(order) + 1; slot < SLOTS; slot++)
    order[slot] = slot % (STOCK_RUN + 1) === STOCK_RUN ? null : tracks[track++ % tracks.length]!;
}

/** Gives the first slot at or after `slot` that holds a cart, round the drum; null when all are blank. */
export function occupiedFrom(slots: readonly unknown[], slot: number): number | null {
  for (let step = 0; step < SLOTS; step++) {
    const candidate = (slot + step) % SLOTS;
    if (slots[candidate]) return candidate;
  }
  return null;
}
/** Gives the next slot after `slot` that holds a cart (`slot` itself when it is the only one); null when all are blank. */
export const occupiedAfter = (slots: readonly unknown[], slot: number): number | null => occupiedFrom(slots, (slot + 1) % SLOTS);
/** True when the slot after `slot` holds a cart: the carts cross fade. A blank space there lets the cart play to its end. */
export const followsDirectly = (slots: readonly unknown[], slot: number): boolean => !!slots[(slot + 1) % SLOTS];

/** Gives the last slot that holds a cart, or -1. */
export const lastOccupied = (slots: readonly unknown[]): number => slots.reduce<number>((last, held, slot) => (held ? slot : last), -1);
/**
 * Gives the slot for a new cart: the one after the last cart, so that the blank spaces stay; when the last slot is
 * taken, the first blank space. null: the carousel is full.
 */
export function freeSlot(order: Order): number | null {
  const after = lastOccupied(order) + 1;
  if (after < SLOTS) return after;
  const blank = order.indexOf(null);
  return blank < 0 ? null : blank;
}

/**
 * Moves the cart at `from` to `to`, in `orders` (by carousel number). The cart that is at `to` takes the place of the
 * first, so no other slot changes and the blank spaces stay. Gives false when there is nothing to move.
 */
export function swapPlaces(orders: Record<number, Order>, from: Place, to: Place): boolean {
  const source = orders[from.carousel], target = orders[to.carousel];
  const inside = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < SLOTS;
  if (!source || !target || !inside(from.slot) || !inside(to.slot) || !source[from.slot]) return false;
  if (from.carousel === to.carousel && from.slot === to.slot) return false;
  [source[from.slot], target[to.slot]] = [target[to.slot]!, source[from.slot]!];
  return true;
}

/** Takes a file out of each playlist: its slots become blank spaces. */
export function blankInPlaylists(playlists: Record<string, Playlist>, identifier: string): Record<string, Playlist> {
  const blank = (order: Order): Order => order.map((held) => (held === identifier ? null : held));
  return Object.fromEntries(Object.entries(playlists).map(([name, playlist]) => [name, 'orders' in playlist ? { orders: playlist.orders.map(blank) } : { order: blank(playlist.order) }]));
}
