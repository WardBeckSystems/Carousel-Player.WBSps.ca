/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * What the card behind a carousel shows: the playlist name, the saved playlists, the crossfade time, the files and the
 * 24 slots of any of the four carousels, so that a cart can move to any slot of any carousel (XTM (Ward-Beck XTM console) #360).
 *
 * Why: the user asked for it (user, 2026-12-24: "this is where the play list management and file management should be",
 * "so a list of files and slots and the playlist name"). Used by: index.ts.
 */
import { SLOTS, PLAYERS, readSaved } from './store';
import type { Place } from './order';
import { shownName } from './labels';
import { SIDES, type Player } from './player';
import { isWorking, readKept, whereItIs } from './keep';
import { isSample, sampleStatus } from '../../src/modules/sample-library';
import { escapeMarkup } from '../../src/core/escape-markup';

export const pushKey = (action: string, text: string, lit = false): string => `<button type="button" class="wbs-key cr-key${lit ? ' active' : ''}" data-cr="${action}">${text}</button>`;

/** `shown`: the carousel whose slots the card lists. `picked`: the cart that MOVE took, to put somewhere. */
export function cardHtml(player: Player, shown: Player, picked: Place | null): string {
  const saved = Object.keys(readSaved()).sort().map((name) => pushKey(`open:${escapeMarkup(name)}`, escapeMarkup(name), name === player.name)).join('');
  const kept = readKept(), alone = player.library.filter((cart) => !isSample(cart.identifier) && !kept[cart.identifier]).length;
  const files = player.library.map((cart) => {
    const identifier = escapeMarkup(cart.identifier), where = isSample(cart.identifier) ? '' : escapeMarkup(whereItIs(cart));
    const own = where && `${kept[cart.identifier] ? '' : pushKey(`keep:${identifier}`, 'KEEP', isWorking(cart.identifier))}${pushKey(`delete:${identifier}`, 'DELETE')}<small class="cr-where" title="${where}">${where}</small>`;
    return `<li><span>${escapeMarkup(shownName(cart))}</span>${pushKey(`put:${identifier}`, 'PUT')}${own}</li>`;
  }).join('');
  const playing = new Set(SIDES.filter((side) => shown.decks[side].source).map((side) => shown.decks[side].slot));
  const slots = Array.from({ length: SLOTS }, (_, slot) => {
    const cart = shown.carts[slot], place = `${shown.number}:${slot}`;
    const isPicked = picked?.carousel === shown.number && picked.slot === slot;
    const classes = [playing.has(slot) ? 'on' : '', isPicked ? 'picked' : ''].filter(Boolean).join(' ');
    const keys = picked ? pushKey(`here:${place}`, isPicked ? 'CANCEL' : 'HERE', isPicked)
      : cart ? `${pushKey(`label:${place}`, '✎')}${pushKey(`up:${place}`, '▲')}${pushKey(`down:${place}`, '▼')}${pushKey(`pick:${place}`, 'MOVE')}${pushKey(`out:${place}`, '✕')}` : '';
    return `<li${classes ? ` class="${classes}"` : ''} data-cr-place="${place}"${cart ? ` data-cr-filled="${escapeMarkup(shownName(cart))}"` : ''}><b${cart?.colour ? ` style="box-shadow:inset 4px 0 ${escapeMarkup(cart.colour)}"` : ''}>${slot + 1}</b><span>${cart ? escapeMarkup(shownName(cart)) : '—'}</span>${keys}</li>`;
  }).join('');
  const tabs = Array.from({ length: PLAYERS }, (_, index) => `<button type="button" class="wbs-key cr-key${index + 1 === shown.number ? ' active' : ''}" data-cr="show:${index + 1}" data-cr-show="${index + 1}">${index + 1}</button>`).join('');
  return `<div class="cr-board">
    <div class="cr-row"><label>PLAYLIST NAME <input type="text" data-cr-name value="${escapeMarkup(player.name)}" maxlength="32"></label>${pushKey('save', 'SAVE')}
      ${pushKey('forget', 'DELETE PLAYLIST')}
      <span>CROSS FADE</span>${pushKey('fade:-1', '−')}<span class="cr-screen">${player.crossfade} s</span>${pushKey('fade:1', '+')}</div>
    <div class="cr-row">SAVED ${saved || '<span>NONE YET</span>'}</div>
    <div class="cr-columns">
      <div class="cr-files"><div class="cr-row">FILES ${player.library.length}${pushKey('add', 'ADD WAVE FILES')}${alone ? `${pushKey('keep', 'KEEP ALL')}<small class="cr-alone">${alone} ONLY IN THIS BROWSER, WHICH CAN LOSE ${alone === 1 ? 'IT' : 'THEM'}. KEEP PUTS A COPY IN THE AUDIO TAP.</small>` : ''}</div><ol class="cr-list">${files || '<li>ADD YOUR WAVE FILES</li>'}</ol></div>
      <div class="cr-slots"><div class="cr-row">CAROUSEL ${tabs}<span>SLOTS ${shown.carts.filter(Boolean).length} OF ${SLOTS}</span></div><ol class="cr-list">${slots}</ol></div>
    </div>
    <div class="cr-screen">${escapeMarkup(shown.message || player.message || sampleStatus().message || player.name)}</div>
  </div>`;
}
