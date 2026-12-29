import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createSeedState, type Area } from "@/domain";
import { LanguageProvider } from "@/i18n";
import { TownSelect } from "./TownSelect";

let id = 0;
const seed = createSeedState({ now: () => new Date("2026-12-26T09:00:00Z"), newId: () => String(++id) });
const areas = seed.areas.map(area => ({ ...area, paused: null }));
const change = (areaId: string, values: Partial<Area>) =>
  areas.map(area => area.id === areaId ? { ...area, ...values } : area);
const paused = { reason: "Road closed", at: "2026-12-26T08:00:00Z", by: "u-dispatch" };
const old = { en: "Old Town", ar: "البلدة القديمة" };

function html(list: Area[], areaId = "", locality = "", saved?: typeof old) {
  return renderToStaticMarkup(createElement(LanguageProvider, null, createElement(TownSelect, {
    areas: list, areaId, locality, saved, onChange: () => {},
  })));
}

describe("the one place field", () => {
  it("lists every town under its area, so nobody picks the area first", () => {
    const markup = html(areas);
    expect(markup.match(/<optgroup/g)).toHaveLength(areas.length);
    expect(markup.match(/<option /g)).toHaveLength(1 + areas.flatMap(area => area.localities).length);
    expect(markup).toContain('<optgroup label="Hebron area"><option value="hebron/Hebron">Hebron</option>');
    expect(markup).toMatch(/<option value="" disabled="" selected="">/);
  });

  it("shows the town that a draft or a parcel already has", () => {
    expect(html(areas, "dura", "Beit Awwa")).toContain('<option value="dura/Beit Awwa" selected="">Beit Awwa</option>');
  });

  it("keeps a paused area's towns in view, but not selectable", () => {
    expect(html(change("dura", { paused }), "dura", "Dura"))
      .toContain('<option value="dura/Dura" disabled="" selected="">Dura · unavailable</option>');
  });

  it("names the area beside a town that two areas list", () => {
    const markup = html(change("dura", { localities: [{ en: "Taffuh", ar: "تفوح" }] }));
    expect(markup).toContain(">Taffuh · Hebron<");
    expect(markup).toContain(">Taffuh · Dura<");
  });

  it("keeps a saved parcel's own town after staff remove it, and never swaps in another", () => {
    const markup = html(areas, "hebron", "Old Town", old);
    expect(markup).toContain('<option value="removed" disabled="" selected="">Old Town · unavailable</option>');
    expect(markup.match(/selected=""/g)).toHaveLength(1);
  });

  it("asks again when a draft's town no longer exists", () => {
    const markup = html(areas, "hebron", "Old Town");
    expect(markup).not.toContain("Old Town");
    expect(markup).toMatch(/<option value="" disabled="" selected="">/);
  });
});
