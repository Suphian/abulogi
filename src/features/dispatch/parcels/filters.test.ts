import { expect, it } from "vitest";
import { batch, readFilters } from "./filters";

it("restores the dispatch view entirely from the URL, without treating a selected parcel as a filter", () => {
  const params = new URLSearchParams({
    view: "late", q: "أحذية", area: "hebron", shop: "shop-shoes", courier: "u-driver-1",
    sort: "amount", status: "hold", parcel: "ABU-1020", limit: "120",
  });
  expect(readFilters(new URLSearchParams(params.toString()))).toEqual({
    filters: { view: "late", q: "أحذية", area: "hebron", shop: "shop-shoes", courier: "u-driver-1", sort: "amount", status: "hold" },
    limit: 120,
  });
});

it("understands old status links and ignores invalid view, sort and page values", () => {
  const read = (query: string) => readFilters(new URLSearchParams(query));
  expect(read("chip=road").filters.status).toBe("out_for_delivery");
  expect(read("chip=delivered").filters.status).toBe("delivered");
  expect(read("chip=hold").filters.status).toBe("hold");
  expect(read("status=returned&chip=hold").filters.status).toBe("returned");
  expect(read("view=bad&sort=bad&status=bad&limit=-3")).toEqual(read(""));
  expect(read("limit=Infinity").limit).toBe(batch);
});
