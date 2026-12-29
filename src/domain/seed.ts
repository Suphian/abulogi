import { demoText as demo } from "./demoText";
import { townPins } from "./places";
import { shiftDay } from "./week";
import { applyCommand } from "./execute";
import { shiftAmounts } from "./money";
import { dayOf, timeOf, windowEnd } from "./rules";
import {
  SCHEMA_VERSION, type AppState, type Area, type Command, type Env, type LatLng, type Parcel,
  type ParcelDraft, type PickupPlace, type Role, type Shop, type Text2, type User,
} from "./types";

const { hebron, bethlehem, dura, halhul, yatta } = demo;

function areas(): Area[] {
  function area(id: string, name: Text2, localities: Text2[], lat: number, lng: number, feeAgorot: number): Area {
    return { id, name, localities: [name, ...localities], center: { lat, lng }, feeAgorot,
      active: true, paused: null, dailyCapacity: 45, cutoff: "14:00" };
  }
  return [
    area("hebron", hebron, [demo.einSara, demo.rasAlJura, demo.taffuh], 31.5326, 35.0998, 2000),
    area("bethlehem", bethlehem, [demo.beitJala, demo.beitSahour], 31.7054, 35.2024, 2500),
    area("dura", dura, [demo.deirSamit, demo.beitAwwa], 31.507, 35.027, 2200),
    area("halhul", halhul, [demo.beitUmmar, demo.sair], 31.58, 35.102, 2300),
    area("yatta", yatta, [demo.alKarmil, demo.asSamu], 31.445, 35.093, 2500),
  ];
}

function shops(updatedAt: string): Shop[] {
  function shop(id: string, name: Text2, address: Text2, contactName: string, suffix: string, at: LatLng): Shop {
    return { id, name, address, at, contactName, status: "active", phone: "059900" + suffix,
      payoutAccount: { bank: demo.bank.en, last4: suffix, updatedAt } };
  }
  // A store and a warehouse in different towns. The third shop only has the address the office saved.
  function places(shop: Shop, landmark: string, warehouse: Omit<PickupPlace, "id" | "name">): Shop {
    const { id, address, at } = shop;
    return { ...shop, pickupPlaces: [{ id, name: demo.store, locality: address, landmark, at },
      { id: id + "-warehouse", name: demo.warehouse, ...warehouse }] };
  }
  return [
    places(shop("shop-shoes", demo.shoes, hebron, demo.sameer.ar, "0001", { lat: 31.536, lng: 35.098 }),
      demo.juiceShop.ar, { locality: halhul, landmark: demo.greenGate.ar, at: { lat: 31.5763, lng: 35.1047 } }),
    places(shop("shop-phones", demo.phones, bethlehem, demo.omar.ar, "0002",
      { lat: 31.704, lng: 35.205 }),
      demo.sideStairs.ar, { locality: demo.beitJala, landmark: demo.blueDoor.ar, at: { lat: 31.7168, lng: 35.1852 } }),
    shop("shop-home", demo.home, dura, demo.lina.ar, "0003",
      { lat: 31.508, lng: 35.028 }),
  ];
}

function users(now: number): User[] {
  function user(id: string, name: Text2, role: Role, number: number, shopId?: string): User {
    return { id: "u-" + id, name, status: "active", roles: [role], sessions: [], shopId,
      phone: "05990000" + String(number).padStart(2, "0"), email: id + "@abulogi.example",
      ...(role === "driver" && { maxStops: 20 }) };
  }
  return [
    user("owner", demo.nour, "owner", 11),
    user("admin", demo.rami, "admin", 12),
    user("dispatch", demo.hala, "dispatcher", 13),
    user("finance", demo.yazan, "finance", 14),
    user("approver", demo.maha, "payout_approver", 15),
    user("shop-shoes", demo.sameer, "merchant", 1, "shop-shoes"),
    user("shop-phones", demo.omar, "merchant", 2, "shop-phones"),
    user("shop-home", demo.lina, "merchant", 3, "shop-home"),
    { ...user("driver-1", demo.karam, "driver", 4),
      vehicle: { kind: "van", name: "Ford Transit", plate: "DEMO-01" } },
    { ...user("driver-2", demo.dana, "driver", 5),
      vehicle: { kind: "car", name: "Skoda Fabia", plate: "DEMO-02" } },
    // No stops yet, so someone is always free to take a new shipment, in any town and at any hour.
    { ...user("driver-3", demo.tariq, "driver", 7),
      vehicle: { kind: "car", name: "Kia Rio", plate: "DEMO-04" } },
    { ...user("invited", demo.reem, "dispatcher", 16), status: "invited",
      invitedAt: new Date(now - 86400000).toISOString(), inviteExpiresAt: new Date(now + 6 * 86400000).toISOString() },
    { ...user("suspended", demo.ali, "driver", 6), status: "suspended",
      vehicle: { kind: "motorbike", name: "Honda PCX", plate: "DEMO-03" } },
  ];
}

/** Samples saved before the free driver existed get that driver too, and keep everything else. */
export function withFreeDriver(state: AppState): AppState {
  const at = state.users.findIndex(u => u.id === "u-driver-2");
  const free = users(0).find(u => u.id === "u-driver-3")!;
  if (at < 0 || state.users.some(u => u.id === free.id || u.phone === free.phone)) return state;
  return { ...state, users: state.users.toSpliced(at + 1, 0, { ...free, online: true }) };
}

// Static sample names let the prototype offer shortcuts without reading anyone's account.
export const demoPeople: User[] = users(0).filter(u => u.status === "active")
  .map(({ id, name, roles, status }) => ({ id, name, roles, status, sessions: [] }));
export function availableDemos(state: AppState) {
  return demoPeople.filter(sample => state.users.some(u => u.id === sample.id && u.status === "active"));
}
export const demoSupport = "0599000000";

// Only the fixed sample orders offered on the sign-in page and feature map.
export function demoBuyerToken(state: AppState, id = "ABU-1023") {
  if (!["ABU-1023", "ABU-1020", "ABU-1013", "ABU-1002"].includes(id)) return;
  const key = "order-" + (Number(id.slice(4)) - 1001);
  return state.parcels.find(p => p.id === id && p.submitKey === key)?.buyerToken;
}

export function createSeedState(env: Env): AppState {
  const now = env.now().getTime();
  const hour = 3600000;
  const today = dayOf(new Date(now));
  const s: AppState = {
    schemaVersion: SCHEMA_VERSION, nextParcelNumber: 1001, areas: areas(), users: users(now),
    shops: shops(new Date(now - 30 * 24 * hour).toISOString()), parcels: [], remittances: [],
    driverLocations: [], payouts: [], audit: [], issues: [], messages: [],
    settings: {
      companyName: demo.company, supportPhone: demoSupport,
      openFrom: "08:00", openTo: "18:00", workDays: [0, 1, 2, 3, 4, 6],
      carrierName: demo.carrier,
      sizeSurchargeAgorot: { small: 0, medium: 0, large: 500 }, returnFeeAgorot: 0,
      maxAmountDueAgorot: 500000, payoutDueDays: 3, allowPartPayment: true,
      serviceFeeBps: 250,
    },
  };

  const dispatch = "u-dispatch", finance = "u-finance", approver = "u-approver";
  const d1 = "u-driver-1", d2 = "u-driver-2";
  const shoes = "shop-shoes", phones = "shop-phones", home = "shop-home";
  const clock = (hours: number) => new Date(now - hours * hour);
  function run(userId: string, command: Command, hours = 0) {
    applyCommand(s, { kind: "user", userId }, command, { newId: () => env.newId(), now: () => clock(hours) });
  }
  const names = [demo.huda.ar, demo.basel.ar, demo.yasmin.ar, demo.jamal.ar,
    demo.rana.ar, demo.aya.ar, demo.kareem.ar, demo.wisam.ar];
  const landmarks = [demo.bakery.ar, demo.bookshop.ar, demo.pharmacy.ar, demo.school.ar];
  // What a box from each shop usually weighs and costs. A sale above can agree another amount.
  const goods: Record<string, [weightGrams: number, amountAgorot: number][]> = {
    [shoes]: [[900, 15000], [1200, 24000], [600, 8500], [1800, 21000], [400, 4500]],
    [phones]: [[250, 6500], [350, 13000], [200, 5500], [450, 9500]],
    [home]: [[3200, 11000], [4500, 19000], [2800, 16500], [2100, 7000]],
  };
  function order(shopId: string, areaId: string, price?: number, age = 1,
    extra?: Pick<ParcelDraft, "vehicles" | "fragile" | "pickupAt" | "pickup">) {
    const i = s.parcels.length;
    const [weightGrams, usual] = goods[shopId][s.parcels.filter(p => p.shopId === shopId).length % goods[shopId].length];
    const amount = price ?? usual;
    const area = s.areas.find(a => a.id === areaId)!;
    const locality = area.localities[i % area.localities.length];
    const center = townPins[locality.en] ?? area.center;
    const mapPin = i % 6 === 3 ? undefined : {
      lat: center.lat + (i % 9 - 4) * 0.0008, lng: center.lng + (i % 7 - 3) * 0.001,
    };
    run("u-" + shopId, { type: "createParcel", submitKey: "order-" + i, draft: {
      weightGrams, invoiceNumber: "INV-" + (i < 39 ? 201 + i : 101 + i), size: shopId === home ? "large" : "small",
      buyer: { name: names[i % names.length], locality, areaId, mapPin, phone: "0569000" + (101 + i),
        landmark: landmarks[i % landmarks.length] },
      payment: amount ? "on_delivery" : "prepaid", itemAgorot: amount, prepaidAgorot: amount ? undefined : usual,
      feeAgorot: area.feeAgorot, ...extra,
    } }, age);
    return s.parcels.at(-1)!;
  }

  // Replay the trip in order, relative to the time the demo is opened.
  function trip(p: Parcel, driver: string, step: "confirmed" | "picked_up" | "out") {
    const parcelId = p.id, parcelIds = [p.id];
    const age = (now - Date.parse(p.createdAt)) / hour;
    run(dispatch, { type: "assignParcels", parcelIds, assignee: driver === dispatch
      ? { kind: "carrier" } : { kind: "driver", userId: driver } }, age - 0.05);
    if (step === "confirmed") return p;
    run(driver, { type: "markPickedUp", parcelId }, age - 0.25);
    if (step === "out") run(driver, { type: "startDelivery", parcelIds }, age - 0.5);
    return p;
  }

  function sale(shop: string, area: string, amount: number, age: number, balance = 0, driver = d1) {
    const p = trip(order(shop, area, amount, age + 1.5), driver, "out");
    run(driver, { type: "completeDelivery", parcelId: p.id, signedBy: p.buyer.name,
      signaturePath: "M12 90 Q64 12 92 68 T170 66 L246 47",
      receipt: { amountAgorot: p.amountDueAgorot - balance, method: amount ? "cash" : "electronic",
        number: "R-" + p.id, paper: false },
      partReason: balance ? demo.balance.ar : undefined }, age);
    return p;
  }

  function shift(driver: string, age: number, difference = 0, match = true) {
    const countedAgorot = shiftAmounts(s, driver).handOverAgorot - difference;
    run(driver, { type: "endShift", countedAgorot, note: difference ? demo.cashDifference.ar : undefined }, age);
    if (match) run(finance, { type: "matchRemittance", remittanceId: s.remittances.at(-1)!.id }, age - 0.5);
  }

  function batch(p: Parcel, stage: "prepared" | "approved" | "paid" | "rejected", age: number) {
    run(finance, { type: "preparePayout", shopId: p.shopId, parcelIds: [p.id] }, age);
    const payoutId = s.payouts.at(-1)!.id;
    if (stage === "prepared") return;
    if (stage === "rejected") {
      run(approver, { type: "rejectPayout", payoutId, note: demo.invoice.ar }, age - 1);
      return;
    }
    run(approver, { type: "approvePayout", payoutId }, age - 1);
    if (stage === "paid") run(finance, { type: "confirmPayoutSent", payoutId, reference: "TR-" + p.id }, age - 2);
  }
  function refund(p: Parcel, amountAgorot: number, age: number) {
    run(finance, { type: "issueRefund", parcelId: p.id, amountAgorot, number: "RF-" + p.id,
      method: "cash", reason: demo.discount.ar }, age);
  }

  const paid = sale(shoes, "hebron", 15000, 190);
  const after = sale(phones, "bethlehem", 9500, 189);
  const late = sale(home, "dura", 22000, 185);
  shift(d1, 183);
  batch(paid, "paid", 170);
  batch(after, "paid", 164);
  batch(late, "rejected", 160);
  refund(after, 1500, 118);

  const prepared = sale(shoes, "halhul", 18000, 58);
  const approved = sale(phones, "hebron", 12500, 56);
  const before = sale(shoes, "hebron", 16000, 55);
  const full = sale(home, "yatta", 7800, 54);
  const later = sale(phones, "bethlehem", 9000, 52, 3000);
  const waived = sale(shoes, "dura", 11000, 51, 500);
  shift(d1, 49);
  run(finance, { type: "recordPayment", parcelId: later.id,
    receipt: { number: "OFF-01", amountAgorot: 3000, method: "electronic", paper: false } }, 45);
  run(finance, { type: "waiveBalance", parcelId: waived.id, reason: demo.approval.ar }, 44);
  refund(before, 2000, 43);
  refund(full, full.amountDueAgorot, 42);
  batch(prepared, "prepared", 38);
  sale(phones, "hebron", 0, 35);
  shift(d1, 34);
  batch(approved, "approved", 33);
  sale(home, "bethlehem", 14200, 33, 0, d2);
  shift(d2, 30, 500);
  sale(shoes, "hebron", 14500, 24);
  shift(d1, 20, 0, false);
  sale(shoes, "hebron", 15000, 1, 5000, d1);
  sale(phones, "dura", 6900, 1, 0, d2);
  sale(home, "halhul", 11800, 1, 0, dispatch);

  const back = trip(order(phones, "hebron", undefined, 10), d2, "picked_up");
  run(dispatch, { type: "startReturn", parcelId: back.id, reason: demo.changeOrder.ar }, 8);
  run(d2, { type: "handBackReturn", parcelId: back.id, receivedBy: demo.omar.ar }, 4);
  const returning = trip(order(shoes, "bethlehem", undefined, 6), d1, "picked_up");
  run("u-shop-shoes", { type: "requestReturn", parcelId: returning.id, reason: demo.changeSize.ar }, 5);
  run(dispatch, { type: "startReturn", parcelId: returning.id, reason: demo.shopRequest.ar }, 4);
  const failed = trip(order(shoes, "dura", undefined, 3), d1, "out");
  run(d1, { type: "reportFailure", parcelId: failed.id, reason: "no_answer", owner: "dispatch" }, 2);
  const retry = trip(order(home, "halhul", undefined, 4, { fragile: true }), d2, "out");
  run(d2, { type: "reportFailure", parcelId: retry.id, reason: "buyer_not_home", owner: "buyer" }, 2);
  const from = timeOf(clock(0));
  const to = dayOf(clock(-3)) === today ? timeOf(clock(-3)) : "23:59";
  run(dispatch, { type: "scheduleRetry", parcelId: retry.id, window: { day: today, from: from < to ? from : "23:58", to },
    buyerAgreed: true }, 1);
  const first = trip(order(shoes, "hebron"), d1, "out");
  const second = trip(order(phones, "bethlehem", 8000), d2, "out");
  run(d1, { type: "sendDriverUpdate", parcelIds: [first.id], update: { kind: "checkpoint" } }, 0.25);
  run(d2, { type: "sendDriverUpdate", parcelIds: [second.id], update: { kind: "arriving_soon" } }, 0.1);
  trip(order(shoes, "hebron", 0), d1, "picked_up");
  trip(order(phones, "bethlehem"), d2, "confirmed");
  trip(order(home, "dura"), dispatch, "confirmed");
  trip(order(shoes, "halhul", undefined, 0.1, { pickupAt: clock(0).toISOString() }), d1, "confirmed");
  const road = trip(order(phones, "dura", undefined, 4), d2, "picked_up");
  run(dispatch, { type: "placeHold", parcelId: road.id, reason: "road_closed" }, 3);
  const refused = trip(order(home, "hebron", undefined, 3), d1, "confirmed");
  applyCommand(s, { kind: "buyer", token: refused.buyerToken }, { type: "buyerRefuse", reason: demo.refusal.ar },
    { newId: () => env.newId(), now: () => clock(2) });
  const other = order(home, "halhul", undefined, 3);
  run(dispatch, { type: "placeHold", parcelId: other.id, reason: "other" }, 2);
  order(phones, "yatta", undefined, 2);
  run(dispatch, { type: "pauseArea", areaId: "yatta", reason: demo.closure.ar }, 1);
  const cancelled = order(home, "dura", undefined, 3);
  run("u-shop-home", { type: "cancelParcel", parcelId: cancelled.id, reason: demo.duplicate.ar }, 2);
  order(shoes, "hebron", undefined, 1 / 60, { pickup: { placeId: "shop-shoes-warehouse" } });
  // Leave enough of the window for the online driver to fit this card into the run.
  order(phones, "bethlehem", 7500, 0.25);
  // One pickup at Wasla covers four orders including the earlier confirmation.
  for (const areaId of ["halhul", "hebron", "bethlehem"]) trip(order(phones, areaId), d2, "confirmed");
  trip(order(home, "dura"), d1, "picked_up");
  const tomorrow = new Date(windowEnd({ day: shiftDay(today, 1), from: "10:00", to: "10:00" }));
  trip(order(shoes, "hebron", undefined, 0.5, { pickupAt: tomorrow.toISOString() }), d1, "confirmed");
  order(home, "halhul", undefined, 1, { vehicles: ["car", "van"] });
  trip(order(phones, "bethlehem", undefined, 1, { pickup: { placeId: "shop-phones-warehouse" } }), d2, "confirmed");
  const returned = trip(order(shoes, "hebron", undefined, 8), d1, "picked_up");
  run(dispatch, { type: "startReturn", parcelId: returned.id, reason: demo.changeSize.ar }, 7);
  run(d1, { type: "handBackReturn", parcelId: returned.id, receivedBy: demo.sameer.ar }, 6);
  const duplicate = order(shoes, "hebron", undefined, 3);
  run("u-shop-shoes", { type: "cancelParcel", parcelId: duplicate.id, reason: demo.duplicate.ar }, 2);
  order(shoes, "dura", undefined, 0.25);
  run("u-shop-shoes", { type: "openIssue", parcelId: first.id, kind: "help", topic: "where_is_it",
    note: demo.arrival.ar }, 0.1);
  run("u-shop-phones", { type: "openIssue", parcelId: back.id, kind: "claim", topic: "damaged",
    note: demo.damage.ar }, 0.2);
  run(d1, { type: "shareLocation", at: { lat: 31.53741, lng: 35.09217 }, source: "pretend" });
  run(d2, { type: "shareLocation", at: { lat: 31.70213, lng: 35.19622 }, source: "pretend" });
  // Two drivers start online: one with a full day, and one who is always free for a new shipment.
  for (const u of s.users) if (u.id === d2 || u.id === "u-driver-3") u.online = true;

  for (const rows of [s.messages, s.audit]) rows.sort((a, b) => a.at.localeCompare(b.at));
  return structuredClone(s);
}
