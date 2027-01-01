/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The CAROUSEL view: four carousels, each one module two wide, with the VU (volume unit) meters of its two decks, its
 * drum and its keys. The PLAYLIST key opens its card (card.ts): the files, the slots and the playlist name.
 *
 * Why: the user asked for it (user, 2026-12-24: "flanked by vu meters and srtart stop advance next start a start b load
 * a load b unload a unload", then "make it smakker and have 4 per bucket"). Used by: the XTM (Ward-Beck XTM console) in src/app.ts.
 */
import { installKnobDefs } from '../../src/modules/insert-rack';
import { squareVuSvg, sqvuNeedle, moveDial } from '../../src/modules/square-vu';
import { shownFrames, onShown } from '../../src/modules/visible-loop';
import { boardSource, boardChanged, openBoardOf, type Held } from '../../src/modules/board-parts';
import { cardHtml, pushKey } from './card';
import { Player, SIDES, carouselPlayer, keepSounds, labelCart, moveCart, type Side } from './player';
import { closeLabel, labelCarts, openLabel, type LabelStore } from './big-label';
import { shownName } from './labels';
import { dragCarts, placeOf } from './drag';
import type { Place } from './order';
import { drumSvg } from './drum';
import { patchCarousels } from './patch';
import { tapBase } from '../../src/core/tap-base';
import { SLOTS, PLAYERS } from './store';
import { loadSamples, onSamples, sampleStatus } from '../../src/modules/sample-library';
import { maskingTape } from '../../src/modules/masking-tape';
import './carousel.css';
import { escapeMarkup } from '../../src/core/escape-markup';

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
/** The large label reads and writes the cart of a slot of any carousel. */
const LABELS: LabelStore = {
  cartAt: (place) => { const { carousel, slot } = placeOf(place); return carouselPlayer(carousel)?.carts[slot] ?? null; },
  change: labelCart,
};
/** The time between two steps of the drum as it comes home. */
const STEP_MILLISECONDS = 400;

/** One carousel: its player and its module in the rack. */
class Carousel {
  private player: Player;
  private drawn = '';
  readonly element = document.createElement('div');
  /** The card: the carousel whose slots it lists, and the cart that MOVE took. */
  private listed = 0;
  private picked: Place | null = null;

  constructor(bay: HTMLElement, private number: number) {
    this.element.className = 'ir-slot';
    this.element.dataset.rackUnits = '2';
    this.element.style.setProperty('--rack-units', '2');
    this.element.innerHTML = `<section class="wbs-mod ir-mod cr-mod" data-rack-units="2" style="--rack-units:2" aria-label="M749 carousel player ${number}">
      <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>M749</span></div>
      <div class="wbs-mod-grp cr-body">
        <div class="cr-decks">${SIDES.map((side) => `<div class="cr-deck"><div class="cr-vu" data-cr-vu="${side}" data-meter-flow="wbs-flow-carousel-${number}">${squareVuSvg(sqvuNeedle(), 'crop')}<div class="cr-left" title="What is left of the cart: half the bar is half the audio"><i data-cr-left="${side}"></i></div></div><div data-cr-deck="${side}"></div></div>`).join('')}</div>
        <div class="cr-screen cr-samples" data-cr-samples role="status" hidden></div>
        <div class="cr-middle" data-cr-middle></div>
        <input type="file" data-cr-files accept="audio/*,.wav" multiple hidden>
        <div class="cr-keys" data-cr-keys></div>
      </div>
      <div class="wbs-mod-does">CAROUSEL ${number}</div>
    </section>`;
    bay.append(this.element);
    this.player = new Player(number, () => this.render());
    this.element.addEventListener('click', (clickEvent) => this.clicked(clickEvent));
    this.element.addEventListener('change', (changeEvent) => this.changedField(changeEvent));
    dragCarts(this.element, (from, to) => { closeLabel(); moveCart(from, to); });
    labelCarts(this.element, LABELS);
    this.render();
  }

  private clicked(clickEvent: Event): void {
    const target = (clickEvent.target as HTMLElement).closest<HTMLElement>('[data-cr]');
    if (target) this.press(target.dataset.cr!);
  }
  private changedField(changeEvent: Event): void {
    const field = changeEvent.target as HTMLInputElement;
    if (field.matches('[data-cr-files]')) { void this.player.add([...field.files ?? []]); field.value = ''; }
    else if (field.matches('[data-cr-name]')) this.player.rename(field.value);
  }
  /** What the card behind this module shows and does. */
  held(): Held {
    return {
      model: 'M749', copy: this.number,
      open: async () => {
        this.listed = this.number;
        this.picked = null;
        return {
          parts: () => ({ circuit: cardHtml(this.player, carouselPlayer(this.listed) ?? this.player, this.picked) }),
          wire: (root) => {
            root.addEventListener('click', (clickEvent) => this.clicked(clickEvent));
            root.addEventListener('change', (changeEvent) => this.changedField(changeEvent));
            // a cart dragged over the key of a carousel shows the slots of that carousel
            dragCarts(root, (from, to) => { closeLabel(); moveCart(from, to); }, (element) => {
              const number = Number(element.closest('[data-cr-show]')?.getAttribute('data-cr-show'));
              if (number && number !== this.listed) this.list(number);
            });
          },
          levels: () => ({ online: true, in: null, out: SIDES.map((side) => this.player.volumeUnits(side) - 20), from: '', to: 'BROWSER' }),
        };
      },
    };
  }

  /** Shows the slots of carousel `number` in the card. */
  private list(number: number): void {
    this.listed = number;
    boardChanged();
  }
  /** MOVE takes a cart; HERE puts it in a slot, and HERE on its own slot (CANCEL) leaves it. */
  private pick(place: Place | null): void {
    this.picked = place;
    boardChanged();
  }

  private press(command: string): void {
    const action = command.split(':', 1)[0], argument = command.slice(action!.length + 1);
    const player = this.player, side = argument as Side;
    // a key can move or remove the cart that the label shows
    if (action !== 'label') closeLabel();
    if (action === 'start') void player.roll();
    else if (action === 'stop') player.stop();
    else if (action === 'speaker') player.toggleSpeaker();
    else if (action === 'advance') player.advance();
    else if (action === 'next') void player.next();
    else if (action === 'load') void player.load(side);
    else if (action === 'unload') player.unload(side);
    else if (action === 'play') player.start(side);
    else if (action === 'list') openBoardOf(this.element.querySelector<HTMLElement>('.cr-mod')!);
    // (the file input stands on the module: the card is drawn again while the file window is open)
    else if (action === 'add') this.element.querySelector<HTMLInputElement>('[data-cr-files]')?.click();
    else if (action === 'open') player.openPlaylist(argument);
    else if (action === 'put') (carouselPlayer(this.listed) ?? player).put(argument);
    else if (action === 'show') this.list(Number(argument));
    else if (action === 'label') {
      const row = document.querySelector(`.cr-board li[data-cr-place="${argument}"]`);
      if (row) openLabel(row, argument, LABELS);
    }
    else if (action === 'pick') this.pick(placeOf(argument));
    else if (action === 'here') { const from = this.picked; this.pick(null); if (from) moveCart(from, placeOf(argument)); }
    else if (action === 'keep') void keepSounds(argument || undefined);
    else if (action === 'delete') void player.deleteFile(argument);
    else if (action === 'out') { const place = placeOf(argument); carouselPlayer(place.carousel)?.takeOut(place.slot); }
    else if (action === 'up' || action === 'down') { const place = placeOf(argument); moveCart(place, { ...place, slot: place.slot + (action === 'up' ? -1 : 1) }); }
    else if (action === 'save') player.savePlaylist();
    else if (action === 'forget') player.deletePlaylist();
    else if (action === 'fade') player.setCrossfade(player.crossfade + Number(argument));
  }

  /* The slots the drum still stands short of its place. Why: on the first load the drum starts five back and steps
   * home (user, 2026-12-25: "these should start 5 positions back from 0 when loading for the first time then animate
   * 5 steps on load"). Only the drawing turns: the slot at the gate is the player's. */
  private stepsBehind = 5;

  /** True when the view was on screen one time: then the carousel may decode carts. */
  private shown = false;
  /** The sample tracks are wanted now: the view is on screen. */
  show(): void {
    this.shown = true;
    this.player.ready();
  }
  /** The loading state of the sample tracks, or why they are not there. Hidden when all are in memory. */
  showSamples(): void {
    const status = sampleStatus(), line = this.element.querySelector<HTMLElement>('[data-cr-samples]')!;
    line.hidden = status.state === 'idle' || status.state === 'ready';
    const text = status.state === 'loading' ? `LOADING SAMPLE TRACKS ${status.loaded}/${status.total || '…'}` : status.message;
    if (line.textContent !== text) line.textContent = text;
    line.title = text;
  }

  private turnDrum(): void {
    const rotor = this.element.querySelector<SVGGElement>('.cr-rotor');
    if (rotor) rotor.style.transform = `rotate(${(360 / SLOTS) * (this.player.turn - this.stepsBehind)}deg)`;
  }

  /** Steps the drum home, one slot at a time. Called one time, when the carousel first shows. */
  stepHome(): void {
    const timer = window.setInterval(() => {
      this.stepsBehind -= 1;
      this.turnDrum();
      if (!this.stepsBehind) window.clearInterval(timer);
    }, STEP_MILLISECONDS);
  }

  private render(): void {
    const player = this.player;
    for (const side of SIDES) {
      const deck = player.decks[side], letter = side.toUpperCase();
      const cart = deck.slot === null ? null : player.carts[deck.slot];
      const name = deck.slot === null ? 'NO CART' : cart ? shownName(cart) : '';
      this.element.querySelector(`[data-cr-deck="${side}"]`)!.innerHTML = `<div class="cr-screen"><span>${escapeMarkup(name)}</span><b data-cr-time="${side}">${clock(player.remaining(side))}</b></div>
        <div class="cr-label">${deck.slot === null ? '' : maskingTape(null, '', name, { seed: cart?.identifier ?? name, colour: cart?.colour })}</div>
        <div class="cr-transport">${pushKey(`load:${side}`, `LOAD ${letter}`, !!deck.sound && !deck.source)}${pushKey(`play:${side}`, `START ${letter}`, !!deck.source)}${pushKey(`unload:${side}`, `UNLOAD ${letter}`)}</div>`;
    }
    const middle = this.element.querySelector<HTMLElement>('[data-cr-middle]')!;
    // The drum is drawn again only for changed slots, so that its turn stays smooth.
    const slots = JSON.stringify(player.carts.map((cart) => cart && [cart.identifier, shownName(cart), cart.colour]));
    if (slots !== this.drawn || !middle.querySelector('.cr-drum')) { this.drawn = slots; middle.innerHTML = drumSvg(this.number, player.carts); }
    this.turnDrum();
    this.showSamples();
    if (this.shown) player.ready();
    this.element.querySelector('[data-cr-keys]')!.innerHTML = `${pushKey('start', 'START', player.running)}${pushKey('stop', 'STOP')}${pushKey('advance', 'ADVANCE')}${pushKey('next', 'NEXT')}${pushKey('list', 'PLAYLIST')}${pushKey('speaker', 'SPEAKER', player.speaker)}`;
    boardChanged();
  }

  paint(): void {
    for (const side of SIDES) {
      const needle = this.element.querySelector(`[data-cr-vu="${side}"] .ir-vusq-needle`);
      if (needle) moveDial(needle, this.player.volumeUnits(side));
      const left = this.element.querySelector<HTMLElement>(`[data-cr-left="${side}"]`), width = `scaleX(${this.player.shareLeft(side).toFixed(3)})`;
      if (left && left.style.transform !== width) left.style.transform = width;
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
    boardSource({ root: this.element, of: (moduleElement) => carousels.find((carousel) => carousel.element.contains(moduleElement))?.held() ?? null });
    shownFrames(this.element, () => carousels.forEach((carousel) => carousel.paint()));
    let stepped = false;
    onSamples(() => carousels.forEach((carousel) => carousel.showSamples()));
    onShown(this.element, (shown) => {
      if (!shown) return;
      void patchCarousels(tapBase());
      // the sample tracks come when the carts are on screen; a track that did not come is tried again at each showing
      void loadSamples().then(() => carousels.forEach((carousel) => carousel.show()));
      if (stepped) return;
      stepped = true;
      carousels.forEach((carousel) => carousel.stepHome());
    });
    return this;
  }
}
