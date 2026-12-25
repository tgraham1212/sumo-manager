import assert from "node:assert/strict";
import { test } from "node:test";
import { ageAt, dateText, tournamentDates } from "../src/world/calendar.ts";

test("six tournaments start on second Sundays", () => {
  for (let year = 1960; year <= 2240; year++) {
    const dates = tournamentDates(year);
    assert.deepEqual(dates.map((days) => days[0]!.month), [1, 3, 5, 7, 9, 11]);
    for (const days of dates) {
      assert.equal(days.length, 15);
      const first = days[0]!;
      const weekday = new Date(Date.UTC(year, first.month - 1, first.day)).getUTCDay();
      assert.equal(weekday, 0, dateText(first));
      assert.ok(first.day >= 8 && first.day <= 14, dateText(first));
    }
  }
});

test("2027 has its announced dates", () => {
  // https://www.sumo.or.jp/Admission/schedule/
  const spans = tournamentDates(2027).map((days) => [dateText(days[0]!), dateText(days[14]!)]);
  assert.deepEqual(spans[0], ["2027-01-10", "2027-01-24"]);
  assert.deepEqual(spans, [
    ["2027-01-10", "2027-01-24"],
    ["2027-03-14", "2027-03-28"],
    ["2027-05-09", "2027-05-23"],
    ["2027-07-11", "2027-07-25"],
    ["2027-09-12", "2027-09-26"],
    ["2027-11-14", "2027-11-28"],
  ]);
});

test("age is counted in whole months", () => {
  assert.equal(ageAt({ year: 2000, month: 7 }, { year: 2027, month: 1, day: 10 }), 26.5);
  assert.equal(ageAt({ year: 2011, month: 3 }, { year: 2027, month: 3, day: 14 }), 16);
});
