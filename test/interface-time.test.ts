/** The interface's dates: each language's own form, and days and months in the reader's time zone. */

import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { showIn } from "../web/src/i18n/translate.ts";
import { ago, dayAndTime, daysAgo, daysUntil, localDay, localMonth, longDate, monthAndYear, monthOf, shortDate } from "../web/src/time.ts";
import { MEMORY_LANGS } from "../src/layouts.ts";

const zone = process.env.TZ;
const inZone = (tz: string) => (process.env.TZ = tz);
after(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
  showIn("en");
});

describe("dates", () => {
  const NOW = Date.parse("2026-12-20T12:00:00Z");

  it("keep the point of a German day, and lose the one of a short month", () => {
    inZone("Europe/Rome");
    const short: Record<string, string> = { de: "3. Dez", en: "Dec 3", es: "3 dic", fr: "3 déc", it: "3 dic", ja: "12月3日", ko: "12월 3일", pt: "3 de dez", zh: "12月3日" };
    const long: Record<string, string> = {
      de: "3. Dez 2025",
      en: "Dec 3, 2025",
      es: "3 dic 2025",
      fr: "3 déc 2025",
      it: "3 dic 2025",
      ja: "2025年12月3日",
      ko: "2025년 12월 3일",
      pt: "3 de dez de 2025",
      zh: "2025年12月3日",
    };
    for (const lang of MEMORY_LANGS) {
      showIn(lang);
      assert.equal(shortDate("2026-12-03T12:00:00Z", NOW), short[lang]);
      assert.equal(shortDate("2025-12-03T12:00:00Z", NOW), long[lang]);
      assert.equal(longDate("2025-12-03T12:00:00Z"), long[lang]);
    }
  });

  it("say how long ago in days of the calendar", () => {
    inZone("Europe/Rome");
    showIn("en");
    assert.equal(ago("2026-12-20T11:59:30Z", NOW), "just now");
    assert.equal(ago("2026-12-20T11:55:00Z", NOW), "5 minutes ago");
    assert.equal(ago("2026-12-20T09:00:00Z", NOW), "3 hours ago");
    assert.equal(ago("2026-12-19T22:00:00Z", NOW), "yesterday");
    assert.equal(ago("2026-12-03T12:00:00Z", NOW), "Dec 3");
    assert.equal(ago(null), "");
    assert.equal(ago("not a date"), "");
    assert.match(dayAndTime("2026-12-19T22:00:00Z", NOW), /^yesterday, 11:00/);
    assert.equal(daysUntil("2026-12-22T12:00:00Z", NOW), 2);
  });
});

describe("the reader's day and month", () => {
  it("change at midnight where the reader is, not in Greenwich", () => {
    const NEW_YEAR_IN_ROME = Date.parse("2026-12-31T23:30:00Z");
    inZone("Europe/Rome");
    assert.equal(localMonth(NEW_YEAR_IN_ROME), "2027-01");
    assert.equal(localDay(NEW_YEAR_IN_ROME), "2027-01-01");
    assert.equal(localMonth("2026-12-31T23:30:00Z"), "2027-01");
    inZone("America/Los_Angeles");
    assert.equal(localMonth(Date.parse("2027-01-01T04:00:00Z")), "2026-12");
  });

  it("count yesterday by the calendar, also when the clocks change", () => {
    inZone("Europe/Rome");
    // Sunday 29 March 2026 has 23 hours: 24 hours before Monday 00:30 it is still Saturday.
    const monday = Date.parse("2026-03-29T22:30:00Z");
    assert.equal(localDay(monday), "2026-03-30");
    assert.equal(daysAgo("2026-03-29T10:00:00Z", monday), 1);
    assert.equal(daysAgo("2026-03-28T22:45:00Z", monday), 2);
    assert.equal(daysAgo("2026-03-29T22:10:00Z", monday), 0);
  });

  it("name a month in the language asked for, or the interface's", () => {
    showIn("de");
    assert.equal(monthOf("2026-12"), "Dezember");
    assert.equal(monthOf("2026-12", "it"), "dicembre");
    assert.equal(monthOf("december"), null);
    assert.equal(monthAndYear("2026-12", "ja"), "2026年12月");
  });
});
