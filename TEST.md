# Test: M749 Carousel Player

## Automated test

In a checkout of the XTM:

```sh
node Carousel-Player.WBSps.ca/test/order.test.ts                  # the play order and the playlists, Node alone
node Carousel-Player.WBSps.ca/test/labels.test.ts                 # the names, aliases and colours, Node alone
node Carousel-Player.WBSps.ca/test/player.test.ts                 # the rotation and its two decks, Node alone
node Carousel-Player.WBSps.ca/test/patch.test.ts                  # the patches to the radio mixers, Node alone
node Carousel-Player.WBSps.ca/test/page.test.mjs                  # the large label and the drag, in headless Chrome
node Carousel-Player.WBSps.ca/test/keep.test.mjs                  # KEEP, with a stand-in for the Audio Tap, in headless Chrome
node tools/module-test.mjs Carousel-Player.WBSps.ca               # the four modules on the CAROUSEL view
```

`page.test.mjs` cannot reach an Audio Tap: port 8467 is blocked under every host name, and a stand-in answers. It uses the mouse and the finger of the browser itself: rest, hold, type, colour, drag, load the page again, and each of these while the drum turns under a mouse that stands still. A real mouse, a real touch screen, Firefox and Safari stay for the test by hand.

## Test by hand

Open the XTM, PLAYOUT → CAROUSEL. The Audio Tap is not necessary.

1. On carousel 1, push PLAYLIST. Push ADD WAVE FILES and pick two or more files. Make sure that they fill slots 1 and 2.
2. Close the card. Make sure that the drum shows the names.
3. Push START. Make sure that deck A plays, its VU (Volume Unit) meter moves and its time counts down.
4. Push NEXT. Make sure that deck B plays the next cart and that the sound cross fades.
5. Wait for the end of the cart. Make sure that the next cart starts before the end.
6. Push STOP. Make sure that the sound stops.
7. Push PLAYLIST, give a name and push SAVE. Load the page again. Make sure that the files, the slots and the name stay.

8. Push ✕ on the cart in slot 2. Make sure that slot 2 stays blank.
9. Set slots 1 and 3 to carts with slot 2 blank. Push START. Make sure that the cart in slot 1 plays to its end with no
   cross fade, that the cart in slot 3 then starts on deck B, and that deck A holds the cart after it.
10. While a cart plays, drag a cart that is on no deck from one drum to another. Make sure that both drums change and
    that the sound does not stop.
11. Do the same with MOVE and HERE in the card, and with a finger on a touch screen.
12. Push SAVE, move a cart, open another playlist, then this one. Make sure that all four carousels have their orders.

13. Rest the mouse on a cart. Make sure that its large label opens and stays while you move onto it. Give it an alias
    and a colour. Make sure that the drum, the deck and the card show them, and that a playing cart goes on.
14. On a touch screen, press and hold a cart. Make sure that the large label opens.
15. With an Audio Tap that has an import store, push KEEP on a WAVE file. Make sure that the card says IN THE AUDIO TAP. Clear
    the IndexedDB `wbs-carousel` in the tools of the browser and load the page again. Make sure that the file still plays.
16. Stop the Audio Tap and push KEEP on another file. Make sure that the card says why it is only in this browser, and that it plays.

Last test by hand: not recorded.
