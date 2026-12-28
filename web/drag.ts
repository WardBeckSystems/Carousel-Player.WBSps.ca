/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Dragging a cart, on a drum or in the card, to another slot (XTM (Ward-Beck XTM console) #360). Pointer events, so that a mouse, a pen and a
 * finger do the same, and so that the cartridges of a drum, which are SVG (Scalable Vector Graphics), can be dragged.
 *
 * A slot is an element with `data-cr-place="carousel:slot"`; one that holds a cart has `data-cr-filled` (its name).
 * Used by: index.ts.
 */
import type { Place } from './order';

/** How far the pointer moves before a press is a drag, in CSS (Cascading Style Sheets) pixels. */
const DRAG_AFTER = 6;

export const placeOf = (text: string): Place => {
  const [carousel, slot] = text.split(':').map(Number);
  return { carousel: carousel!, slot: slot! };
};

/** Listens on `root`. `drop`: a cart was let go on a slot. `over`: the dragged cart is over an element. */
export function dragCarts(root: HTMLElement, drop: (from: Place, to: Place) => void, over?: (element: Element) => void): void {
  // Chrome does not apply `touch-action` to the elements inside an SVG: without this a finger on a cart of the drum
  // scrolls the page, and the drag is cancelled
  root.addEventListener('touchstart', (touched) => {
    const touchedOn = touched.target as Element;
    if (touchedOn.closest('[data-cr-filled]') && !touchedOn.closest('button, input')) touched.preventDefault();
  }, { passive: false });
  root.addEventListener('pointerdown', (pressed) => {
    const pressedOn = pressed.target as Element;
    const source = pressedOn.closest('[data-cr-filled]');
    if (!source || pressed.button !== 0 || pressedOn.closest('button, input')) return;
    const from = placeOf(source.getAttribute('data-cr-place')!), name = source.getAttribute('data-cr-filled')!;
    let ghost: HTMLElement | null = null, marked: Element | null = null;
    const under = (pointer: PointerEvent) => document.elementFromPoint(pointer.clientX, pointer.clientY);
    const mark = (target: Element | null) => {
      marked?.classList.remove('cr-drop');
      marked = target;
      marked?.classList.add('cr-drop');
    };
    const moved = (pointer: PointerEvent) => {
      if (pointer.pointerId !== pressed.pointerId) return;
      if (!ghost) {
        if (Math.hypot(pointer.clientX - pressed.clientX, pointer.clientY - pressed.clientY) < DRAG_AFTER) return;
        ghost = document.createElement('div');
        ghost.className = 'cr-ghost';
        ghost.textContent = name;
        document.body.append(ghost);
        // a field with the focus keeps the card from being drawn again, so that the slots of another carousel would not
        // show: the field is left now, and its value is taken
        const field = document.activeElement;
        if (field instanceof HTMLElement && field.matches('input, select')) field.blur();
      }
      ghost.style.left = `${pointer.clientX}px`;
      ghost.style.top = `${pointer.clientY}px`;
      const element = under(pointer);
      if (element) over?.(element);
      mark(element?.closest('[data-cr-place]') ?? null);
    };
    const released = (pointer: PointerEvent) => {
      if (pointer.pointerId !== pressed.pointerId) return;
      window.removeEventListener('pointermove', moved);
      window.removeEventListener('pointerup', released);
      window.removeEventListener('pointercancel', released);
      const target = under(pointer)?.closest('[data-cr-place]');
      mark(null);
      if (!ghost) return;
      ghost.remove();
      if (pointer.type !== 'pointercancel' && target) drop(from, placeOf(target.getAttribute('data-cr-place')!));
    };
    window.addEventListener('pointermove', moved);
    window.addEventListener('pointerup', released);
    window.addEventListener('pointercancel', released);
    // no selection of the text while the cart is dragged
    pressed.preventDefault();
  });
}
