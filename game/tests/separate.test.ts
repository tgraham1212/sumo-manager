import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SyntaxKind } from "typescript/ast";
import { files, outside, words } from "./code.ts";

test("the simulation uses nothing outside itself", () => {
  const code = files("game/src");
  assert.ok(code.length > 0);
  for (const file of code) assert.deepEqual(outside(readFileSync(file, "utf8"), file), [], file);
});

test("the check notices a screen, the network, the clock and built-in maths", () => {
  for (const [code, name] of [
    ['import { readFileSync } from "node:fs";', "import"],
    ['import x from "electron";', "import"],
    ['import x from "../../tests/code.ts";', "import"],
    ['const x = await import("./x.ts");', "import()"],
    ["const now = Date.now();", "Date"],
    ["const now = new Date();", "Date"],
    ["performance.now();", "performance"],
    ["await fetch(place);", "fetch"],
    ["document.title = name;", "document"],
    ["console.log(1);", "console"],
    ["const x = Math.random();", "Math.random"],
    ["const x = Math.exp(1);", "Math.exp"],
    ["const { exp } = Math;", "Math."],
    ["const x = `${Math.log(2)}`;", "Math.log"],
    ["const x = 2 ** 0.5;", "**"],
    ['import x from "../world/../../tools/worker.ts";', "import"],
    ['import x from "./tools/../../../tests/help.ts";', "import"],
    ["new EventSource(place);", "EventSource"],
    ["const clock = ok ? Date : null;", "Date"],
    ["const clock = { now: Date };", "Date"],
    ["Atomics.wait(list, 0, 0);", "Atomics"],
    ["new Image().src = place;", "Image"],
    ['names.sort((a, b) => a.localeCompare(b));', "localeCompare"],
    ["value.toLocaleString();", "toLocaleString"],
  ] as const) {
    assert.ok(outside(code).some((found) => found.startsWith(name)), code);
  }
  const fine = 'import { a } from "../world/a.ts"; // Date\nconst x = Math.floor(a.window) + "fetch";\nconst y: { Date: number; name?: string } = { Date: 1 };';
  assert.deepEqual(outside(fine), []);
});

test("no code switches type checking off", () => {
  for (const file of files("game")) {
    const code = readFileSync(file, "utf8");
    assert.ok(!words(code).some(({ kind }) => kind === SyntaxKind.AnyKeyword), `${file} uses any`);
    const comment = new RegExp("@ts-" + "(ignore|nocheck|expect-error)");
    assert.ok(!comment.test(code), `${file} hides a type error`);
  }
  assert.ok(words("const x: any = 1;").some(({ kind }) => kind === SyntaxKind.AnyKeyword));
});
