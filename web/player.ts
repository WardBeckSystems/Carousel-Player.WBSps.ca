/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The two decks and the overnight rotation: load, start, stop and unload a cart, and cross fade from one deck to the other.
 *
 * Why: the user asked for it (user, 2026-12-24: "a loaded up rotation of wave files that play with cross fades --- the
 * overnight DJ"). The sound plays in this browser. Used by: index.ts.
 */
import { SLOTS, readLibrary, saveCart, removeCart, onLibrary, libraryChanged, readSlots, saveSlots, readName, saveName, readSaved, writeSaved, readCrossfade, saveCrossfade, type Cart } from './store';

export type Side = 'a' | 'b';
export const SIDES: Side[] = ['a', 'b'];
/** One deck: the slot of its cart (null: empty) and its sound. */
export interface Deck {
  slot: number | null; sound: AudioBuffer | null; source: AudioBufferSourceNode | null;
  gain: GainNode | null; analyser: AnalyserNode | null; startedAt: number; handedOver: boolean;
}
const emptyDeck = (): Deck => ({ slot: null, sound: null, source: null, gain: null, analyser: null, startedAt: 0, handedOver: false });

export class Player {
  /** The carts in the slots, slot 1 first. */
  carts: Cart[] = [];
  library: Cart[] = [];
  name: string;
  decks: Record<Side, Deck> = { a: emptyDeck(), b: emptyDeck() };
  /** The turn of the drum, in slots; it only counts up, so that the drum always turns one way. */
  turn = 0;
  running = false;
  crossfade: number;
  message = '';
  private context: AudioContext | null = null;
  private samples = new Float32Array(2048);
  constructor(readonly number: number, private changed: () => void) {
    this.crossfade = readCrossfade(number);
    this.name = readName(number);
    onLibrary(() => void this.reload());
    void this.reload();
    setInterval(() => void this.watch(), 200);
  }
  /** The slot at the gate, where a deck takes its cart from. */
  get gate(): number { return ((this.turn % SLOTS) + SLOTS) % SLOTS; }

  private audio(): AudioContext {
    this.context ??= new AudioContext();
    void this.context.resume();
    return this.context;
  }
  /** Reads the files and the slots again. A file that is gone leaves its slot. */
  private async reload(): Promise<void> {
    this.library = await readLibrary();
    const found = readSlots(this.number).map((identifier) => this.library.find((cart) => cart.identifier === identifier)).filter((cart): cart is Cart => !!cart);
    if (found.map((cart) => cart.identifier).join() !== this.carts.map((cart) => cart.identifier).join()) this.empty();
    this.carts = found;
    this.changed();
  }
  /** Stops and takes the carts off the decks, before the slots change. */
  private empty(): void {
    this.running = false;
    SIDES.forEach((side) => this.unload(side));
  }
  private keep(carts: Cart[]): void {
    this.carts = carts;
    saveSlots(this.number, carts.map((cart) => cart.identifier));
    this.changed();
  }
  /** Keeps new files, and puts each in the next free slot. */
  async add(files: File[]): Promise<void> {
    const carts = [...this.carts];
    for (const file of files) {
      const cart = { identifier: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''), file };
      await saveCart(cart);
      if (carts.length < SLOTS) carts.push(cart);
    }
    this.keep(carts);
    libraryChanged();
  }
  /** Puts a kept file in the next free slot. */
  put(identifier: string): void {
    const cart = this.library.find((candidate) => candidate.identifier === identifier);
    if (!cart) return;
    if (this.carts.length >= SLOTS) { this.message = `THE CAROUSEL HOLDS ${SLOTS} CARTS`; this.changed(); return; }
    this.keep([...this.carts, cart]);
  }
  /** Takes the cart out of its slot. The file stays. */
  takeOut(slot: number): void {
    if (!this.carts[slot]) return;
    this.empty();
    this.keep(this.carts.filter((_, index) => index !== slot));
  }
  move(slot: number, step: number): void {
    const other = slot + step;
    if (!this.carts[slot] || !this.carts[other]) return;
    this.empty();
    const carts = [...this.carts];
    [carts[slot], carts[other]] = [carts[other]!, carts[slot]!];
    this.keep(carts);
  }
  /** Removes the file from this browser, and so from each slot and saved playlist. */
  async deleteFile(identifier: string): Promise<void> {
    await removeCart(identifier);
    writeSaved(Object.fromEntries(Object.entries(readSaved()).map(([name, identifiers]) => [name, identifiers.filter((other) => other !== identifier)])));
    libraryChanged();
  }
  rename(name: string): void {
    this.name = name.replace(/:/g, ' ').trim() || this.name;
    saveName(this.number, this.name);
    this.changed();
  }
  savePlaylist(): void {
    writeSaved({ ...readSaved(), [this.name]: this.carts.map((cart) => cart.identifier) });
    this.message = `SAVED ${this.name}`;
    this.changed();
  }
  openPlaylist(name: string): void {
    const identifiers = readSaved()[name];
    if (!identifiers) return;
    this.empty();
    this.rename(name);
    saveSlots(this.number, identifiers);
    void this.reload();
  }
  deletePlaylist(): void {
    const playlists = readSaved();
    delete playlists[this.name];
    writeSaved(playlists);
    this.message = `DELETED ${this.name}`;
    this.changed();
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

  async load(side: Side): Promise<boolean> {
    const deck = this.decks[side], cart = this.carts[this.gate], slot = this.gate;
    if (deck.source) return false;
    if (!cart) { this.message = `SLOT ${slot + 1} IS EMPTY`; this.changed(); return false; }
    try {
      deck.sound = await this.audio().decodeAudioData(await cart.file.arrayBuffer());
    } catch {
      this.message = `CANNOT PLAY ${cart.name}`; this.changed(); return false;
    }
    deck.slot = slot;
    this.message = '';
    this.changed();
    return true;
  }
  unload(side: Side): void {
    this.fadeOut(side, 0);
    this.decks[side] = emptyDeck();
    this.changed();
  }
  start(side: Side, fadeSeconds = 0): void {
    const deck = this.decks[side];
    if (!deck.sound || deck.source) return;
    const context = this.audio(), source = context.createBufferSource(), gain = context.createGain(), analyser = context.createAnalyser();
    source.buffer = deck.sound;
    gain.gain.setValueAtTime(fadeSeconds ? 0 : 1, context.currentTime);
    gain.gain.linearRampToValueAtTime(1, context.currentTime + fadeSeconds);
    source.connect(gain).connect(analyser).connect(context.destination);
    Object.assign(deck, { source, gain, analyser, startedAt: context.currentTime, handedOver: false });
    source.onended = () => { if (this.decks[side].source === source) this.unload(side); };
    source.start();
    this.changed();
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
  /** START of the rotation: the cart at the gate plays on deck A, and the rest follow. */
  async roll(): Promise<void> {
    this.running = true;
    if (SIDES.some((side) => this.decks[side].source)) { this.changed(); return; }
    if (!this.carts[this.gate]) this.turnTo(0);
    if (this.decks.a.sound || await this.load('a')) this.start('a');
    else this.running = false;
    this.changed();
  }
  stop(): void {
    this.running = false;
    SIDES.forEach((side) => { if (this.decks[side].source) this.unload(side); });
    this.changed();
  }
  /** Cross fades now from the playing deck to the next cart on the other deck. */
  async next(): Promise<void> {
    const playing = SIDES.find((side) => this.decks[side].source && !this.decks[side].handedOver);
    if (!playing || !this.carts.length) return;
    const from = this.decks[playing], other: Side = playing === 'a' ? 'b' : 'a';
    from.handedOver = true;
    if (this.decks[other].source) this.unload(other);
    this.turnTo(((from.slot ?? this.gate) + 1) % this.carts.length);
    if (await this.load(other)) { this.start(other, this.crossfade); this.fadeOut(playing, this.crossfade); }
    else from.handedOver = false;
  }
  /** Starts the cross fade when the playing cart is near its end. */
  private async watch(): Promise<void> {
    if (!this.running) return;
    for (const side of SIDES) {
      const deck = this.decks[side];
      if (deck.source && !deck.handedOver && this.remaining(side) <= this.crossfade + 0.2) await this.next();
    }
    // A cart that ran out before the next was ready: the rotation goes on.
    if (this.running && !SIDES.some((side) => this.decks[side].source) && this.carts.length) {
      this.turnTo((this.gate + 1) % this.carts.length);
      await this.roll();
    }
  }
  /** The seconds left on a deck (the whole cart while it waits). */
  remaining(side: Side): number {
    const deck = this.decks[side];
    if (!deck.sound) return 0;
    return deck.source && this.context ? Math.max(0, deck.sound.duration - (this.context.currentTime - deck.startedAt)) : deck.sound.duration;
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
