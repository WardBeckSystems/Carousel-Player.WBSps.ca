/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The CAROUSEL view: four carousels, each one module two wide, with the VU (volume unit) meters of its two decks, its
 * drum, its keys, and its playlist behind the PLAYLIST key.
 *
 * Why: the user asked for it (user, 2026-12-24: "flanked by vu meters and srtart stop advance next start a start b load
 * a load b unload a unload", then "make it smakker and have 4 per bucket"). Used by: the XTM (Ward-Beck XTM console) in src/app.ts.
 */
import { installKnobDefs } from '../../src/modules/insert-rack';
import { squareVuSvg, sqvuNeedle, moveDial } from '../../src/modules/square-vu';
import { shownFrames } from '../../src/modules/visible-loop';
import { Player, SIDES, type Side } from './player';
import { drumSvg } from './drum';
import { SLOTS, PLAYERS } from './store';
import './carousel.css';

const escapeText = (text: string): string => text.replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]!));
const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const pushKey = (action: string, text: string, lit = false): string => `<button type="button" class="wbs-key cr-key${lit ? ' active' : ''}" data-cr="${action}">${text}</button>`;

/** One carousel: its player and its module in the rack. */
class Carousel {
  private player: Player;
  private drawn = '';
  private listed = false;
  private element = document.createElement('div');

  constructor(bay: HTMLElement, private number: number) {
    this.element.className = 'ir-slot';
    this.element.dataset.rackUnits = '2';
    this.element.style.setProperty('--rack-units', '2');
    this.element.innerHTML = `<section class="wbs-mod ir-mod cr-mod" data-rack-units="2" style="--rack-units:2" aria-label="M749 carousel player ${number}">
      <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>M749</span></div>
      <div class="wbs-mod-grp cr-body">
        <div class="cr-decks">${SIDES.map((side) => `<div class="cr-deck"><div class="cr-vu" data-cr-vu="${side}">${squareVuSvg(sqvuNeedle(), 'crop')}</div><div data-cr-deck="${side}"></div></div>`).join('')}</div>
        <div class="cr-middle" data-cr-middle></div>
        <input type="file" data-cr-files accept="audio/*,.wav" multiple hidden>
        <div class="cr-keys" data-cr-keys></div>
      </div>
      <div class="wbs-mod-does">CAROUSEL ${number}</div>
    </section>`;
    bay.append(this.element);
    this.player = new Player(number, () => this.render());
    this.element.addEventListener('click', (clickEvent) => {
      const target = (clickEvent.target as HTMLElement).closest<HTMLElement>('[data-cr]');
      if (target) this.press(target.dataset.cr!);
    });
    this.element.addEventListener('change', (changeEvent) => {
      const input = changeEvent.target as HTMLInputElement;
      if (input.matches('[data-cr-files]')) { void this.player.add([...input.files ?? []]); input.value = ''; }
    });
    this.render();
  }

  private press(command: string): void {
    const [action, argument] = command.split(':');
    const player = this.player, side = argument as Side, slot = Number(argument);
    if (action === 'start') void player.roll();
    else if (action === 'stop') player.stop();
    else if (action === 'advance') player.advance();
    else if (action === 'next') void player.next();
    else if (action === 'load') void player.load(side);
    else if (action === 'unload') player.unload(side);
    else if (action === 'play') player.start(side);
    else if (action === 'list') { this.listed = !this.listed; this.drawn = ''; this.render(); }
    else if (action === 'add') this.element.querySelector<HTMLInputElement>('[data-cr-files]')?.click();
    else if (action === 'remove') void player.remove(slot);
    else if (action === 'up') player.move(slot, -1);
    else if (action === 'down') player.move(slot, 1);
    else if (action === 'fade') player.setCrossfade(player.crossfade + slot);
  }

  private render(): void {
    const player = this.player;
    for (const side of SIDES) {
      const deck = player.decks[side], letter = side.toUpperCase();
      const name = deck.slot === null ? 'NO CART' : player.carts[deck.slot]?.name ?? '';
      this.element.querySelector(`[data-cr-deck="${side}"]`)!.innerHTML = `<div class="cr-screen"><span>${escapeText(name)}</span><b data-cr-time="${side}">${clock(player.remaining(side))}</b></div>
        <div class="cr-transport">${pushKey(`load:${side}`, `LOAD ${letter}`, !!deck.sound && !deck.source)}${pushKey(`play:${side}`, `START ${letter}`, !!deck.source)}${pushKey(`unload:${side}`, `UNLOAD ${letter}`)}</div>`;
    }
    const middle = this.element.querySelector<HTMLElement>('[data-cr-middle]')!;
    if (this.listed) {
      const rows = player.carts.map((cart, slot) => `<li><span>${slot + 1} ${escapeText(cart.name)}</span>${pushKey(`up:${slot}`, '▲')}${pushKey(`down:${slot}`, '▼')}${pushKey(`remove:${slot}`, '✕')}</li>`).join('');
      middle.innerHTML = `<div class="cr-row">${pushKey('add', 'ADD WAVE FILES')}CROSS FADE ${pushKey('fade:-1', '−')}<span class="cr-screen">${player.crossfade} s</span>${pushKey('fade:1', '+')}</div>
        <ol class="cr-list">${rows || `<li>ADD UP TO ${SLOTS} FILES</li>`}</ol>
        <div class="cr-screen">${escapeText(player.message || `${player.carts.length} OF ${SLOTS} CARTS`)}</div>`;
    } else {
      // The drum is drawn again only for a changed playlist, so that its turn stays smooth.
      const playlist = JSON.stringify(player.carts.map((cart) => cart.identifier));
      if (playlist !== this.drawn || !middle.querySelector('.cr-drum')) { this.drawn = playlist; middle.innerHTML = drumSvg(player.carts); }
      middle.querySelector<SVGGElement>('.cr-rotor')!.style.transform = `rotate(${(360 / SLOTS) * player.turn}deg)`;
    }
    this.element.querySelector('[data-cr-keys]')!.innerHTML = `${pushKey('start', 'START', player.running)}${pushKey('stop', 'STOP')}${pushKey('advance', 'ADVANCE')}${pushKey('next', 'NEXT')}${pushKey('list', 'PLAYLIST', this.listed)}`;
  }

  paint(): void {
    for (const side of SIDES) {
      const needle = this.element.querySelector(`[data-cr-vu="${side}"] .ir-vusq-needle`);
      if (needle) moveDial(needle, this.player.volumeUnits(side));
      const time = this.element.querySelector(`[data-cr-time="${side}"]`);
      const text = clock(this.player.remaining(side));
      if (time && time.textContent !== text) time.textContent = text;
    }
  }
}

export class CarouselView {
  constructor(private element: HTMLElement) {}

  build(): this {
    installKnobDefs();
    this.element.innerHTML = '<div class="wbs-bay ir-bay cr-bay"></div>';
    const carousels = Array.from({ length: PLAYERS }, (_, index) => new Carousel(this.element.firstElementChild as HTMLElement, index + 1));
    shownFrames(this.element, () => carousels.forEach((carousel) => carousel.paint()));
    return this;
  }
}
