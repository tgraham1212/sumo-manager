import assert from "node:assert/strict";
import { test } from "node:test";
import { type FactRow, factRows, START_UP_YEARS } from "../src/realism/facts.ts";
import { note, reigns } from "../src/realism/notes.ts";
import { reportPage } from "../src/realism/page.ts";
import { pickCareers, surprise, tellCareer } from "../src/stories/tell.ts";
import { ageAt } from "../src/world/calendar.ts";
import type { World } from "../src/world/state.ts";
import { division } from "../src/world/types.ts";
import { newWorld } from "../src/world/start.ts";
import { playTournament } from "../src/world/world.ts";
import { settings } from "./help.ts";

const START_UP = START_UP_YEARS;
const YEARS = START_UP + 60; // facts need five stretches of ten years, and a diary must last 100
const world = newWorld(2, settings());
/** Each career as it was when it ended. */
const ended = new Map<number, string>();
const notes = Array.from({ length: 6 * YEARS }, () => {
  const played = playTournament(world);
  for (const id of played.left) ended.set(id, career(world.wrestlers[id]!));
  return note(world, played);
});
const run = { seed: world.seed, notes, yokozuna: reigns(world, notes) };
const from = world.settings.start.year + START_UP;
const rows = factRows([run], START_UP);

const page = (changes: Partial<FactRow> = {}): string =>
  reportPage({
    rows: rows.map((row, index) => (index === 0 ? { ...row, ...changes } : row)),
    careers: pickCareers(world, from).map((who) => tellCareer(world, who)),
    about: { seeds: [2], years: YEARS, startUpYears: START_UP, drift: null, wrestlers: 600 },
  });

const titles = ({ results }: World["wrestlers"][number]): number =>
  results.filter(({ champion, rank }) => champion && division(rank) === 0).length;

function career({ results, diary }: World["wrestlers"][number]): string {
  return JSON.stringify({ results, diary });
}

test("a career can still be read a century later", () => {
  const old = world.wrestlers.filter(({ id, joined }) => id >= world.settings.start.wrestlers && joined.year === world.settings.start.year);
  assert.ok(old.length > 40 && YEARS >= 100, `${old.length} joined in the first year`);
  for (const { diary } of old) assert.deepEqual([diary[0]?.turn, diary.at(-1)?.turn], ["joined", "retired"]);
  for (const who of world.wrestlers) if (who.left) assert.equal(career(who), ended.get(who.id), who.name);
});

test("three careers are told", () => {
  const picked = pickCareers(world, from);
  assert.equal(new Set(picked).size, 3);
  const others = world.wrestlers.filter(({ joined, left }) => left && joined.year >= from);
  assert.equal(titles(picked[0]), Math.max(...others.map(titles)), "the first won the most titles");
  assert.equal(titles(picked[1]), 0, "the second was no champion");
  assert.ok(surprise(picked[2]!)!.size >= 1, "the third surprised");

  for (const who of picked) {
    const { title, sentences } = tellCareer(world, who);
    const text = sentences.join(" ");
    assert.ok(title.includes(who.name), title);
    assert.ok(sentences.length >= 8 && sentences.length <= 18, `${sentences.length} sentences: ${text}`);
    for (const sentence of sentences) assert.match(sentence, /^[A-Z0-9].*[.]$/);
    assert.doesNotMatch(text, /undefined|NaN|null|  | ,|\b(he|she|his|her|him)\b/);
    assert.ok(text.includes(world.stables[who.stable].name), "it names the stable");
    assert.ok(who.left);
    assert.ok(text.includes(`${who.left.date.year}`), "it says when they stopped");
    assert.ok(text.includes(`${Math.floor(ageAt(who.birth, who.left.date))}`), "and at what age");
    for (const sentence of sentences) assert.ok(page().includes(sentence.slice(0, 20)), sentence);
  }
});

test("every career told happened that way", () => {
  for (const who of world.wrestlers.filter(({ left, diary }) => left && diary[0].turn === "joined")) {
    const text = tellCareer(world, who).sentences.join(" ");
    assert.doesNotMatch(text, /undefined|NaN|null|  | ,/, text);
    assert.doesNotMatch(text, /\b(level|form|timing|will)\b/, text);
    const records = who.results.map(({ wins, losses }) => `${wins}-${losses}`);
    for (const [record] of text.matchAll(/\b\d+-\d+\b/g)) assert.ok(records.includes(record), `${record}: ${text}`);
    const [first, last] = [who.joined.year, who.left?.date.year ?? 0];
    for (const [, year] of text.matchAll(/[a-z] (\d{4})\b/g)) assert.ok(+year >= first && +year <= last, `${year}: ${text}`);
  }
});

test("the worst injury is told, and the one that ended a career", () => {
  let [worst, last] = [0, 0];
  for (const who of world.wrestlers.filter(({ left, diary }) => left && diary[0].turn === "joined")) {
    const text = tellCareer(world, who).sentences.join(" ");
    const wasHurt = who.diary.some(({ causes }) => causes.some(({ why }) => why === "injury"));
    if (text.includes("worst of their injuries")) {
      assert.ok(wasHurt, text);
      const [, now, before] = /came back at (\w+(?: \d+)?).*? instead of (\w+(?: \d+)?)/.exec(text) ?? [];
      assert.ok(now === undefined || now !== before, text);
      worst++;
    }
    if (who.left!.reason !== "injury") continue;
    const { day, opponent } = who.injury!;
    assert.ok(text.includes(day === 0 ? "before their last tournament" : world.wrestlers[opponent].name), text);
    last++;
  }
  assert.ok(worst > 500 && last > 100, `${worst} with a worst injury, ${last} ended by one`);
});

test("a wrestler of the invented start can be told too", () => {
  const starters = world.wrestlers.slice(0, world.settings.start.wrestlers);
  for (const who of starters) assert.doesNotMatch(tellCareer(world, who).sentences.join(" "), /undefined|NaN|null|  | ,/);
});

test("all seventeen facts are listed", () => {
  const must = rows.filter(({ mustPass }) => mustPass);
  assert.equal(must.length, 17);
  const html = page({ name: "Bouts <b> & more" });
  assert.ok(html.includes("Bouts &lt;b&gt; &amp; more"), "every text is escaped");
  const count = (text: string): number => html.split(text).length - 1;
  assert.equal(count('<tr class="fact'), rows.length, "each fact has one row");
  // Each row shows its own simulated number, margin, real number and ranges.
  const cells = html.split('<tr class="fact').slice(1);
  for (const { name, simulated, margin, today, narrow, wide, answer, mustPass } of rows.slice(1)) {
    const found = cells.find((cell) => cell.includes(`<span class="name">${name}</span>`));
    assert.ok(found, name);
    const text = (label: string) =>
      found.split(`data-label="${label}">`)[1]?.split("</td>")[0]?.replace(/<[^>]+>/g, "");
    const measured = answer === "not simulated yet" ? simulated : `${simulated} ${margin}`;
    assert.ok(text("Simulated")?.startsWith(`${measured} `), `${name}: ${text("Simulated")}`);
    assert.equal(text("Real sumo"), today, name);
    assert.equal(text("Passes within"), narrow, name);
    assert.equal(text("Fails outside"), mustPass ? wide : undefined, name);
  }
});

test("a fact that is not simulated says so", () => {
  const html = page({ name: "Days missed", simulated: "", margin: "", answer: "not simulated yet" });
  const row = html.split('<tr class="fact').find((part) => part.includes("Days missed"));
  assert.match(row ?? "", /Not simulated yet/);
});

test("the page needs nothing from outside", () => {
  const html = page();
  assert.match(html, /^<!doctype html>/);
  assert.doesNotMatch(html, /<script|<link|<img|https?:|url\(|@import/);
});

test("the first forty years are left out", () => {
  assert.equal(START_UP, 40);
  for (const who of pickCareers(world, from)) assert.ok(who.joined.year >= from);
  // Whatever happened in the start-up years changes no fact.
  const upset = structuredClone(run);
  for (const early of upset.notes.slice(0, 6 * START_UP)) {
    early.champion.wins = 0;
    early.wrestlers = 1;
    early.recruits = 1000;
    early.newOzeki = 50;
  }
  assert.deepEqual(factRows([upset], START_UP), rows);
  upset.notes[6 * START_UP].wrestlers = 100_000;
  assert.notDeepEqual(factRows([upset], START_UP), rows, "the next year counts");
});
