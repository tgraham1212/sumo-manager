// Reads the game's own code as words, for the tests about what the code may use.
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path/posix";
import { SyntaxKind } from "typescript/ast";
import { createScanner } from "typescript/ast/scanner";

/** Every TypeScript file below a folder, with forward slashes. */
export const files = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".ts"))
    .map((name) => `${folder}/${name.replaceAll("\\", "/")}`)
    .sort();

export interface Word {
  kind: SyntaxKind;
  text: string;
}

/** The words of some code, without its comments and spaces. */
export function words(code: string): Word[] {
  const scanner = createScanner(true);
  scanner.setText(code);
  const found: Word[] = [];
  const braces: boolean[] = []; // for each open brace, whether it is inside a template string
  for (;;) {
    let kind = scanner.scan();
    if (kind === SyntaxKind.EndOfFile) return found;
    if (kind === SyntaxKind.OpenBraceToken) braces.push(false);
    if (kind === SyntaxKind.TemplateHead) braces.push(true);
    if (kind === SyntaxKind.CloseBraceToken && braces.pop()) {
      kind = scanner.reScanTemplateToken(false);
      if (kind === SyntaxKind.TemplateMiddle) braces.push(true);
    }
    found.push({ kind, text: scanner.getTokenText() });
  }
}

/** What some simulation code uses that it should not. The file says where its imports start from. */
export function outside(code: string, file = "game/src/world/any.ts"): string[] {
  const found: string[] = [];
  const list = words(code);
  list.forEach(({ kind, text }, index) => {
    const before = list[index - 1]?.text ?? "";
    const after = list[index + 1]?.text;
    if (kind === SyntaxKind.StringLiteral && (before === "from" || before === "import")) {
      const place = text.slice(1, -1);
      const isInside = place.startsWith(".") && join(dirname(file), place).startsWith("game/src/");
      if (!isInside) found.push(`import ${text}`);
    }
    if (kind === SyntaxKind.ImportKeyword && after === "(") found.push("import()");
    if (kind === SyntaxKind.AsteriskAsteriskToken || kind === SyntaxKind.AsteriskAsteriskEqualsToken) {
      found.push("**");
    }
    if (/^(locale|toLocale)/.test(text)) found.push(text); // the answer depends on the computer
    if (before === ".") return;
    if (text === "Math" && !EXACT.has(list[index + 2]?.text ?? "")) {
      found.push(`Math.${list[index + 2]?.text}`);
    }
    const isName = after === ":" && ["{", "(", ",", ";"].includes(before); // of a property or parameter
    if (kind === SyntaxKind.Identifier && OUTSIDE.has(text) && !isName) found.push(text);
  });
  return found;
}

// The only built-in maths whose result is the same on every computer.
const EXACT = new Set(["abs", "ceil", "floor", "imul", "max", "min", "round", "trunc"]);
/** What the language gives that depends on nothing outside. Everything else built in is refused. */
const INSIDE = new Set(
  `Array ArrayBuffer Boolean DataView Error Float64Array Infinity Int8Array Int32Array JSON Map Math
  NaN Number Object Set String undefined`.split(/\s+/),
);
const BROWSER = `alert Audio document EventSource Image indexedDB localStorage requestAnimationFrame
  sessionStorage SharedWorker Temporal window Worker XMLHttpRequest`.split(/\s+/);
const OUTSIDE = new Set(
  [...Object.getOwnPropertyNames(globalThis), ...BROWSER, "require"].filter((name) => !INSIDE.has(name)),
);
