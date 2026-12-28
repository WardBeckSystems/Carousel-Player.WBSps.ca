/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * What the user writes on a cart: another name, an alias and a colour. Kept by the file (not by the slot), so that it
 * follows the cart between slots and carousels; the file itself is not changed. A sample track takes a label too.
 *
 * Why: the user asked for it (XTM (Ward-Beck XTM console) #361: "the user can rename it or change the alias and change
 * the colour of it"). No page and no shell here, so test/labels.test.ts runs it with Node alone.
 * Used by: store.ts, player.ts, big-label.ts, drum.ts, card.ts, index.ts.
 */

/** The label of one file. A field that is not there shows the file's own. */
export interface Label { name?: string; alias?: string; colour?: string }
/** The labels, by the identifier of the file. */
export type Labels = Record<string, Label>;

/** Gives the labels with `change` made to the file `identifier`. An empty field takes its text away. */
export function changeLabel(labels: Labels, identifier: string, change: Label): Labels {
  const label: Label = { ...labels[identifier] };
  for (const [field, value] of Object.entries(change) as [keyof Label, string][]) {
    const cleaned = value.trim();
    if (cleaned) label[field] = cleaned; else delete label[field];
  }
  const changed = { ...labels, [identifier]: label };
  if (!Object.keys(label).length) delete changed[identifier];
  return changed;
}

/** A colour as the swatches write it. The storage can hold other text, and a colour goes into the style of an element. */
const HEXADECIMAL_COLOUR = /^#[0-9a-f]{3,8}$/i;

/** Gives a cart with its label: the new name in place of the file's, and its alias and colour. */
export function labelled<Cart extends { identifier: string; name: string }>(cart: Cart, labels: Labels): Cart & { alias?: string; colour?: string } {
  const { colour, ...label }: Label = labels[cart.identifier] ?? {};
  return { ...cart, ...label, ...(colour && HEXADECIMAL_COLOUR.test(colour) ? { colour } : {}) };
}

/** Gives the text that the drum, the decks and the card show for a cart: its alias, else its name. */
export const shownName = (cart: { name: string; alias?: string }): string => cart.alias || cart.name;
