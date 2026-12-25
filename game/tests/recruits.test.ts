import assert from "node:assert/strict";
import { test } from "node:test";
import { NOBODY } from "../src/careers/offers.ts";
import { ABROAD, entryFor, specialRank } from "../src/careers/recruits.ts";
import { rankText } from "../src/world/types.ts";
import { newWorld } from "../src/world/start.ts";
import { type Played, playTournament } from "../src/world/world.ts";
import { mean, runYears, settings } from "./help.ts";

const worlds = [1, 2].map((seed) => runYears(seed, 20));
const recruits = worlds.flatMap(({ world }) => world.wrestlers.slice(world.settings.start.wrestlers));

test("about sixty-one join each year", () => {
  const yearly = worlds.map(({ played }) => played.reduce((sum, { joined }) => sum + joined.length, 0) / 20);
  assert.ok(mean(yearly) >= 58 && mean(yearly) <= 64, yearly.join());
  // One world of 20 years moves by about 1.7 a year through luck alone.
  for (const one of yearly) assert.ok(one > 55 && one < 67, yearly.join());
});

test("a recruit has a past", () => {
  for (const who of recruits) {
    const age = who.joined.year - who.birth.year + (who.joined.month - who.birth.month) / 12;
    assert.ok(age >= 15 && age < 26, `${who.name} joined at ${age}`);
    for (const { event, year, best } of who.past) {
      assert.ok(event !== "" && year === who.joined.year - 1 && best >= 1 && best <= 32);
    }
  }
  assert.ok(recruits.some(({ past }) => past.length > 0));
  assert.ok(new Set(recruits.map(({ route }) => route)).size === 5);
});

test("after a year a recruit stands where the rating scale says", () => {
  // The scale has 30 to 40 for a typical teenager and 100 for a typical university recruit.
  const [teenagers, graduates]: number[][] = [[], []];
  const world = newWorld(3, settings());
  const played: Played[] = [];
  for (let i = 0; i < 6 * 20; i++) {
    played.push(playTournament(world));
    for (const id of played.at(-6)?.joined ?? []) {
      const { left, route, level } = world.wrestlers[id]!;
      if (!left && route <= 1) teenagers!.push(level);
      if (!left && route === 3) graduates!.push(level);
    }
  }
  const middle = (levels: number[]) => levels.sort((a, b) => a - b)[Math.floor(levels.length / 2)]!;
  assert.ok(teenagers!.length > 500 && graduates!.length > 100);
  assert.ok(middle(teenagers!) >= 30 && middle(teenagers!) <= 40, `teenagers: ${middle(teenagers!)}`);
  assert.ok(Math.abs(middle(graduates!) - 100) <= 5, `graduates: ${middle(graduates!)}`);
});

test("an amateur stage has only so many places", () => {
  // One champion, one beaten finalist, two beaten semi-finalists, and so on.
  for (const { world } of worlds) {
    const taken = new Map<string, number>();
    for (const { past } of world.wrestlers) {
      for (const { event, year, best } of past) {
        const stage = `${event} ${year}, last ${best}`;
        taken.set(stage, (taken.get(stage) ?? 0) + 1);
        assert.ok(taken.get(stage)! <= Math.max(1, best / 2), stage);
      }
    }
    assert.ok(taken.size > 100, `${taken.size} stages`);
  }
});

test("a recruit joins a stable that made an offer", () => {
  for (const { world } of worlds) {
    for (const who of world.wrestlers.slice(world.settings.start.wrestlers)) {
      const offers = world.choices.filter(({ chosen }) => chosen === who.id);
      assert.ok(offers.some(({ stable }) => stable === who.stable), who.name);
      const cause = who.diary[0]?.causes.find(({ why }) => why === "offers");
      assert.ok(cause?.why === "offers" && cause.stable === who.stable && cause.reason !== undefined);
      assert.equal(cause.offers, new Set(offers.map(({ stable }) => stable)).size);
    }
  }
});

test("stables with a better name attract more", () => {
  // Among recruits with several offers, the stable with the most fame should win more than its share.
  const chosen = recruits.flatMap(({ diary }) => diary[0]?.causes ?? []);
  const many = chosen.filter((cause) => cause.why === "offers" && cause.offers >= 2);
  const byName = many.filter((cause) => cause.why === "offers" && cause.reason === "name");
  const expected = many.reduce((sum, cause) => sum + (cause.why === "offers" ? 1 / cause.offers : 0), 0);
  assert.ok(many.length > 200, `${many.length}`);
  assert.ok(byName.length > 1.15 * expected, `${byName.length}, and ${expected} by luck alone`);
});

test("a name counts as the reason only when it is better than the others", () => {
  for (const { world } of worlds) {
    // In the first tournament no stable has any fame yet.
    const first = world.wrestlers.filter(({ id, joined }) => id >= world.settings.start.wrestlers &&
      joined.year === world.settings.start.year && joined.month === 1);
    assert.ok(first.length > 0);
    for (const { name, diary } of first) {
      const cause = diary[0]?.causes.find(({ why }) => why === "offers");
      assert.ok(cause?.why === "offers" && cause.reason !== "name", name);
    }
  }
});

test("a recruit never takes the name of a stable master", () => {
  for (const { world } of worlds) {
    const masters = new Set(world.stables.map(({ master }) => master));
    for (const { name } of world.wrestlers) assert.ok(!masters.has(name), name);
  }
});

test("a stable has one place for a wrestler from abroad", () => {
  for (const { world } of worlds) {
    for (const stable of world.stables) {
      const foreign = world.wrestlers.filter((who) => who.stable === stable.id && who.route === ABROAD && !who.left);
      assert.ok(foreign.length <= 1, `${stable.name}: ${foreign.length}`);
    }
  }
});

test("a qualified recruit starts higher", () => {
  assert.equal(entryFor(8, false), "makushita");
  assert.equal(entryFor(16, false), "sandanme");
  assert.equal(entryFor(32, false), "");
  assert.equal(entryFor(4, true), "sandanme");
  assert.equal(entryFor(8, true), "");

  let special = 0;
  for (const { world, played } of worlds) {
    played.forEach(({ joined, entrants }) => {
      for (const id of joined) {
        const rank = specialRank(world.wrestlers[id]!);
        const place = entrants.find((entrant) => entrant.id === id);
        assert.equal(place !== undefined, rank !== null);
        if (!rank || !place) continue;
        special++;
        assert.ok(place.special);
        assert.match(rankText(place.rank), /^(makushita 60|sandanme 80) west$/);
        // Nobody else's place is taken: someone else holds the same rank, or left it empty.
        const regular = entrants.filter((entrant) => !entrant.special);
        assert.equal(new Set(regular.map((entrant) => rankText(entrant.rank))).size, regular.length);
      }
    });
  }
  assert.ok(special > 100, `${special} special entrants in 40 years`);
});

test("a choice of nobody is allowed", () => {
  const { choices } = worlds[0]!.world;
  assert.ok(choices.some(({ chosen }) => chosen === NOBODY));
});
