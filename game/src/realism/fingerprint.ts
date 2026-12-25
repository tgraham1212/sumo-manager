// A fingerprint of a whole world: a short text that changes if anything in the world changes.
// Two computers that reach the same fingerprint simulated the same world (World.1, World.2).

import type { World } from "../world/state.ts";

/** The fingerprint of everything in a world except its settings. */
export function fingerprint(world: World): string {
  const mix = mixer();
  for (const [name, part] of Object.entries(world)) if (name !== "settings") mix.add(part);
  return mix.result();
}

/** Mixes numbers, texts, lists and groups into one short text. */
export function mixer() {
  // Two streams of FNV-1a with different starts, 64 bits together.
  let a = 0x811c9dc5;
  let b = 0x9747b28c;
  const word = (value: number) => {
    a = Math.imul(a ^ value, 0x01000193);
    a ^= a >>> 15;
    b = Math.imul(b ^ value, 0x5bd1e995);
    b ^= b >>> 13;
  };
  const view = new DataView(new ArrayBuffer(8));
  const number = (value: number) => {
    view.setFloat64(0, value + 0); // makes 0 of −0, as saving a world does
    word(view.getUint32(0));
    word(view.getUint32(4));
  };
  const text = (value: string) => {
    word(value.length);
    for (let i = 0; i < value.length; i++) word(value.charCodeAt(i));
  };
  const add = (value: unknown): void => {
    if (typeof value === "number") number(value);
    else if (typeof value === "string") text(value);
    else if (typeof value === "boolean") word(value ? 1 : 2);
    else if (value === null) word(3);
    else if (Array.isArray(value)) {
      word(value.length);
      for (const part of value) add(part);
    } else if (typeof value === "object") {
      for (const [name, part] of Object.entries(value)) {
        text(name);
        add(part);
      }
    } else throw new Error(`A world cannot hold a value of the kind ${typeof value}`);
  };
  const hex = (value: number) => (value >>> 0).toString(16).padStart(8, "0");
  return { add, result: () => hex(a) + hex(b) };
}
