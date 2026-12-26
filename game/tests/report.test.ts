import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type FactRow, factRows, mostTitles, START_UP_YEARS } from "../src/realism/facts.ts";
import { note, reigns } from "../src/realism/notes.ts";
import { reportPage } from "../src/realism/page.ts";
import { type Version, versionOf } from "../src/realism/version.ts";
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

const page = (changes: Partial<FactRow> = {}, last: Version | null = null): string =>
  reportPage({
    rows: (last ? factRows([run], START_UP, last) : rows).map((row, index) => (index === 0 ? { ...row, ...changes } : row)),
    last,
    careers: pickCareers(world, from).map((who) => tellCareer(world, who)),
    about: { seeds: [2], years: YEARS, startUpYears: START_UP, drift: null, wrestlers: 600, mostTitles: mostTitles([run], START_UP) },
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

/** What each row of the page says under a heading, without its marks. */
const column = (html: string, label: string) =>
  new Map(html.split('<tr class="fact').slice(1).map((cell) => [
    cell.split('<span class="name">')[1]!.split("</span>")[0]!,
    cell.split(`data-label="${label}">`)[1]?.split("</td>")[0],
  ]));

test("each fact is tuned to or judged by", () => {
  // Decided in the plan of piece 2, before any tuning. The number of stables is set by us so far.
  const tuned = [
    "Champion's average wins", "Yokozuna at once", "Ozeki at once", "Wrestlers gaining a salary each tournament",
    "Top-division wrestlers missing any day", "Recruits a year", "Number of stables",
    "Salaried wrestlers in the top five stables",
  ];
  const shown = new Map(page().split('<tr class="fact').slice(1).map((cell) => [
    cell.split('<span class="name">')[1]!.split("</span>")[0]!,
    cell.split('<span class="use">')[1]?.split("</span>")[0],
  ]));
  for (const { name, mustPass, use } of rows) {
    assert.equal(use, mustPass ? (tuned.includes(name) ? "tuned to" : "judged by") : null, name);
    assert.equal(shown.get(name), mustPass ? (tuned.includes(name) ? "Tuned to" : "Judged by") : undefined, name);
  }
  assert.equal(rows.filter(({ use }) => use === "judged by").length, 9);
  // The page counts both kinds apart, since only one of them proves anything.
  const passing = (kind: string) => rows.filter(({ answer, use }) => answer === "pass" && use === kind).length;
  assert.ok(page().includes(`${passing("tuned to")} of 8`) && page().includes(`${passing("judged by")} of 9`));
});

test("the change since the last version is shown", () => {
  const about = { name: "Before <this>", seeds: [2], years: YEARS };
  const last = versionOf(rows, about);
  const changeOf = (version: Version, name: string) =>
    factRows([run], START_UP, version).find((row) => row.name === name)!;

  // The same worlds again, even after the version was saved and read.
  const saved: Version = JSON.parse(JSON.stringify(last));
  for (const { name, change, isClear } of factRows([run], START_UP, saved)) {
    // One world is judged by ten years at a time, which says nothing about fifty.
    const isMissing = name === "Number of stables" || name.startsWith("Fifty years");
    assert.equal(change, isMissing ? "–" : "none", name);
    assert.equal(isClear, false, name);
  }
  // Other numbers before: each fact shows how far it moved, in its own unit.
  const moved = (name: string, by: number, index = 0): Version => {
    const other: Version = JSON.parse(JSON.stringify(last));
    other.facts[name]![index]!.average -= by;
    return other;
  };
  assert.equal(changeOf(moved("All wrestlers", 12), "All wrestlers").change, "+12");
  assert.equal(changeOf(moved("Ozeki at once", -0.25), "Ozeki at once").change, "−0.25");
  assert.equal(changeOf(moved("Perfect 15-0 champions", 0.021), "Perfect 15-0 champions").change, "+2.1 points");
  assert.equal(changeOf(moved("Strength of yokozuna", 0.03, 1), "Strength of yokozuna").change, "0.0 points, +3.0 points");
  // Luck could have moved it by both margins together. Only more than that is a clear change.
  const { margin } = last.facts["All wrestlers"]![0]!;
  assert.equal(changeOf(moved("All wrestlers", 1.9 * margin), "All wrestlers").isClear, false);
  assert.equal(changeOf(moved("All wrestlers", 2.1 * margin), "All wrestlers").isClear, true);
  // A fact the last version did not have yet, and no version at all.
  const older = moved("All wrestlers", 0);
  delete older.facts["All wrestlers"];
  assert.equal(changeOf(older, "All wrestlers").change, "new");
  for (const { name, change } of rows) assert.equal(change, "–", name);

  const html = page({}, moved("All wrestlers", 1000));
  assert.match(column(html, "Change").get("All wrestlers") ?? "", /^<b>\+1000<\/b>$/);
  assert.equal(column(html, "Change").get("Recruits a year"), "none");
  assert.ok(html.includes("Before &lt;this&gt;"), "it says since which version");
  assert.doesNotMatch(html, /other worlds/);
  assert.match(page({}, { ...last, seeds: [3] }), /other worlds/, "then part of each change is luck");
  assert.equal(column(page(), "Change").get("Recruits a year"), undefined, "nothing to compare with");
});

test("the recorded version fits the facts", () => {
  const recorded: Version = JSON.parse(readFileSync("game/last-version.json", "utf8"));
  const simulated = rows.filter(({ measured }) => measured.length > 0);
  assert.deepEqual(Object.keys(recorded.facts).sort(), simulated.map(({ name }) => name).sort());
  for (const { name, measured } of simulated) assert.equal(recorded.facts[name]!.length, measured.length, name);
  assert.ok(recorded.seeds.length >= 8 && recorded.years >= START_UP + 100);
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
