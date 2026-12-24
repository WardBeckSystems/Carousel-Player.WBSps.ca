/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The CAROUSEL view: deck A, the carousel (four modules wide), deck B and the playlist.
 *
 * Why: the user asked for it (user, 2026-12-24: "this animated cart player is 4 modules wide. then it is flanked by vu
 * meters and srtart stop advance next start a start b load a load b unload a unload"). Used by: the XTM (Ward-Beck XTM console) in src/app.ts.
 */
import { installKnobDefs } from '../../src/modules/insert-rack';
import { squareVuSvg, moveDial } from '../../src/modules/square-vu';
import { shownFrames } from '../../src/modules/visible-loop';
import { Player, SIDES, type Side } from './player';
import { drumSvg } from './drum';
import { SLOTS } from './store';
import './carousel.css';

const escapeText = (text: string): string => text.replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]!));
const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const pushKey = (action: string, text: string, lit = false): string => `<button type="button" class="wbs-key cr-key${lit ? ' active' : ''}" data-cr="${action}">${text}</button>`;

function moduleHtml(units: number, model: string, does: string, body: string): string {
  return `<div class="ir-slot" data-rack-units="${units}" style="--rack-units:${units}">
    <section class="wbs-mod ir-mod cr-mod" data-rack-units="${units}" style="--rack-units:${units}" aria-label="${model} ${does}">
      <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>${model}</span></div>
      <div class="wbs-mod-grp cr-body">${body}</div>
      <div class="wbs-mod-does">${does}</div>
    </section></div>`;
}

export class CarouselView {
  private player = new Player(() => this.render());
  private drawn = '';
  constructor(private element: HTMLElement) {}

  build(): this {
    installKnobDefs();
    this.element.addEventListener('click', (clickEvent) => {
      const target = (clickEvent.target as HTMLElement).closest<HTMLElement>('[data-cr]');
      if (target) this.press(target.dataset.cr!);
    });
    this.element.addEventListener('change', (changeEvent) => {
      const input = changeEvent.target as HTMLInputElement;
      if (input.matches('[data-cr-files]')) { void this.player.add([...input.files ?? []]); input.value = ''; }
    });
    this.render();
    shownFrames(this.element, () => this.paint());
    return this;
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
    else if (action === 'add') this.element.querySelector<HTMLInputElement>('[data-cr-files]')?.click();
    else if (action === 'remove') void player.remove(slot);
    else if (action === 'up') player.move(slot, -1);
    else if (action === 'down') player.move(slot, 1);
    else if (action === 'fade') player.setCrossfade(player.crossfade + slot);
  }

  private deckHtml(side: Side): string {
    const deck = this.player.decks[side], letter = side.toUpperCase();
    const name = deck.slot === null ? 'NO CART' : this.player.carts[deck.slot]?.name ?? '';
    return moduleHtml(1, `M749${letter}`, `DECK ${letter}`, `
      <div class="cr-vu" data-cr-vu="${side}">${squareVuSvg()}</div>
      <div class="cr-screen">${escapeText(name)}</div>
      <div class="cr-screen cr-time" data-cr-time="${side}">0:00</div>
      ${pushKey(`load:${side}`, `LOAD ${letter}`, !!deck.sound && !deck.source)}
      ${pushKey(`play:${side}`, `START ${letter}`, !!deck.source)}
      ${pushKey(`unload:${side}`, `UNLOAD ${letter}`)}`);
  }

  private render(): void {
    const player = this.player;
    // The drum is drawn again only for a changed playlist, so that its turn stays smooth.
    const playlist = JSON.stringify(player.carts.map((cart) => cart.identifier));
    if (playlist !== this.drawn) {
      this.drawn = playlist;
      this.element.innerHTML = `<div class="wbs-bay ir-bay cr-bay">
        <div class="cr-host" data-cr-deck="a"></div>
        ${moduleHtml(4, 'M749', 'OVERNIGHT PLAYER', `${drumSvg(player.carts)}<div class="cr-keys" data-cr-keys></div>`)}
        <div class="cr-host" data-cr-deck="b"></div>
        <div class="cr-host" data-cr-list></div>
      </div>`;
    }
    SIDES.forEach((side) => { this.element.querySelector(`[data-cr-deck="${side}"]`)!.innerHTML = this.deckHtml(side); });
    this.element.querySelector('[data-cr-keys]')!.innerHTML = `${pushKey('start', 'START', player.running)}${pushKey('stop', 'STOP')}${pushKey('advance', 'ADVANCE')}${pushKey('next', 'NEXT')}`;
    const rows = player.carts.map((cart, slot) => `<li><span>${slot + 1} ${escapeText(cart.name)}</span>${pushKey(`up:${slot}`, '▲')}${pushKey(`down:${slot}`, '▼')}${pushKey(`remove:${slot}`, '✕')}</li>`).join('');
    this.element.querySelector('[data-cr-list]')!.innerHTML = moduleHtml(2, 'M749P', 'PLAYLIST', `
      <div class="cr-row">${pushKey('add', 'ADD WAVE FILES')}<input type="file" data-cr-files accept="audio/*,.wav" multiple hidden></div>
      <div class="cr-row">CROSS FADE ${pushKey('fade:-1', '−')}<span class="cr-screen">${player.crossfade} s</span>${pushKey('fade:1', '+')}</div>
      <ol class="cr-list">${rows || `<li>ADD UP TO ${SLOTS} FILES</li>`}</ol>
      <div class="cr-screen">${escapeText(player.message || `${player.carts.length} OF ${SLOTS} CARTS`)}</div>`);
    this.element.querySelector<SVGGElement>('.cr-rotor')!.style.transform = `rotate(${(360 / SLOTS) * player.turn}deg)`;
  }

  private paint(): void {
    for (const side of SIDES) {
      const needle = this.element.querySelector(`[data-cr-vu="${side}"] .ir-vusq-needle`);
      if (needle) moveDial(needle, this.player.volumeUnits(side));
      const time = this.element.querySelector(`[data-cr-time="${side}"]`);
      const text = clock(this.player.remaining(side));
      if (time && time.textContent !== text) time.textContent = text;
    }
  }
}
