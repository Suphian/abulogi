import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { pageAt } from "./navigation";
import { cameFrom } from "./trail";

const item = "/shop/shipments/ABU-1";
const seen = (...urls: string[]) => urls.map(url => ({ url, user: "a" }));

it("leads back to the last page, past the page's own filters, panels and saved form", () => {
  expect(cameFrom(seen("/shop/payouts", "/shop"), item, "a")).toEqual({ url: "/shop", steps: 1 });
  expect(cameFrom(seen("/shop", item), item, "a")).toEqual({ url: "/shop", steps: 2 });
  expect(cameFrom(seen("/office", "/office?view=late", "/office?view=late&parcel=x"), "/office?view=hold", "a"))
    .toEqual({ url: "/office", steps: 3 });
  expect(cameFrom(seen("/office/money?q=5"), "/office/money?q=5&place=overdue", "a"))
    .toEqual({ url: "/office/money?q=5", steps: 1 });
  expect(cameFrom([], item, "a")).toBeUndefined();
});

it("never offers a page that another person saw", () => {
  expect(cameFrom(seen("/shop"), item, "b")).toBeUndefined();
  expect(cameFrom([...seen("/shop"), { url: "/shop", user: "b" }], item, "b")).toEqual({ url: "/shop", steps: 1 });
});

it("leaves a panel for another page only when that page opened it", () => {
  const panel = "/dispatch?driver=x";
  expect(cameFrom(seen("/dispatch/parcels/ABU-1"), panel, "a", true)).toEqual({ url: "/dispatch/parcels/ABU-1", steps: 1 });
  expect(cameFrom(seen("/dispatch/parcels/ABU-1", panel), panel, "a", true))
    .toEqual({ url: "/dispatch/parcels/ABU-1", steps: 2 });
  expect(cameFrom(seen("/dispatch/parcels/ABU-1", "/dispatch"), panel, "a", true)).toBeUndefined();
});

it("has a name for every page, except the dispatch list on another day", () => {
  // Nobody who is signed in is led back to signing in or up.
  const pages = readdirSync("src/app/(shell)", { recursive: true, encoding: "utf8" })
    .map(file => "/" + file.replaceAll("\\", "/"))
    .filter(file => file.endsWith("/page.tsx") && !/^\/sign-(in|up)\//.test(file))
    .map(file => file.replace("/page.tsx", "").replace(/\[\w+\]/, "ABU-1"));
  expect(pages).toContain("/shop/shipments/ABU-1/edit");
  expect(pages.filter(page => !pageAt(page))).toEqual([]);
  expect(pageAt("/dispatch?view=map&driver=x")).toBe("map");
  expect(pageAt("/driver?view=parcels&stop=ABU-1")).toBe("parcels");
  expect(pageAt("/dispatch?day=2026-12-30")).toBeUndefined();
});
