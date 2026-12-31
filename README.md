# Carousel Player

<!-- made:top -->
| Module | What it does | Live module | Archive document | Core code |
|---|---|---|---|---|
| **M749 Carousel Player** | THE OVERNIGHT PLAYER | [#carousel](https://xtm.wbsps.ca/#carousel) | new module | [web](https://github.com/WardBeckSystems/Carousel-Player.WBSps.ca/tree/main/web) |
<!-- /made:top -->

The overnight player of the [Ward-Beck XTM console](https://xtm.wbsps.ca): four 24 cart carousels, each with two decks, their VU (Volume Unit) meters and a playlist, with cross fades.

- The XTM shows it under **PLAYOUT → CAROUSEL**.
- Push **PLAYLIST**: the card shows the files, the 24 slots and the playlist name. They stay in your browser; **KEEP** puts a copy in the Audio Tap.
- **START** plays the carts in turn and cross fades between decks A and B.
- The sound plays on this computer's browser output. The Audio Tap is not necessary.

This repository is a submodule of the XTM; it builds there.

## Manual

<!-- made:manual -->
The same manual is in the console: put the pointer on the module and press **?**.

### M749 Carousel Player

#### What it is for

The M749 plays spots, jingles and songs in a fixed order, like a carousel with 24 cartridges. Use it for breaks that must run by themselves, or start each cart by hand.

#### How it works

The bucket has four carousels with 24 slots each, and each carousel has two decks, A and B. While one deck plays, the carousel loads the next cart on the other deck. When the next slot has a cart, the two cross fade. Before an empty slot, the cart plays to its end first. The sound comes from this browser; with an Audio Tap it also goes out as a flow. Your files stay in this browser.

#### On the face

| No. | Control | What it does |
|---|---|---|
| 1 | **VU A and VU B** | Show the level of each deck. 0 VU is −20 dBFS. |
| 2 | **Deck screens** | Show the name of the cart on the deck and the time that is left. |
| 3 | **LOAD A and LOAD B** | Put the cart at the gate on that deck. |
| 4 | **START A and START B** | Start the cart on that deck. |
| 5 | **UNLOAD A and UNLOAD B** | Stop the deck and give the cart back to its slot. |
| 6 | **Sample track screen** | Counts the sample tracks while they load. |
| 7 | **Drum** | Shows the 24 slots with their labels. The gate is at the right side. Drag a cart to move it to another slot or to another carousel. Rest the mouse or hold a finger on a cart to open its label. |
| 8 | **Label card** | After you rest the pointer on a cart. Sets the name, the short name and the colour of a cart. AUTO gives the colour back to the carousel, and CLOSE closes the card. |
| 9 | **START** | Starts the run: the carts play one after the other. |
| 10 | **STOP** | Stops the run and both decks. |
| 11 | **ADVANCE** | Turns the drum by one slot. |
| 12 | **NEXT** | Cross fades to the next cart now. |
| 13 | **PLAYLIST** | Opens the card with the playlists, the cross fade and the files. |
| 14 | **SPEAKER** | Sends this carousel to the loudspeakers of this computer. At the start only carousel 1 has it in. |
| 15 | **PLAYLIST NAME, SAVE and DELETE PLAYLIST** | On the PLAYLIST card. Name, save or delete the order of all four carousels as one playlist. SAVED lists the playlists that you have. |
| 16 | **CROSS FADE − and +** | On the PLAYLIST card. Set the time of the cross fade from 0 to 12 s in steps of 1 s. It starts at 4 s. |
| 17 | **FILES** | On the PLAYLIST card. Adds wave files with ADD WAVE FILES, puts a file in a slot with PUT, keeps it with KEEP and removes it with DELETE. |
| 18 | **Slot list** | On the PLAYLIST card. Lists the 24 slots of the picked carousel. The keys beside a slot rename it, move it up or down, move it to another place or empty it. |

#### How to run a break by itself

1. Push PLAYLIST and push ADD WAVE FILES.
2. Pick the files of the break.
3. Push PUT beside each file to give it a slot.
4. Set CROSS FADE to 0 s for spots, or to 4 s for music.
5. Close the card and push START.

**Result:** The carts play in the order of the slots until you push STOP.

#### How to start a cart by hand

1. Push ADVANCE until the cart is at the gate.
2. Push LOAD A.
3. Read the name on the screen of deck A.
4. Push START A at the right moment.

**Result:** The cart starts at once and the screen counts its time down.

#### How to keep the order for tomorrow

1. Push PLAYLIST.
2. Type a name at PLAYLIST NAME.
3. Push KEEP ALL so that the files stay in this browser.
4. Push SAVE.

**Result:** The name stands at SAVED, and a push on it brings all four carousels back.

#### If something is wrong

| What you see or hear | Why | What to do |
|---|---|---|
| The carousel turns and the VU moves, but you hear nothing. | SPEAKER is out on this carousel. | Push SPEAKER, or listen to its flow in the router. |
| A screen shows SLOT and a number and IS EMPTY. | There is no cart at the gate. | Push ADVANCE to the next cart, or put a file in that slot. |
| You cannot drag a cart; the screen shows IS ON A DECK. | The cart is on deck A or B. | Push UNLOAD on that deck first. |
| The screen shows CANNOT PLAY and a name. | The browser cannot read this file. | Save the sound as a WAVE file and add it again. |
| Your files are gone on another computer. | The files are only in the browser where you added them. | Add the files on that computer too. |

#### Good to know

- The module has sample tracks at the start, so you can try it without files of your own.
<!-- /made:manual -->

## How to use

<!-- made:use -->
Open the XTM at [#carousel](https://xtm.wbsps.ca/#carousel).

1. PUSH PLAYLIST, then pick your files.
2. WATCH the drum when the card closes.
3. PUSH START to play the carts.
4. PUSH NEXT to cross fade now.
5. PUSH STOP to end.
6. LISTEN. The playing cart goes silent.
<!-- /made:use -->

**Sample tracks.** When the carousels first show, the sample tracks of
[Ward-Beck-AI-SHLOCK-jingles](https://github.com/WardBeckSystems/Ward-Beck-AI-SHLOCK-jingles) come into memory and fill the
free slots one time. A cart that you loaded stays. Each cart has a piece of tape with its name. Carousel 1 starts at
track 1, carousel 2 at track 7, carousel 3 at track 13, carousel 4 at track 1.

**SPEAKER** sends a carousel to the speakers of this computer. At the start only carousel 1 has it on. A Tap with the
ingests `carousel-1` to `carousel-4` also gets the sound of each carousel while it plays.

## Controls

Each of the four carousels has these keys on its face:

| Control | What it does |
|---|---|
| LOAD A, LOAD B | Loads the cart at the gate (3 o'clock on the drum) on the deck. It does nothing while the deck plays. |
| START A, START B | Plays the loaded deck. |
| UNLOAD A, UNLOAD B | Stops the deck and removes its cart. |
| START | Starts the rotation: the cart at the gate plays on deck A, and the next carts follow. |
| STOP | Stops the rotation and removes the carts that play. |
| ADVANCE | Turns the drum one slot. |
| NEXT | Cross fades now from the deck that plays to the next cart on the other deck. |
| PLAYLIST | Opens the card. |

Each deck has a VU (Volume Unit) meter, the name of its cart and the time that remains. 0 VU is −20 dBFS.

The card (**PLAYLIST**, or hold the model number M749) has these controls:

| Control | What it does |
|---|---|
| PLAYLIST NAME | The name of the playlist (max. 32 characters). |
| SAVE, DELETE PLAYLIST | Saves or deletes the playlist under this name: the play orders of all four carousels, blank spaces included. |
| SAVED | A key for each saved playlist. Push it to put that playlist in the carousels. A carousel whose play order changes stops. |
| CROSS FADE − / + | The cross fade time: 0 … 12 s, in steps of 1 s (default 4 s). |
| ADD WAVE FILES | Adds audio files that the browser can read. Each file goes to the next free slot. |
| CAROUSEL 1 … 4 | Shows the 24 slots of that carousel. |
| PUT | Puts a file in the next free slot of the carousel shown. |
| KEEP, KEEP ALL | Puts a copy of a file, or of each file that is only in this browser, in the Audio Tap. |
| DELETE | Removes a file from this browser, and from the slots and saved playlists. The copy in the Audio Tap stays. |
| ▲ ▼ | Moves a cart one slot up or down. |
| MOVE, then HERE | Moves a cart to any slot of any of the four carousels. |
| ✕ | Removes a cart from its slot. |

You can also drag a cart to another slot, on the drums or in the card. In the card, drag it over a CAROUSEL key to show
the slots of that carousel.

## Cart labels

Rest the mouse on a cart of a drum (or press and hold it with a finger) to see its label large. In the card, push the
**✎** key of a slot. In the large label:

- **NAME** renames the cart. An empty name gives the file's name again.
- **ALIAS** is what the drum, the decks and the card show in place of the name.
- A colour paints the cart. **AUTO** gives the colour of its slot again.

The label belongs to the file, so it follows the cart to any slot and carousel. The file is not changed, and a cart that
plays goes on. Enter or CLOSE keeps the changes; Escape drops what you typed and did not leave.

## Play order and blank spaces

- A carousel keeps its 24 slots. A cart that you remove or move leaves its slot blank.
- A new file goes after the last cart. When slot 24 is taken, it goes in the first blank space.
- A move to a slot that holds a cart swaps the two carts.
- The carts play in order and cross fade until a blank space. The last cart before the space plays to its end. Then the
  drum advances past all the blank slots, the next cart and the one after it are loaded, and the first starts by itself.
- You can move a cart while the rotation plays. A cart that is on a deck (the one that plays, and the one loaded to
  follow it) does not move and cannot be removed.
- The playlist name is for the set of four carousels. After SAVE, or after you open a saved playlist, a move also
  updates that saved playlist.
- A playlist saved before this version holds one carousel: it opens in the carousel whose card you use.

## Ins and outs

<!-- made:io -->
In: data only, no audio; out: audio.

It runs in the page of the XTM: no engine in the Audio Tap, so no MXL flow of its own.
<!-- /made:io -->

## Hooks and handles

<!-- made:hooks -->
### Face

| Export | File | What it is |
|---|---|---|
| `const escapeText` | [web/card.ts](web/card.ts) | – |
| `const pushKey` | [web/card.ts](web/card.ts) | – |
| `cardHtml(player)` | [web/card.ts](web/card.ts) | – |
| `drumSvg(carts)` | [web/drum.ts](web/drum.ts) | Gives the drum. |
| `class CarouselView` | [web/index.ts](web/index.ts) | – |
| `const SIDES` | [web/player.ts](web/player.ts) | – |
| `class Player` | [web/player.ts](web/player.ts) | – |
| `const SLOTS` | [web/store.ts](web/store.ts) | The number of carts the carousel holds. |
| `const PLAYERS` | [web/store.ts](web/store.ts) | The number of carousels in the bucket. |
| `readLibrary()` | [web/store.ts](web/store.ts) | Gives the files, by name. |
| `const saveCart` | [web/store.ts](web/store.ts) | – |
| `const removeCart` | [web/store.ts](web/store.ts) | – |
| `const onLibrary` | [web/store.ts](web/store.ts) | Tells each carousel when the files change. |
| `const libraryChanged` | [web/store.ts](web/store.ts) | – |
| `const readSlots` | [web/store.ts](web/store.ts) | The files in the slots of one carousel, slot 1 first. |
| `const saveSlots` | [web/store.ts](web/store.ts) | – |
| `const readName` | [web/store.ts](web/store.ts) | – |
| `const saveName` | [web/store.ts](web/store.ts) | – |
| `const readSaved` | [web/store.ts](web/store.ts) | – |
| `const writeSaved` | [web/store.ts](web/store.ts) | – |
| `const readCrossfade` | [web/store.ts](web/store.ts) | – |
| `const saveCrossfade` | [web/store.ts](web/store.ts) | – |

`data-*` handles (the code looks for them): `data-cr-deck`, `data-cr-files`, `data-cr-keys`, `data-cr-middle`, `data-cr-time`, `data-cr-vu`, `data-rack-units`.

`data-*` marks (the face writes them; the XTM's shell or CSS reads them): `data-cr`, `data-cr-name`, `data-cr-slot`.
<!-- /made:hooks -->

## Build with it

<!-- made:build -->
Build and test:

```sh
# the face, in the XTM
git clone --recurse-submodules https://github.com/WardBeckSystems/XTM.WBSps.ca && cd XTM.WBSps.ca
npm install && npx vite
```
<!-- /made:build -->

## Reuse it

<!-- made:reuse -->
- **As a face**: the XTM mounts this repo as `Carousel-Player.WBSps.ca/`. The face imports the parts that it shares (the module shell, the dot screens) from the `src/` of the XTM, so it runs inside the XTM or a page with that folder. The XTM uses it so (`src/app.ts`):

  ```ts
  mountLazy(document.getElementById('carouselStage'), () => import('../Carousel-Player.WBSps.ca/web'), (loaded, element) => new loaded.CarouselView(element).build());
  ```
- **Licence**: Apache 2.0 ([LICENSE](LICENSE), [NOTICE](NOTICE)). Keep the notices. Ward-Beck Systems is a trademark; the licence does not cover the name.
<!-- /made:reuse -->

## Test

<!-- made:test -->
The tests and the procedure by hand: [TEST.md](TEST.md).
<!-- /made:test -->

[TEST.md](TEST.md) gives the procedure by hand.

## Storage

The browser keeps all data. A sound that you add is only in this browser, and the browser can lose it. The data does not go to
another computer until you push KEEP.

**KEEP** gives a sound to the Audio Tap: it goes through its import, gets a UUID (Universally Unique Identifier) and is in
its catalogue. The card says IN THE AUDIO TAP only after the Tap gave the same checksum back. The file here is then a copy: when
the browser loses it, the carousel gets it from the Tap again. A sound that was not kept stays here, and the card says why.

- The Tap needs a store for imports (`WBS_IMPORT_STORES`). It takes WAVE files. Another format goes to its quarantine and is not kept.
- The page needs HTTPS (Hypertext Transfer Protocol Secure) or the address `localhost`: only there can a browser make a checksum.
- DELETE removes the copy and the reference of this browser, and never the file of the Tap.

| Data | Where |
|---|---|
| Audio files (all four carousels use them) | IndexedDB `wbs-carousel`, store `carts` |
| The references to the sounds in the Audio Tap, by file. They go into the `.WBS` file | `localStorage` key `xtm.carousel.kept.v1` |
| Play order, cross fade time (one for each carousel) | `localStorage` keys `xtm.carousel.order.v2.<n>`, `xtm.carousel.crossfade.v1.<n>` |
| Playlist name of the set; saved playlists | `localStorage` keys `xtm.carousel.set.v2`, `xtm.carousel.saved.v2` |
| Names, aliases and colours of the carts, by file | `localStorage` key `xtm.carousel.labels.v1` |
| Data of the version before (read when there is no v2, not changed) | `xtm.carousel.order.v1.<n>`, `xtm.carousel.name.v1.1`, `xtm.carousel.saved.v1` |
| Sample tracks filled one time, SPEAKER (one for each carousel) | `localStorage` keys `xtm.carousel.stocked.v1.<n>`, `xtm.carousel.speaker.v1.<n>` |
| Sample tracks | in memory only (the address list is `samples/tracks.json` of the site, then the published list) |

This module has no HTTP API (Application Programming Interface).

## Install

The face is part of the XTM. At [xtm.wbsps.ca](https://xtm.wbsps.ca) you install nothing.
To make a local build, run these commands in a clone of the XTM with its submodules:

```sh
npm install
npm run build
npm run preview
```

To publish a change:

1. Commit the change in this repository.
2. Move the submodule pointer in the XTM.
3. The owner of the site runs `deploy.sh` in the XTM.

## MIDI 2.0

MIDI (Musical Instrument Digital Interface) 2.0 profile: [midi/README.md](midi/README.md) and
[midi/profile.json](midi/profile.json). The profile is a **draft**. The module has no Tap plugin. Thus it is not a
MIDI 2.0 device at this time. `tools/midi2_profiles.py` in the WBSps.ca workspace writes the two files. Do not edit
them by hand.

## Files

| File | Job |
|---|---|
| `web/index.ts` | The four carousel modules and their keys |
| `web/player.ts` | The two decks, the rotation, the cross fade and the moves |
| `web/order.ts` | The play order with its blank spaces, and the playlists |
| `web/drag.ts` | Dragging a cart to another slot |
| `web/labels.ts`, `web/big-label.ts` | The name, alias and colour of a cart, and the large label |
| `web/card.ts` | The PLAYLIST card |
| `web/drum.ts` | The drawing of the drum |
| `web/store.ts` | The data that the browser keeps |
| `web/keep.ts` | KEEP: a sound to the Audio Tap, and back |
| `web/carousel.css` | The styles of the face |
| `module.json` | The card of the module, for its board and its README |

## Licence

Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca).
