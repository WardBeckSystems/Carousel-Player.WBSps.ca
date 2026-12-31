/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The drawing of the carousel: 24 cartridges round a drum, the brass hub and the gate at 3 o'clock.
 *
 * Why: the user's picture of a 24 cart changer. The drum turns as one group (carousel.css). Used by: index.ts.
 */
import { SLOTS, type Cart } from './store';
import { shownName } from './labels';
import { maskingTape } from '../../src/modules/masking-tape';
import { escapeMarkup } from '../../src/core/escape-markup';

const COLOURS = ['#e8702a', '#f1ede1', '#e9b526', '#d6342a'];

/** Gives the drum. Slot 1 stands at the gate (3 o'clock) with no turn. */
export function drumSvg(carousel: number, carts: (Cart | null)[]): string {
  const slots = Array.from({ length: SLOTS }, (_, slot) => {
    const cart = carts[slot], angle = -(360 / SLOTS) * slot;
    const label = cart ? `<rect x="168" y="-15" width="120" height="30" rx="2" fill="${escapeMarkup(cart.colour ?? COLOURS[slot % COLOURS.length]!)}"/><foreignObject x="171" y="-13" width="98" height="26" class="cr-name">${maskingTape(null, '', shownName(cart), { seed: cart.identifier, className: 'cr-tape', colour: cart.colour })}</foreignObject><rect x="272" y="-6" width="12" height="12" rx="2" fill="#c9b48a"/>` : '';
    return `<g class="cr-slot" data-cr-slot="${slot}" data-cr-place="${carousel}:${slot}"${cart ? ` data-cr-filled="${escapeMarkup(shownName(cart))}"` : ''} transform="rotate(${angle})"><rect x="150" y="-24" width="168" height="48" rx="5" class="cr-tray"/>${label}<text x="336" y="4" class="cr-number">${slot + 1}</text></g>`;
  }).join('');
  const rays = Array.from({ length: 12 }, (_, ray) => `<path d="M0 0L104 -16A105 105 0 0 1 104 16Z" transform="rotate(${ray * 30})" fill="${ray % 2 ? '#fff4db' : '#3c220c'}" opacity="0.3"/>`).join('');
  return `<svg class="cr-drum" viewBox="-360 -360 720 720" aria-hidden="true">
    <circle r="356" class="cr-plate"/>
    <g class="cr-rotor">${slots}</g>
    <circle r="140" class="cr-ring"/><circle r="112" fill="#c99a63"/>${rays}
    <text y="-18" class="cr-brand">CAROUSEL</text><circle r="7" fill="#1b1d20"/>
    <path d="M326 -34h24v68h-24" class="cr-gate"/>
  </svg>`;
}
