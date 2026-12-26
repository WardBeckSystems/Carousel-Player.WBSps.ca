/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * What the card behind a carousel shows: the playlist name, the saved playlists, the crossfade time, the files and the
 * 24 slots.
 *
 * Why: the user asked for it (user, 2026-12-24: "this is where the play list management and file management should be",
 * "so a list of files and slots and the playlist name"). Used by: index.ts.
 */
import { SLOTS, readSaved } from './store';
import { SIDES, type Player } from './player';
import { isSample, sampleStatus } from '../../src/modules/sample-library';

export const escapeText = (text: string): string => text.replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]!));
export const pushKey = (action: string, text: string, lit = false): string => `<button type="button" class="wbs-key cr-key${lit ? ' active' : ''}" data-cr="${action}">${text}</button>`;

export function cardHtml(player: Player): string {
  const saved = Object.keys(readSaved()).sort().map((name) => pushKey(`open:${escapeText(name)}`, escapeText(name), name === player.name)).join('');
  const files = player.library.map((cart) => `<li><span>${escapeText(cart.name)}</span>${pushKey(`put:${cart.identifier}`, 'PUT')}${isSample(cart.identifier) ? '' : pushKey(`delete:${cart.identifier}`, 'DELETE')}</li>`).join('');
  const playing = new Set(SIDES.filter((side) => player.decks[side].source).map((side) => player.decks[side].slot));
  const slots = Array.from({ length: SLOTS }, (_, slot) => {
    const cart = player.carts[slot];
    return `<li${playing.has(slot) ? ' class="on"' : ''}><b>${slot + 1}</b><span>${cart ? escapeText(cart.name) : '—'}</span>${cart ? `${pushKey(`up:${slot}`, '▲')}${pushKey(`down:${slot}`, '▼')}${pushKey(`out:${slot}`, '✕')}` : ''}</li>`;
  }).join('');
  return `<div class="cr-board">
    <div class="cr-row"><label>PLAYLIST NAME <input type="text" data-cr-name value="${escapeText(player.name)}" maxlength="32"></label>${pushKey('save', 'SAVE')}
      ${pushKey('forget', 'DELETE PLAYLIST')}
      <span>CROSS FADE</span>${pushKey('fade:-1', '−')}<span class="cr-screen">${player.crossfade} s</span>${pushKey('fade:1', '+')}</div>
    <div class="cr-row">SAVED ${saved || '<span>NONE YET</span>'}</div>
    <div class="cr-columns">
      <div class="cr-files"><div class="cr-row">FILES ${player.library.length}${pushKey('add', 'ADD WAVE FILES')}</div><ol class="cr-list">${files || '<li>ADD YOUR WAVE FILES</li>'}</ol></div>
      <div class="cr-slots"><div class="cr-row">SLOTS ${player.carts.length} OF ${SLOTS}</div><ol class="cr-list">${slots}</ol></div>
    </div>
    <div class="cr-screen">${escapeText(player.message || sampleStatus().message || player.name)}</div>
  </div>`;
}
