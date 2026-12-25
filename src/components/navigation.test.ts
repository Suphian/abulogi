import { describe, expect, it } from "vitest";
import type { Command } from "@/domain";
import { navigation } from "./navigation";

function grants(...commands: Command["type"][]) {
  return (name: Command["type"]) => commands.includes(name);
}

describe("workspace links and direct navigation", () => {
  it("keeps a finance page hidden even when the office home is available", () => {
    const menu = navigation("/office/close", ["payout_approver"], grants("approvePayout"));
    expect(menu.visible.map(item => item.href)).toEqual(["/office", "/office/settlements"]);
    expect(menu.permitted).toBe(false);
  });

  it("limits reports to owners", () => {
    expect(navigation("/office/reports", ["admin"], grants("inviteUser")).permitted).toBe(false);
    expect(navigation("/office/reports", ["owner"], grants()).permitted).toBe(true);
  });

  it("includes both of a person's workspaces and selects the deepest link", () => {
    const menu = navigation("/shop/shipments/ABU-001/edit", ["merchant", "driver"],
      grants("createParcel", "endShift"));
    expect(menu.visible.map(item => item.href)).toEqual([
      "/driver", "/driver/shift", "/shop", "/shop/new", "/shop/shipments", "/shop/returns", "/shop/payouts",
    ]);
    expect(menu.current?.href).toBe("/shop/shipments");
    expect(menu.permitted).toBe(true);
  });

  it.each([
    ["/dispatch/manifest/driver", "/dispatch", "assignParcels"],
    ["/dispatch/parcels/ABU-001", "/dispatch/parcels", "assignParcels"],
    ["/driver/stops/ABU-001/complete", "/driver", "endShift"],
    ["/shop/shipments/ABU-001/label", "/shop/shipments", "createParcel"],
  ] as const)("protects %s with its own workspace grant", (path, href, command) => {
    expect(navigation(path, [], grants()).permitted).toBe(false);
    const menu = navigation(path, [], grants(command));
    expect(menu.current?.href).toBe(href);
    expect(menu.permitted).toBe(true);
  });

  it("does not treat a similar prefix as a workspace", () => {
    expect(navigation("/shops", ["merchant"], grants("createParcel")).permitted).toBe(false);
  });
});
