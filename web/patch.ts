/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Patches the carousels to the M450 Radio Mixers of the Audio Tap: one carousel for each potentiometer, from the right.
 * Carousel 1 goes to INPUT A of radio mixer 10, carousel 2 to 9, carousel 3 to 8 and carousel 4 to 7.
 *
 * Why: the user asked for it (user, 2026-12-28: "the carousels should all be patched to the radio mixer inputs starting
 * from the right. One carousel per potentiometer"). It is done one time in a browser, and only on an empty INPUT A, so
 * that a patch of the user stays. No page here, so test/patch.test.ts runs it with Node alone. Used by: index.ts.
 */
import { PLAYERS } from './order.ts';

/** The number of M450 Radio Mixers in the rack; the last one is at the right. */
const RADIO_MIXERS = 10;
const PATCHED_KEY = 'xtm.carousel.patched.v1';

/** What GET /api/radiomix says, as far as it is read here. */
export interface RadioInputs { radios?: { flow_a?: string }[] }

/** Gives the patches to send: each carousel whose radio mixer has an empty INPUT A. */
export function carouselPatches(answer: RadioInputs): { 'n': number; flow_a: string }[] {
  return Array.from({ length: PLAYERS }, (_, index) => ({ 'n': RADIO_MIXERS - index, flow_a: `wbs-flow-carousel-${index + 1}` }))
    .filter((patch) => answer.radios?.[patch['n'] - 1]?.flow_a === '');
}

/** Sends the patches to the Audio Tap at `base`. Without a Tap nothing is kept, and the next showing tries again. */
export async function patchCarousels(base: string): Promise<void> {
  if (localStorage.getItem(PATCHED_KEY)) return;
  try {
    const read = await fetch(`${base}/api/radiomix`, { cache: 'no-store' });
    if (!read.ok) return;
    for (const patch of carouselPatches(await read.json() as RadioInputs)) {
      const sent = await fetch(`${base}/api/radiomix`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
      if (!sent.ok) return;
    }
    localStorage.setItem(PATCHED_KEY, '1');
  } catch { /* no Audio Tap: the carousels play in this page only */ }
}
