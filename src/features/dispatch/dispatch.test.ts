import { describe, expect, it } from "vitest";
import {
  createSeedState, dayBoard, dayOf, exceptionsFor, execute, manifestCsv, parcelsFor, parseCarrierCsv, placesFor,
  previewCarrierRows, shopsFor,
  type Actor, type Parcel,
} from "@/domain";
import { carrierText, sampleRows, validRows } from "./carrier";
import { orderedProblems, problem } from "./ExceptionsScreen";
import { previewMessage } from "./ImportScreen";
import {
  assignmentTarget, boardParcels, checkInTarget, driverKey, manifestStops, move, priorityRun, runHistory, scanIds,
  shiftDay, validDay,
} from "./model";
import { firstTrouble, mainAction, oldAfterMinutes, placeMarks, positionAge } from "./panel";
import { visibleActions } from "./ParcelActions";
import { parcelUrl } from "./shared";
import { s } from "./strings";

const now = new Date("2026-12-26T09:00:00Z");
const day = dayOf(now);
let id = 0;
const env = { now: () => now, newId: () => String(++id) };
const state = createSeedState(env);
const actor: Actor = { kind: "user", userId: "u-dispatch" };
const parcels = parcelsFor(state, actor);
const board = dayBoard(state, actor, day, now)!;
const first = board.onTheWay[0];

describe("day and run selection", () => {
  it("uses calendar days without the browser time zone and rejects malformed dates", () => {
    expect(shiftDay("2028-03-01", -1)).toBe("2028-02-29");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(validDay("2028-02-29", day)).toBe("2028-02-29");
    for (const value of [null, "", "2027-02-29", "2027-13-32", "yesterday"]) expect(validDay(value, day)).toBe(day);
    expect(parcelUrl("A/B")).toBe("/dispatch/parcels/A%2FB");
  });
  it("counts each parcel once and prioritizes a blocked run", () => {
    const rows = boardParcels(board);
    expect(new Set(rows.map(p => p.id)).size).toBe(rows.length);
    expect(rows).toContain(board.atHub[0].parcel);
    const run = priorityRun([...board.runs].reverse())!;
    expect(run.latestUpdate?.update.kind).toBe("checkpoint");
    expect(driverKey(run.who)).toBe(driverKey(first.assignee));
    expect(driverKey(null)).toBe("");
    expect(driverKey({ kind: "carrier" })).toBe("carrier");
    expect(priorityRun([])).toBeUndefined();
    const events = runHistory(run, parcels);
    expect(events.some(e => e.update?.kind === "checkpoint" && e.parcelId === first.id)).toBe(true);
    expect(events.every(e => e.track === "parcel" && dayOf(new Date(e.at)) === day)).toBe(true);
    expect(events.map(e => e.at)).toEqual(events.map(e => e.at).sort());
  });
  it("keeps manifest stop order and scope consistent with the domain export", () => {
    const key = driverKey(first.assignee);
    const stops = manifestStops(parcels, key, day);
    const csv = manifestCsv(state, actor, key, day)!;
    expect(stops.map(p => p.id)).toEqual(csv.split("\r\n").slice(1).map(row => row.split(",")[1].replaceAll('"', "")));
    expect(manifestStops(parcels, key, "2028-01-01")).toEqual([]);
  });
  it("moves a stop without mutating the source or wrapping at the ends", () => {
    const ids = ["a", "b", "c"];
    expect(move(ids, 0, 1)).toEqual(["b", "a", "c"]);
    expect(move(ids, 2, -1)).toEqual(["a", "c", "b"]);
    expect(move(ids, 2, 1)).toBe(ids);
    expect(move(ids, 0, -1)).toBe(ids);
    expect(ids).toEqual(["a", "b", "c"]);
  });
});

describe("dispatch controls", () => {
  it("accepts scanner input and Arabic punctuation without repeated handoffs", () => {
    expect(scanIds(" abu-1001, ABU-1002\nABU-1001،abu-1003 ")).toEqual(["ABU-1001", "ABU-1002", "ABU-1003"]);
    expect(scanIds(" ,  ")).toEqual([]);
  });
  it("only offers a driver change at a shop or the hub", () => {
    expect(board.toPickUp.every(assignmentTarget)).toBe(true);
    expect(board.atHub.every(({ parcel }) => assignmentTarget(parcel))).toBe(true);
    expect([...board.onTheWay, ...board.collected, ...board.toCheck, ...board.delivered].some(assignmentTarget)).toBe(false);
    expect(board.collected.every(checkInTarget)).toBe(true);
    expect(checkInTarget(first)).toBe(false);
    expect(checkInTarget(board.atHub[0].parcel)).toBe(false);
  });
  it("honors grants, area holds and the single retry", () => {
    const actions = (p: Parcel) => visibleActions(p, () => true, true);
    expect(visibleActions(first, () => false, false)).toEqual([]);
    expect(actions(board.toCheck[0])).toContain("confirmParcel");
    expect(actions(board.problems.find(p => p.hold?.reason === "area_paused")!)).not.toContain("liftHold");
    const failed = board.problems.find(p => p.status === "attempt_failed")!;
    expect(actions(failed)).toContain("scheduleRetry");
    expect(actions({ ...failed, retryUsed: true })).not.toContain("scheduleRetry");
    expect(actions({ ...failed, retryUsed: true })).toContain("startReturn");
    expect(actions(board.delivered[0])).toEqual(["logContact", "openIssue"]);
  });
  it("links exceptions to the next concrete action", () => {
    const items = exceptionsFor(state, actor, now);
    const sorted = orderedProblems(items);
    expect(sorted.map(i => i.since)).toEqual(sorted.map(i => i.since).sort());
    const hold = items.find(i => i.kind === "hold")!;
    expect(orderedProblems([{ ...hold, kind: "late" }, hold])).toEqual([hold]);
    expect(problem(items.find(i => i.kind === "issue")!).action).toBe("resolveIssue");
    expect(problem(items.find(i => i.kind === "hold")!).action).toBe("liftHold");
    expect(problem(items.find(i => i.kind === "failed")!).action).toBe("scheduleRetry");
    expect(problem(items.find(i => i.kind === "late" && i.parcel.id === first.id)!).action).toBe("placeHold");
    expect(problem({ kind: "return_requested", parcel: first, since: first.createdAt }).action).toBe("startReturn");
  });
});

describe("the side panel and the day map", () => {
  const items = exceptionsFor(state, actor, now);
  const actions = (p: Parcel) => visibleActions(p, () => true, false);
  const main = (p: Parcel, canResolve = true) => mainAction(p, items, actions(p), canResolve);

  it("offers one next step, and none when the next move is the driver's", () => {
    expect(main(board.toCheck[0])).toEqual({ action: "confirmParcel" });
    expect(main(board.unassigned[0])).toEqual({ action: "assignParcels" });
    const failed = board.problems.find(p => p.status === "attempt_failed")!;
    expect(main(failed)?.action).toBe("scheduleRetry");
    const spent = { ...failed, retryUsed: true };
    const again = items.map(i => i.parcel.id === failed.id ? { ...i, parcel: spent } : i);
    expect(mainAction(spent, again, actions(spent), true)?.action).toBe("startReturn");
    const held = board.problems.find(p => p.hold && p.hold.reason !== "area_paused")!;
    expect(main(held)?.action).toBe("liftHold");
    // A parcel on time, with its driver, at the hub: nothing for dispatch to press.
    const calm = board.atHub.map(e => e.parcel).find(p => p.assignee && !items.some(i => i.parcel.id === p.id))!;
    expect(main(calm)).toBeNull();
    // An action the person may not take is never the main one.
    expect(mainAction(failed, items, [], true)).toBeNull();
  });
  it("puts a stop or a hold before a request, and lateness last", () => {
    const late = items.find(i => i.kind === "late")!;
    const p = late.parcel;
    const issue = { ...items.find(i => i.kind === "issue")!, parcel: p };
    const hold = { ...late, kind: "hold" as const };
    expect(firstTrouble(p, [late, issue, hold])).toBe(hold);
    expect(firstTrouble(p, [late, issue])).toBe(issue);
    expect(firstTrouble(p, [late])).toBe(late);
    expect(firstTrouble(board.toCheck[0], [late, issue])).toBeUndefined();
    // Resolving an issue needs its own permission.
    expect(mainAction(p, [issue], actions(p), true)).toEqual({ action: "resolveIssue", item: issue });
    expect(mainAction(p, [issue], actions(p), false)?.action).not.toBe("resolveIssue");
  });
  it("marks a place by its problems, late parcels and parcels without a driver", () => {
    const places = placesFor(boardParcels(board), shopsFor(state, actor), state.areas, state.settings.hub);
    const marks = places.map(place => placeMarks(place, board));
    const sum = (key: "stopped" | "late" | "free") => marks.reduce((n, m) => n + m[key], 0);
    const open = new Set(places.flatMap(place => place.parcels.map(p => p.id)));
    expect(sum("stopped")).toBe(board.problems.filter(p => open.has(p.id)).length);
    expect(sum("late")).toBe(board.late.filter(p => open.has(p.id)).length);
    expect(sum("free")).toBe(board.unassigned.filter(p => open.has(p.id)).length);
    expect(sum("free")).toBeGreaterThan(0);
    expect(placeMarks({ ...places[0], parcels: [] }, board)).toEqual({ stopped: 0, late: 0, free: 0 });
  });
  it("ages a position, except a simulated one that is still moving", () => {
    const at = new Date(now.getTime() - 12 * 60_000).toISOString();
    const fix = { userId: "u-driver-1", at, lat: 31.5, lng: 35.1, source: "pretend" as const };
    const run = { position: fix, left: 3, timing: "on_time" as const };
    expect(positionAge({ ...run, position: null }, now)).toBeNull();
    expect(positionAge(run, now)).toEqual({ minutes: 0, old: false, simulated: true });
    expect(positionAge({ ...run, left: 0 }, now)).toEqual({ minutes: 12, old: true, simulated: true });
    expect(positionAge({ ...run, timing: "finished" }, now)).toMatchObject({ minutes: 12, old: true });
    const device = { ...fix, source: "phone" as const };
    expect(positionAge({ ...run, position: device }, now)).toEqual({ minutes: 12, old: true, simulated: false });
    const edge = (minutes: number) => positionAge({ ...run,
      position: { ...device, at: new Date(now.getTime() - minutes * 60_000).toISOString() } }, now)!;
    expect(edge(oldAfterMinutes - 1).old).toBe(false);
    expect(edge(oldAfterMinutes).old).toBe(true);
    // A clock that runs ahead never gives a negative age.
    expect(edge(-3).minutes).toBe(0);
  });
});

describe("carrier preview", () => {
  it("rechecks a sample with one duplicate and imports the remaining records", () => {
    const sample = sampleRows(parcels, now);
    expect(sample.length).toBeGreaterThan(0);
    const preview = previewCarrierRows(state, actor, parseCarrierCsv(carrierText([...sample, sample[0]])));
    expect(preview.at(-1)?.problem).toBe("duplicate_row");
    expect(previewMessage(preview.at(-1)!.problem)).toBe(s.duplicate);
    expect(previewMessage("bad_row")).toBe(s.badRow);
    const rows = validRows(preview);
    expect(rows).toHaveLength(sample.length);
    const result = execute(state, actor, { type: "importCarrierReport", rows }, env);
    expect(result.ok).toBe(true);
    if (result.ok) expect(sampleRows(parcelsFor(result.value, actor), now)).toEqual([]);
  });
  it("preserves quoted fields and fractional shekels, including a signed return", () => {
    const source = parcels.find(p => p.assignee?.kind === "carrier" && p.status === "confirmed")!;
    const signedBy = 'Test, "name"\nline';
    const sample = sampleRows([{ ...source, amountDueAgorot: 15001, buyer: { ...source.buyer, name: signedBy } }], now);
    const parsed = parseCarrierCsv(carrierText(sample));
    expect(parsed[0].row).toMatchObject({ signedBy, amountAgorot: 15001 });
    expect(sampleRows([{ ...source, status: "returning" }], now)[0]).toMatchObject({
      receiptNumber: "", outcome: "returned", amountAgorot: 0,
    });
    expect(validRows(parseCarrierCsv("bad,row"))).toEqual([]);
  });
});
