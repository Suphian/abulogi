import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { navigation } from "@/components/navigation";
import { buyerView, can, createSeedState, parcelFor, type Text2 } from "@/domain";
import { conversationsFor } from "@/domain/conversations";
import { destination, discussion, filterCatalog } from "./catalog";
import { features } from "./features";
import { areas, names, questions, statuses } from "./strings";

let seq = 0;
const seed = createSeedState({ now: () => new Date("2026-12-25T09:00:00Z"), newId: () => String(++seq) });

function bilingual(pair: Text2) {
  expect(pair.en).toMatch(/[a-z]/i);
  expect(pair.ar).toMatch(/[ء-ي]/);
}

describe("feature map", () => {
  it("has unique stable IDs, bilingual copy and a note on every unfinished item", () => {
    const ids = [...features, ...questions].map(item => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(features.map(f => f.id).sort()).toEqual(Object.keys(names).sort());
    for (const feature of features) {
      bilingual(feature.name);
      bilingual(areas[feature.area]);
      bilingual(statuses[feature.status]);
      if (feature.status !== "works") bilingual(feature.note!);
    }
    for (const question of questions) {
      bilingual(question.name);
      bilingual(question.choice);
    }
  });

  it("covers every requirement line in the spec and additions", () => {
    for (const [source, lines] of Object.entries({
      spec: [5, 11, 12, 13, 14, 15, 16, 22, 23, 24, 25, 27, 31, 32, 33, 34, 35, 41, 42, 43, 44, 45, 46, 50, 51, 52, 54],
      additions: [5, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18, 22, 24, 25, 26, 27, 28, 29, 33, 37,
        61, 62, 63, 65, 66, 67, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 99, 100, 101, 102, 103],
    })) {
      expect([...new Set(features.filter(f => f.source === source).map(f => f.line))]).toEqual(lines);
    }
  });

  it("resolves every demo to a real page and an active, permitted person", () => {
    for (const row of features) {
      const user = seed.users.find(u => u.id === row.person);
      expect(user?.status, row.id).toBe("active");
      const actor = { kind: "user", userId: user!.id } as const;
      const url = destination(seed, row);
      expect(url, row.id).toBeTruthy();
      if (row.template) {
        const params = new URL(url!, "http://localhost").searchParams;
        const message = seed.messages.find(m => m.id === params.get("message"));
        expect(message?.template, row.id).toBe(row.template);
        expect(conversationsFor(seed, actor).some(t => t.entries.some(e => e.id === message?.id)), row.id).toBe(true);
        if (params.has("to")) expect(message?.to.kind, row.id).toBe(params.get("to"));
      }
      const [path] = url!.split("?");
      const page = path.replace(/^\/b\/[^/]+$/, "/b/[token]")
        .replace(/^\/dispatch\/buyers\/[^/]+$/, "/dispatch/buyers/[parcelId]")
        .replace(/^\/office\/shops\/[^/]+$/, "/office/shops/[id]")
        .replace(/\/ABU-\d+/, "/[id]").replace(/\/manifest\/[^/]+$/, "/manifest/[driverId]");
      const folder = page.startsWith("/b/") ? "src/app" : "src/app/(shell)";
      expect(existsSync(folder + page + "/page.tsx"), row.id + " " + page).toBe(true);
      if (path.startsWith("/b/")) {
        expect(buyerView(seed, path.slice(3))?.parcelId).toBe(row.parcelId);
      } else if (path !== "/sign-in" && path !== "/messages") {
        expect(navigation(path, user!.roles, c => can(seed, actor, c)).permitted, row.id).toBe(true);
        const id = path.match(/ABU-\d+/)?.[0];
        if (id) expect(parcelFor(seed, actor, id), row.id).not.toBeNull();
      }
    }
  });

  it("opens the signed ₪150 shoe delivery in the launch example", () => {
    const demo = features.find(f => f.id === "launch.collect")!;
    const parcel = parcelFor(seed, { kind: "user", userId: demo.person }, demo.route.split("/").at(-1)!);
    expect(parcel?.shopId).toBe("shop-shoes");
    expect(parcel?.entries[0].amountAgorot).toBe(15000);
    expect(parcel?.proof?.signaturePath).toBeTruthy();
  });

  it("does not offer a demo after access is revoked", () => {
    const row = features.find(f => f.id === "shop.home")!;
    expect(destination({ ...seed, users: seed.users.filter(u => u.id !== row.person) }, row)).toBeNull();
    const users = seed.users.map(u => u.id === row.person ? { ...u, roles: [] } : u);
    expect(destination({ ...seed, users }, row)).toBeNull();
  });

  it("matches either language, combines filters and counts before status filtering", () => {
    const { rows, counts } = filterCatalog("", "driver", "later");
    expect(rows.some(f => f.id === "driver.offline")).toBe(true);
    expect(filterCatalog("QR code", "driver", "works").rows.some(f => f.id === "driver.camera")).toBe(true);
    expect(rows.every(f => f.status === "later" && f.area === "driver")).toBe(true);
    expect(counts.all).toBe(counts.works + counts.simulated + counts.later);
    expect(filterCatalog("الكاميرا", "all", "all").rows.some(f => f.id === "driver.camera")).toBe(true);
    expect(filterCatalog("CHECKPOINT", "all", "all").decisions.length).toBeGreaterThan(0);
    expect(filterCatalog("payments.refund", "all", "all").rows.map(row => row.id)).toEqual(["payments.refund"]);
    expect(filterCatalog("not-a-real-feature", "all", "all").rows).toHaveLength(0);
  });

  it("prefills a new issue with the item, its status or choice, and decision prompts", () => {
    for (const item of [...features, ...questions]) {
      const url = new URL(discussion(item, "en"));
      expect(url.origin + url.pathname).toBe("https://github.com/Suphian/abulogi/issues/new");
      const body = url.searchParams.get("body")!;
      expect(url.searchParams.get("title")).toContain(item.name.en);
      for (const value of [item.id, item.name.en, "status" in item ? statuses[item.status].en : item.choice.en,
        "Keep", "Change", "Later"]) expect(body).toContain(value);
      expect(decodeURIComponent(discussion(item, "ar").replaceAll("+", " "))).toContain(item.name.ar);
    }
  });
});
