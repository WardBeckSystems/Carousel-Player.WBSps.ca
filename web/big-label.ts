/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The large label of a cart: its name in big letters, with the fields to rename it, give it an alias and colour it
 * (XTM (Ward-Beck XTM console) #361: "when a mouse is over them their label should display on screen nice an big").
 *
 * On a drum it opens when the mouse rests on a cart, and stays while the pointer is on the cart or on the label, or
 * while a field has the typing cursor, and then no other cart takes its place. A finger opens it with a press and hold.
 * The card opens it with the ✎ key of a slot.
 * There is one on the page. Used by: index.ts.
 */
import { TAPE_COLOURS } from '../../src/modules/masking-tape';
import { escapeMarkup } from '../../src/core/escape-markup';
import { shownName, type Label } from './labels';

/** How long the mouse rests on a cart before its label opens, and how long it may be away before the label closes. */
const OPEN_AFTER_MILLISECONDS = 200, CLOSE_AFTER_MILLISECONDS = 350;
/** How long a finger holds still on a cart to open its label, and how far it may move in that time in CSS (Cascading Style Sheets) pixels. */
const HOLD_MILLISECONDS = 500, HOLD_SLACK = 6;

/** A cart as the label shows it. */
export interface LabelCart { identifier: string; name: string; alias?: string; colour?: string }
/** What the large label reads and writes. */
export interface LabelStore {
  /** The cart at a slot (`data-cr-place`), or null. */
  cartAt(place: string): LabelCart | null;
  change(identifier: string, change: Label): void;
}

let open: { panel: HTMLElement; place: string; cart: LabelCart; store: LabelStore } | null = null;
let closing = 0;

/** Writes the fields that the user changed. */
function keep(): void {
  if (!open) return;
  const change: Label = {};
  for (const field of ['name', 'alias'] as const) {
    const input = open.panel.querySelector<HTMLInputElement>(`[data-cr-big="${field}"]`)!;
    if (input.value !== input.defaultValue) { change[field] = input.value; input.defaultValue = input.value; }
  }
  if (Object.keys(change).length) {
    open.store.change(open.cart.identifier, change);
    draw();
  }
}
/** Draws the large text and the colours from the cart as it is now; the fields keep what the user types. */
function draw(): void {
  if (!open) return;
  const cart = open.store.cartAt(open.place);
  if (!cart || cart.identifier !== open.cart.identifier) return;
  open.cart = cart;
  const title = open.panel.querySelector<HTMLElement>('.cr-big-title')!;
  title.textContent = shownName(cart);
  title.style.background = cart.colour ?? '';
  open.panel.querySelectorAll<HTMLElement>('[data-cr-colour]').forEach((key) => key.setAttribute('aria-pressed', String(key.dataset.crColour === (cart.colour ?? ''))));
}
export function closeLabel(keepChanges = true): void {
  window.clearTimeout(closing);
  if (!open) return;
  if (keepChanges) keep();
  const { panel } = open;
  // before the panel leaves the page: a field that loses the typing cursor then keeps nothing
  open = null;
  panel.remove();
  window.removeEventListener('keydown', escaped, true);
  document.removeEventListener('pointerdown', pressedOutside, true);
  document.removeEventListener('pointermove', moved);
  window.removeEventListener('hashchange', leave);
}
const leave = () => closeLabel();
/** True while a field of the label has the typing cursor. */
const typing = (): boolean => !!open?.panel.querySelector('input:focus');
/** Escape drops the label only. On the window: the card behind a module takes Escape on the document and closes. */
const escaped = (keyEvent: KeyboardEvent) => {
  if (keyEvent.key !== 'Escape') return;
  keyEvent.stopImmediatePropagation();
  closeLabel(false);
};
/** True when the element is the label or the cart that it labels. */
const belongs = (element: Element) => !!open && (open.panel.contains(element) || element.closest('[data-cr-place]')?.getAttribute('data-cr-place') === open.place);
const pressedOutside = (pressed: Event) => { if (!belongs(pressed.target as Element)) closeLabel(); };
/** A mouse that left the cart and the label closes it, unless the user is typing in it. */
const moved = (pointer: PointerEvent) => {
  if (pointer.pointerType !== 'mouse') return;
  if (belongs(pointer.target as Element) || typing()) { window.clearTimeout(closing); closing = 0; }
  else if (!closing) closing = window.setTimeout(() => { closing = 0; closeLabel(); }, CLOSE_AFTER_MILLISECONDS);
};

/** Opens the large label of the cart at `place`, beside `anchor`. */
export function openLabel(anchor: Element, place: string, store: LabelStore): void {
  const cart = store.cartAt(place);
  if (!cart || (open?.place === place && open.cart.identifier === cart.identifier)) return;
  const box = anchor.getBoundingClientRect();
  closeLabel();
  closing = 0;
  const panel = document.createElement('div');
  panel.className = 'cr-big notranslate';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Cart label');
  const swatch = (name: string, colour: string) => `<button type="button" class="cr-swatch" data-cr-colour="${colour}" title="${name}" aria-label="${name}"${colour ? ` style="background:${colour}"` : ''}>${colour ? '' : 'AUTO'}</button>`;
  panel.innerHTML = `<div class="cr-big-title"></div>
    <label>NAME <input type="text" data-cr-big="name" value="${escapeMarkup(cart.name)}" maxlength="64"></label>
    <label>ALIAS <input type="text" data-cr-big="alias" value="${escapeMarkup(cart.alias ?? '')}" placeholder="${escapeMarkup(cart.name)}" maxlength="32"></label>
    <div class="cr-swatches">${swatch('AUTO', '')}${TAPE_COLOURS.map(([name, colour]) => swatch(name, colour)).join('')}</div>
    <button type="button" class="wbs-key cr-key" data-cr-big="close">CLOSE</button>`;
  document.body.append(panel);
  open = { panel, place, cart, store };
  draw();
  // beside the cart, moved in from the edges of the window
  panel.style.left = `${Math.max(4, Math.min(box.right + 6, innerWidth - panel.offsetWidth - 4))}px`;
  panel.style.top = `${Math.max(4, Math.min(box.top - panel.offsetHeight / 2, innerHeight - panel.offsetHeight - 4))}px`;
  panel.addEventListener('change', keep);
  panel.addEventListener('keydown', (keyEvent) => {
    keyEvent.stopPropagation();
    // on a swatch or on CLOSE, Enter pushes that key
    if (keyEvent.key === 'Enter' && keyEvent.target instanceof HTMLInputElement) closeLabel();
  });
  panel.addEventListener('click', (clickEvent) => {
    const target = clickEvent.target as HTMLElement;
    clickEvent.stopPropagation();
    if (target.closest('[data-cr-big="close"]')) { closeLabel(); return; }
    const colour = target.closest<HTMLElement>('[data-cr-colour]')?.dataset.crColour;
    if (colour === undefined || !open) return;
    open.store.change(open.cart.identifier, { colour });
    draw();
  });
  window.addEventListener('keydown', escaped, true);
  document.addEventListener('pointerdown', pressedOutside, true);
  document.addEventListener('pointermove', moved);
  window.addEventListener('hashchange', leave);
}

/** Listens on a module: the mouse that rests on a cart of its drum, and the finger that holds one. */
export function labelCarts(root: HTMLElement, store: LabelStore): void {
  let resting = 0;
  root.addEventListener('pointerover', (pointer) => {
    const tray = (pointer.target as Element).closest('.cr-slot[data-cr-filled]');
    window.clearTimeout(resting);
    // not while a button is held: that is a drag
    if (!tray || pointer.pointerType !== 'mouse' || pointer.buttons) return;
    const place = tray.getAttribute('data-cr-place')!;
    resting = window.setTimeout(() => { if (tray.isConnected && !typing()) openLabel(tray, place, store); }, OPEN_AFTER_MILLISECONDS);
  });
  root.addEventListener('pointerleave', () => window.clearTimeout(resting));
  root.addEventListener('pointerdown', (pressed) => {
    window.clearTimeout(resting);
    const tray = (pressed.target as Element).closest('.cr-slot[data-cr-filled]');
    if (!tray) return;
    // a press that becomes a drag shows no label
    if (pressed.pointerType === 'mouse') { closeLabel(); return; }
    const place = tray.getAttribute('data-cr-place')!;
    // another finger on the page does not end this hold
    const end = (pointer: PointerEvent) => { if (pointer.pointerId === pressed.pointerId) release(); };
    const release = () => {
      window.clearTimeout(held);
      for (const type of ['pointerup', 'pointercancel'] as const) window.removeEventListener(type, end);
      window.removeEventListener('pointermove', slid);
    };
    const slid = (pointer: PointerEvent) => {
      if (pointer.pointerId !== pressed.pointerId) return;
      if (Math.hypot(pointer.clientX - pressed.clientX, pointer.clientY - pressed.clientY) > HOLD_SLACK) { release(); closeLabel(); }
    };
    const held = window.setTimeout(() => openLabel(tray, place, store), HOLD_MILLISECONDS);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('pointermove', slid);
  });
  // a long press is ours, not the menu of the browser
  root.addEventListener('contextmenu', (menu) => { if ((menu.target as Element).closest('.cr-slot[data-cr-filled]')) menu.preventDefault(); });
}
