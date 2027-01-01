/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The two decks and the overnight rotation: load, start, stop and unload a cart, cross fade from one deck to the other,
 * and move a cart between the slots of the four carousels. The carts play in order to a blank space; there the cart
 * plays to its end, and the next two carts are loaded before the first starts (XTM (Ward-Beck XTM console) #360).
 *
 * Why: the user asked for it (user, 2026-12-24: "a loaded up rotation of wave files that play with cross fades --- the
 * overnight DJ"). The sound plays in this browser. Used by: index.ts.
 */
import { readLibrary, saveCart, removeCart, onLibrary, libraryChanged, readOrder, saveOrder, readSet, saveSet, readSaved, writeSaved, readCrossfade, saveCrossfade, readStocked, saveStocked, readSpeaker, saveSpeaker, readLabels, saveLabels, type Cart } from './store';
import { changeLabel, labelled, shownName, type Label } from './labels';
import { SLOTS, PLAYERS, blankInPlaylists, followsDirectly, freeSlot, occupiedAfter, occupiedFrom, STOCK_RUN, stockOrder, swapPlaces, type Order, type Place } from './order';
import { isSample, onSamples, sampleFile, sampleList, sampleName } from '../../src/modules/sample-library';
import { TabUplink } from '../../src/modules/tab-uplink';
import { tapBase } from '../../src/core/tap-base';
import { decodeCart } from './decoded';
import { fetchKept, forgetKept, keepCart, readKept } from './keep';

export type Side = 'a' | 'b';
export const SIDES: Side[] = ['a', 'b'];
const otherSide = (side: Side): Side => (side === 'a' ? 'b' : 'a');
/** One deck: the slot and the file of its cart (null: empty) and its sound. `queued`: the rotation put the cart there. */
export interface Deck {
  slot: number | null; identifier: string | null; queued: boolean; sound: AudioBuffer | null; source: AudioBufferSourceNode | null;
  gain: GainNode | null; analyser: AnalyserNode | null; startedAt: number; handedOver: boolean;
}
const emptyDeck = (): Deck => ({ slot: null, identifier: null, queued: false, sound: null, source: null, gain: null, analyser: null, startedAt: 0, handedOver: false });

/** The four carousels, by number: a cart moves from one to another, and they share the playlist. */
const carousels = new Map<number, Player>();
const eachCarousel = (action: (player: Player) => void): void => carousels.forEach(action);
export const carouselPlayer = (number: number): Player | undefined => carousels.get(number);

/** Writes a name, alias or colour of a file. It follows the file to each carousel; no deck stops. */
export function labelCart(identifier: string, change: Label): void {
  saveLabels(changeLabel(readLabels(), identifier, change));
  eachCarousel((player) => player.relabel());
}

/** Gives the sound `identifier` to the Audio Tap, or without it each sound that is only in this browser, one after the other. */
export async function keepSounds(identifier?: string): Promise<void> {
  for (const cart of await readLibrary()) {
    if (identifier === undefined || cart.identifier === identifier) await keepCart(cart, () => eachCarousel((player) => player.relabel()));
  }
}

/** Reads a kept sound from the Audio Tap, and puts it in this browser again as a copy. */
async function bringBack(identifier: string): Promise<Blob> {
  const file = await fetchKept(identifier), kept = readKept()[identifier];
  // the user can have deleted it meanwhile; a full browser plays it without a copy
  if (kept) await saveCart({ identifier, name: kept.name, file }).then(libraryChanged, () => {});
  return file;
}

/** Writes the four play orders as the saved playlist of the set, when the set is one. */
function keepPlaylist(): void {
  const { name, linked } = readSet();
  if (linked) writeSaved({ ...readSaved(), [name]: { orders: Array.from({ length: PLAYERS }, (_, index) => readOrder(index + 1)) } });
}
/**
 * Moves a cart to any slot of any carousel; a cart that is there takes its old place. The rotation goes on. A cart that
 * is on a deck stays: the move does nothing and both carousels say why.
 */
export function moveCart(from: Place, to: Place): boolean {
  const places = [from, to];
  const onDeck = places.find((place) => carousels.get(place.carousel)?.holds(place.slot));
  if (onDeck) {
    for (const place of places) carousels.get(place.carousel)?.say(`CAROUSEL ${onDeck.carousel} SLOT ${onDeck.slot + 1} IS ON A DECK`);
    return false;
  }
  const orders: Record<number, Order> = { [from.carousel]: readOrder(from.carousel) };
  orders[to.carousel] ??= readOrder(to.carousel);
  if (!swapPlaces(orders, from, to)) return false;
  for (const [number, order] of Object.entries(orders)) saveOrder(Number(number), order);
  keepPlaylist();
  for (const number of Object.keys(orders)) {
    const player = carousels.get(Number(number));
    if (player) { player.message = ''; player.refresh(); }
  }
  return true;
}

export class Player {
  /** The carts in the slots, slot 1 first; null is a blank space. */
  carts: (Cart | null)[] = [];
  library: Cart[] = [];
  /** The files as they are kept, before their labels. */
  private files: Cart[] = [];
  decks: Record<Side, Deck> = { a: emptyDeck(), b: emptyDeck() };
  /** The turn of the drum, in slots; it only counts up, so that the drum always turns one way. */
  turn = 0;
  running = false;
  crossfade: number;
  message = '';
  /** True when this carousel sounds on the speakers of this computer. */
  speaker: boolean;
  private context: AudioContext | null = null;
  /** The sum of the two decks: to the speakers (when `speaker`), and to the feed of the Audio Tap. */
  private bus: GainNode | null = null;
  private feed: MediaStreamAudioDestinationNode | null = null;
  private uplink: TabUplink;
  private samples = new Float32Array(2048);
  /** The slot of the cart that started last: the rotation goes on after it. */
  private lastPlayed = 0;
  /** Set while the rotation loads the carts that it starts next, one object for each load: STOP drops it. */
  private loading: object | null = null;
  /** The slot of the last cart that did not decode. */
  private undecodable: number | null = null;
  constructor(readonly number: number, private changed: () => void) {
    carousels.set(number, this);
    this.crossfade = readCrossfade(number);
    this.speaker = readSpeaker(number);
    this.uplink = new TabUplink(tapBase, `/api/ingest/carousel-${number}`);
    onLibrary(() => void this.reload());
    // a new list of samples: stock the free slots, then draw the names again
    let listed = 0;
    onSamples(() => {
      if (sampleList().length === listed) return;
      listed = sampleList().length;
      this.stock();
      void this.reload();
    });
    this.stock();
    void this.reload();
    setInterval(() => void this.watch(), 200);
  }
  /** The slot at the gate, where a deck takes its cart from. */
  get gate(): number { return ((this.turn % SLOTS) + SLOTS) % SLOTS; }
  /** The name of the playlist of the set of carousels. */
  get name(): string { return readSet().name; }
  /** True when a deck holds the cart of this slot, or loads it. */
  holds(slot: number): boolean { return SIDES.some((side) => this.decks[side].slot === slot); }
  say(message: string): void { this.message = message; this.changed(); }

  private audio(): AudioContext {
    if (!this.context) {
      this.context = new AudioContext();
      this.bus = this.context.createGain();
      this.feed = this.context.createMediaStreamDestination();
      this.bus.connect(this.feed);
      if (this.speaker) this.bus.connect(this.context.destination);
    }
    void this.context.resume();
    return this.context;
  }
  /** SPEAKER: the only way from this carousel to the sound card of this computer. */
  toggleSpeaker(): void {
    this.speaker = !this.speaker;
    saveSpeaker(this.number, this.speaker);
    if (this.bus && this.context) {
      if (this.speaker) this.bus.connect(this.context.destination);
      else this.bus.disconnect(this.context.destination);
    }
    this.changed();
  }
  /** Sends this carousel to its ingest of the Audio Tap (the flow wbs-flow-carousel-<n>, for the router), when a Tap takes it. */
  private async send(): Promise<void> {
    if (this.uplink.sending || !this.feed) return;
    try {
      if ((await fetch(`${tapBase()}/api/ingest/carousel-${this.number}`, { cache: 'no-store' })).ok && this.feed) this.uplink.sync(this.feed.stream);
    } catch { /* no Audio Tap: the carousel plays in this page only */ }
  }
  /**
   * Puts the sample tracks in the free slots after the last cart, one time: five carts, then a space (user,
   * 2026-12-28: "only populate 5 then a space"). The four carousels start five tracks apart, so they do not play the
   * same one. A cart of the user stays in its slot.
   */
  private stock(): void {
    const samples = sampleList();
    if (!samples.length || readStocked(this.number)) return;
    const order = readOrder(this.number);
    // a carousel that holds only sample tracks is laid out again from the first slot
    if (order.every((held) => held === null || isSample(held))) order.fill(null);
    stockOrder(order, samples.map((sample) => sample.identifier), (this.number - 1) * STOCK_RUN);
    saveOrder(this.number, order);
    saveStocked(this.number);
  }
  /** Reads the files and the play order again. */
  private async reload(): Promise<void> {
    const local = await readLibrary();
    // a kept sound stays in the list when this browser has lost its copy
    const away = Object.entries(readKept()).filter(([identifier]) => !local.some((cart) => cart.identifier === identifier)).map(([identifier, { name }]) => ({ identifier, name }));
    this.files = [...local, ...away, ...sampleList().map((sample) => ({ identifier: sample.identifier, name: sample.name }))];
    this.refresh();
  }
  /** Reads the files of the list and of the slots, each with its label. */
  private readCarts(): void {
    const labels = readLabels();
    this.library = this.files.map((file) => labelled(file, labels));
    this.carts = readOrder(this.number).map((identifier) => (identifier === null ? null
      : this.library.find((cart) => cart.identifier === identifier) ?? (isSample(identifier) ? labelled({ identifier, name: sampleName(identifier) }, labels) : null)));
  }
  /** Draws the labels as they are now. The slots hold the same files, so no deck is loaded or unloaded. */
  relabel(): void {
    this.readCarts();
    this.changed();
  }
  /**
   * Draws the play order as it is now. A file that is gone leaves a blank space; a sample track keeps its slot. A deck
   * whose slot holds another cart now is unloaded.
   */
  refresh(): void {
    this.readCarts();
    for (const side of SIDES) {
      const { slot, identifier } = this.decks[side];
      if (slot !== null && this.carts[slot]?.identifier !== identifier) this.unload(side);
    }
    this.changed();
    // a move can put another cart next in turn: the second deck takes it
    const playing = this.playing();
    if (!this.running || !playing) return;
    // a cart that the user loaded on the other deck stays
    const idle = this.decks[otherSide(playing)];
    if (idle.slot === null || idle.queued) void this.queue(otherSide(playing), this.decks[playing].slot!);
  }
  /** Stops and takes the carts off the decks. */
  private empty(): void {
    this.running = false;
    this.loading = null;
    SIDES.forEach((side) => this.unload(side));
  }
  private keep(order: Order): void {
    saveOrder(this.number, order);
    this.refresh();
  }
  /** Keeps new files, and puts each in the next free slot. */
  async add(files: File[]): Promise<void> {
    const carts = [];
    for (const file of files) {
      const cart = { identifier: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''), file };
      await saveCart(cart);
      carts.push(cart);
    }
    const order = readOrder(this.number);
    for (const cart of carts) {
      const slot = freeSlot(order);
      if (slot !== null) order[slot] = cart.identifier;
    }
    saveOrder(this.number, order);
    libraryChanged();
  }
  /** Puts a kept file in the next free slot. */
  put(identifier: string): void {
    if (!this.library.some((candidate) => candidate.identifier === identifier)) return;
    const order = readOrder(this.number), slot = freeSlot(order);
    if (slot === null) { this.say(`THE CAROUSEL HOLDS ${SLOTS} CARTS`); return; }
    order[slot] = identifier;
    this.keep(order);
  }
  /** Takes the cart out of its slot, which stays blank. The file stays. */
  takeOut(slot: number): void {
    if (!this.carts[slot]) return;
    if (this.holds(slot)) { this.say(`SLOT ${slot + 1} IS ON A DECK`); return; }
    const order = readOrder(this.number);
    order[slot] = null;
    this.keep(order);
  }
  /** Removes the file from this browser, and never from the Audio Tap; its slots in each carousel and saved playlist become blank. */
  async deleteFile(identifier: string): Promise<void> {
    await removeCart(identifier);
    forgetKept(identifier);
    const labels = readLabels();
    delete labels[identifier];
    saveLabels(labels);
    for (let number = 1; number <= PLAYERS; number++) saveOrder(number, readOrder(number).map((held) => (held === identifier ? null : held)));
    writeSaved(blankInPlaylists(readSaved(), identifier));
    libraryChanged();
  }
  /** Gives the set of carousels another playlist name. */
  rename(name: string): void {
    const cleaned = name.replace(/:/g, ' ').trim();
    if (cleaned && cleaned !== this.name) saveSet({ name: cleaned, linked: false });
    eachCarousel((player) => player.changed());
  }
  /** Saves the play orders of the four carousels, blank spaces included, under the name of the set. */
  savePlaylist(): void {
    saveSet({ name: this.name, linked: true });
    keepPlaylist();
    this.say(`SAVED ${this.name}`);
  }
  /**
   * Puts a saved playlist in the carousels: each carousel whose play order changes stops and takes it. A playlist of one
   * carousel (saved before the set had one) opens in this carousel only.
   */
  openPlaylist(name: string): void {
    const playlist = readSaved()[name];
    if (!playlist) return;
    saveSet({ name, linked: 'orders' in playlist });
    const changes: [Player | undefined, Order | undefined][] = 'orders' in playlist
      ? playlist.orders.map((order, index) => [carousels.get(index + 1), order]) : [[this, playlist.order]];
    for (const [player, order] of changes) {
      if (!player || !order || JSON.stringify(order) === JSON.stringify(readOrder(player.number))) continue;
      player.empty();
      player.keep(order);
    }
    eachCarousel((player) => player.changed());
  }
  deletePlaylist(): void {
    const playlists = readSaved();
    delete playlists[this.name];
    writeSaved(playlists);
    saveSet({ name: this.name, linked: false });
    this.say(`DELETED ${this.name}`);
  }
  setCrossfade(seconds: number): void {
    this.crossfade = Math.max(0, Math.min(12, seconds));
    saveCrossfade(this.number, this.crossfade);
    this.changed();
  }
  /** Turns the drum one slot. */
  advance(): void { this.turn += 1; this.changed(); }
  /** Turns the drum forward to `slot`. */
  private turnTo(slot: number): void { this.turn += (slot - this.gate + SLOTS) % SLOTS; }
  /** The deck that plays and is not fading out. */
  private playing(): Side | undefined { return SIDES.find((side) => this.decks[side].source && !this.decks[side].handedOver); }

  /** Gives the decoded sound of a cart. A cart that two carousels hold is decoded one time. */
  private decode(cart: Cart): Promise<AudioBuffer> {
    return decodeCart(cart.identifier, async () => cart.file ?? (isSample(cart.identifier) ? sampleFile(cart.identifier) : bringBack(cart.identifier)));
  }
  /** Decodes the first cart from the gate and the one after it, so that LOAD and the next cross fade have no wait. */
  ready(): void {
    const first = occupiedFrom(this.carts, this.gate);
    if (first === null) return;
    for (const slot of [first, occupiedAfter(this.carts, first)!]) void this.decode(this.carts[slot]!).catch(() => {});
  }

  /** Puts the cart of `slot` (the gate) on a deck. Gives false when the deck does not hold it after all. */
  async load(side: Side, slot = this.gate, queued = false): Promise<boolean> {
    const cart = this.carts[slot];
    if (this.decks[side].source) return false;
    if (!cart) { this.say(`SLOT ${slot + 1} IS EMPTY`); return false; }
    // the slot is on a deck from now on, so that a move leaves it where it is
    const deck: Deck = { ...emptyDeck(), slot, identifier: cart.identifier, queued };
    this.decks[side] = deck;
    this.message = '';
    this.changed();
    try {
      this.audio();
      const sound = await this.decode(cart);
      if (this.decks[side] !== deck) return false;
      deck.sound = sound;
    } catch (problem) {
      // without a copy in this browser, the reason is the Audio Tap and not the sound
      const reason = !cart.file && readKept()[cart.identifier] && problem instanceof Error ? `: ${problem.message}` : '';
      if (this.decks[side] === deck) { this.decks[side] = emptyDeck(); this.undecodable = slot; this.say(`CANNOT PLAY ${shownName(cart)}${reason}`); }
      return false;
    }
    this.changed();
    return true;
  }
  /** Puts the cart that follows `after` on the idle deck, ready to start. */
  private async queue(side: Side, after: number): Promise<void> {
    const slot = occupiedAfter(this.carts, after), deck = this.decks[side];
    if (slot === null || deck.source || deck.slot === slot) return;
    await this.load(side, slot, true);
  }
  unload(side: Side): void {
    this.fadeOut(side, 0);
    this.decks[side] = emptyDeck();
    if (!this.running && !SIDES.some((other) => this.decks[other].source)) this.uplink.sync(null);
    this.changed();
  }
  start(side: Side, fadeSeconds = 0): void {
    const deck = this.decks[side];
    if (!deck.sound || deck.source) return;
    const context = this.audio(), source = context.createBufferSource(), gain = context.createGain(), analyser = context.createAnalyser();
    source.buffer = deck.sound;
    gain.gain.setValueAtTime(fadeSeconds ? 0 : 1, context.currentTime);
    gain.gain.linearRampToValueAtTime(1, context.currentTime + fadeSeconds);
    source.connect(gain).connect(analyser).connect(this.bus!);
    void this.send();
    Object.assign(deck, { source, gain, analyser, startedAt: context.currentTime, handedOver: false, queued: false });
    this.lastPlayed = deck.slot!;
    source.onended = () => { if (this.decks[side].source === source) this.ended(side); };
    source.start();
    this.changed();
  }
  /** A cart came to its end: its deck takes the cart after the one that plays, or the rotation goes on. */
  private ended(side: Side): void {
    this.unload(side);
    if (!this.running) return;
    const playing = this.playing();
    if (playing) void this.queue(side, this.decks[playing].slot!);
    else void this.follow();
  }
  private fadeOut(side: Side, seconds: number): void {
    const { source, gain } = this.decks[side];
    if (!source || !gain || !this.context) return;
    const now = this.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
    source.stop(now + seconds);
  }
  /** START of the rotation: the first cart from the gate plays (or the cart already on deck A), and the rest follow. */
  async roll(): Promise<void> {
    this.running = true;
    if (SIDES.some((side) => this.decks[side].source)) {
      // the user started a deck: the rotation goes on after it, and the other deck takes the next cart
      this.changed();
      const playing = this.playing();
      if (playing) await this.queue(otherSide(playing), this.decks[playing].slot!);
      return;
    }
    const loaded = this.decks.a.sound ? this.decks.a.slot : null;
    await this.begin(loaded ?? occupiedFrom(this.carts, this.gate));
  }
  /** After a blank space, or a cart that ran out before the next was ready: the next cart of the play order. */
  private follow(): Promise<void> {
    return this.begin(occupiedAfter(this.carts, this.lastPlayed));
  }
  /** Turns the drum to `slot`, loads that cart on a deck and the one after it on the other, then starts the first. */
  private async begin(slot: number | null): Promise<void> {
    if (this.loading) return;
    if (slot === null) { this.running = false; this.say('THE CAROUSEL IS EMPTY'); return; }
    const run = {};
    this.loading = run;
    // the user took the cart off its deck while the carts loaded: the rotation goes on after it (or with it, when the
    // user loads it again)
    const goOn = (): void => { this.lastPlayed = this.holds(slot) ? (slot + SLOTS - 1) % SLOTS : slot; };
    try {
      const ready = SIDES.find((side) => this.decks[side].slot === slot && this.decks[side].sound);
      const side = ready ?? 'a';
      this.turnTo(slot);
      this.changed();
      if (!ready) {
        this.undecodable = null;
        const loaded = await this.load(side, slot, true);
        // STOP while the cart loaded: a new START has a load of its own
        if (this.loading !== run) return;
        if (!loaded) {
          if (this.undecodable === slot) this.running = false;
          else goOn();
          this.changed();
          return;
        }
      }
      await this.queue(otherSide(side), slot);
      // STOP, or a deck that the user started, while the carts loaded
      if (this.loading !== run || !this.running || SIDES.some((other) => this.decks[other].source)) return;
      if (this.decks[side].slot === slot) this.start(side);
      else goOn();
    } finally { if (this.loading === run) this.loading = null; }
  }
  stop(): void {
    this.running = false;
    this.loading = null;
    SIDES.forEach((side) => { if (this.decks[side].source || this.decks[side].queued) this.unload(side); });
    this.uplink.sync(null);
    this.changed();
  }
  /** Cross fades now from the playing deck to the next cart on the other deck. */
  async next(): Promise<void> {
    const playing = this.playing();
    if (!playing) return;
    const from = this.decks[playing], other = otherSide(playing);
    const slot = occupiedAfter(this.carts, from.slot!);
    if (slot === null) return;
    from.handedOver = true;
    if (this.decks[other].source) this.unload(other);
    this.turnTo(slot);
    const ready = this.decks[other].slot === slot && !!this.decks[other].sound;
    if (!ready && !await this.load(other, slot, true)) { from.handedOver = false; return; }
    // the playing cart ended or was stopped while the next one loaded
    if (this.decks[playing] !== from) return;
    this.start(other, this.crossfade);
    this.fadeOut(playing, this.crossfade);
  }
  /**
   * Starts the cross fade when the playing cart is near its end and the next slot holds a cart. Before a blank space
   * the cart plays to its end.
   */
  private async watch(): Promise<void> {
    if (!this.running || this.loading) return;
    for (const side of SIDES) {
      const deck = this.decks[side];
      if (deck.source && !deck.handedOver && followsDirectly(this.carts, deck.slot!) && this.remaining(side) <= this.crossfade + 0.2) await this.next();
    }
    // A cart that the user unloaded, or that ran out before the next was ready: the rotation goes on.
    if (this.running && !SIDES.some((side) => this.decks[side].source)) await this.follow();
  }
  /** The seconds left on a deck (the whole cart while it waits). */
  remaining(side: Side): number {
    const deck = this.decks[side];
    if (!deck.sound) return 0;
    return deck.source && this.context ? Math.max(0, deck.sound.duration - (this.context.currentTime - deck.startedAt)) : deck.sound.duration;
  }
  /** The share of the cart that is left on a deck: 1 is the whole cart, 0.5 is half the audio, 0 is an empty deck. */
  shareLeft(side: Side): number {
    const duration = this.decks[side].sound?.duration ?? 0;
    return duration > 0 ? Math.min(1, this.remaining(side) / duration) : 0;
  }
  /** The level of a deck in VU (volume units): 0 is −20 decibels relative to full scale. */
  volumeUnits(side: Side): number {
    const analyser = this.decks[side].analyser;
    if (!analyser) return -40;
    analyser.getFloatTimeDomainData(this.samples);
    const meanSquare = this.samples.reduce((sum, sample) => sum + sample * sample, 0) / this.samples.length;
    return 10 * Math.log10(meanSquare + 1e-10) + 20;
  }
}
