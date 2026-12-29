import { expect, it } from "vitest";
import { moment } from "./strings";

it("names the day beside the time, by the Hebron calendar", () => {
  const now = new Date("2026-12-27T21:30:00Z"); // 23:30 in Hebron
  const name = (at: string) => moment(at, now, "en");
  expect(["2026-12-27T21:45:00Z", "2026-12-28T08:00:00Z", "2026-12-29T08:00:00Z", "2026-12-28"].map(name))
    .toEqual(["Today, 23:45", "Tomorrow, 10:00", "Tue 29 Dec, 10:00", "Tomorrow"]);
  expect(moment("2026-12-28T08:00:00Z", now, "ar")).toBe("غدًا، 10:00");
});
