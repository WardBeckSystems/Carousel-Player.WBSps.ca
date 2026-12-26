/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The decoded carts that the four carousels share, newest use last, at most 256 MiB (mebibytes).
 *
 * Why: decoded audio is large (23 MB (megabytes) a minute of stereo at 48 kilohertz; all the sample tracks are about
 * 630 MB). The compressed files stay in memory, and only the carts in use are decoded. A deck keeps its own sound, so
 * a cart that leaves this store still plays. Decoding needs no sound card and no push of a key (no autoplay).
 *
 * Used by: player.ts.
 */
const LARGEST = 256 * 1024 * 1024;
const sounds = new Map<string, Promise<AudioBuffer>>();
const sizes = new Map<string, number>();

/** Gives the decoded sound of cart `identifier`; `file` gives its compressed file when it is not decoded yet. */
export function decodeCart(identifier: string, file: () => Promise<Blob>): Promise<AudioBuffer> {
  let sound = sounds.get(identifier);
  if (sound) {
    sounds.delete(identifier);
    sounds.set(identifier, sound);
    return sound;
  }
  sound = (async () => new OfflineAudioContext(2, 1, 48000).decodeAudioData(await (await file()).arrayBuffer()))();
  sounds.set(identifier, sound);
  sound.then((decoded) => {
    sizes.set(identifier, decoded.length * decoded.numberOfChannels * 4);
    let total = [...sizes.values()].reduce((sum, size) => sum + size, 0);
    for (const oldest of sounds.keys()) {
      if (total <= LARGEST || oldest === identifier) break;
      total -= sizes.get(oldest) ?? 0;
      sounds.delete(oldest);
      sizes.delete(oldest);
    }
  }, () => sounds.delete(identifier));
  return sound;
}

/** Gives the number of decoded carts and their bytes. Why: the tests and the memory report. */
export const decodedSize = (): { carts: number; bytes: number } => ({ carts: sizes.size, bytes: [...sizes.values()].reduce((sum, size) => sum + size, 0) });
