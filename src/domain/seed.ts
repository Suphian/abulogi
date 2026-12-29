import { demoText as demo } from "./demoText";
import { townPins } from "./places";
import { applyCommand } from "./execute";
import { dayOf, timeOf } from "./rules";
import {
  SCHEMA_VERSION, type AppState, type Area, type Command, type Env, type LatLng, type Parcel,
  type ParcelDraft, type PickupPlace, type Role, type Shop, type Text2, type User,
} from "./types";

// Add missing demo contacts without replacing edits or reassigning a contact.
export function updateDemoAccounts(state: AppState): AppState {
  const defaults = state.users.some(user => !user.phone || !user.email) ? users(0) : [];
  const accounts = defaults.length ? state.users.map(user => {
    if (user.phone && user.email) return user;
    const demo = defaults.find(d => d.id === user.id);
    if (!demo) return user;
    const phone = user.phone || (state.users.some(u => u.phone === demo.phone) ? undefined : demo.phone);
    const email = user.email || (state.users.some(u => u.email?.toLowerCase() === demo.email) ? undefined : demo.email);
    return phone === user.phone && email === user.email ? user : { ...user, phone, email };
  }) : state.users;
  if (accounts.some((user, i) => user !== state.users[i])) state = { ...state, users: accounts };
  const merchant = state.users.find(user => user.id === "u-shop-shoes");
  const shop = state.shops.find(shop => shop.id === "shop-shoes");
  const rename = merchant && (
    (merchant.name.en === demo.samar.en && merchant.name.ar === demo.samar.ar) ||
    (merchant.name.en === "Samir" && merchant.name.ar === demo.sameer.ar)
  );
  const contact = shop?.contactName === demo.samar.ar;
  if (!rename && !contact) return state;
  return {
    ...state,
    users: rename ? state.users.map(u => u === merchant ? { ...u, name: demo.sameer } : u) : state.users,
    shops: contact ? state.shops.map(s => s === shop ? { ...s, contactName: demo.sameer.ar } : s) : state.shops,
  };
}

const { hebron, bethlehem, dura, halhul, yatta } = demo;

function areas(): Area[] {
  function area(id: string, name: Text2, localities: Text2[], lat: number, lng: number, feeAgorot: number): Area {
    return { id, name, localities: [name, ...localities], center: { lat, lng }, feeAgorot,
      costAgorot: feeAgorot - 750, active: true, paused: null, dailyCapacity: 45, cutoff: "14:00" };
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
    { ...user("invited", demo.reem, "dispatcher", 16), status: "invited",
      invitedAt: new Date(now - 86400000).toISOString(), inviteExpiresAt: new Date(now + 6 * 86400000).toISOString() },
    { ...user("suspended", demo.ali, "driver", 6), status: "suspended",
      vehicle: { kind: "motorbike", name: "Honda PCX", plate: "DEMO-03" } },
  ];
}

// Only this seeded order is offered by the public prototype shortcut.
export function demoBuyerToken(state: AppState) {
  return state.parcels.find(p => p.id === "ABU-1023" && p.submitKey === "order-22")?.buyerToken;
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
      companyName: demo.company, supportPhone: "0599000000",
      openFrom: "08:00", openTo: "18:00", workDays: [0, 1, 2, 3, 4, 6],
      carrierName: demo.carrier,
      sizeSurchargeAgorot: { small: 0, medium: 0, large: 500 }, returnFeeAgorot: 0,
      maxAmountDueAgorot: 500000, payoutDueDays: 3, allowPartPayment: true,
      hub: { name: demo.hub, at: { lat: 31.549, lng: 35.093 } },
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
  const window = { day: today, from: "10:00", to: "14:00" };
  // What each shop sells, with its usual price. A sale above can agree another amount.
  const goods: Record<string, [contents: string, amountAgorot: number][]> = {
    [shoes]: [[demo.trainers.ar, 15000], [demo.leatherShoes.ar, 24000], [demo.sandals.ar, 8500],
      [demo.boots.ar, 21000], [demo.slippers.ar, 4500]],
    [phones]: [[demo.charger.ar, 6500], [demo.headphones.ar, 13000], [demo.phoneCase.ar, 5500], [demo.powerBank.ar, 9500]],
    [home]: [[demo.cups.ar, 11000], [demo.cooker.ar, 19000], [demo.blanket.ar, 16500], [demo.scale.ar, 7000]],
  };
  function order(shopId: string, areaId: string, price?: number, age = 0,
    extra?: Pick<ParcelDraft, "vehicles" | "fragile" | "pickup">) {
    const i = s.parcels.length;
    const [contents, usual] = goods[shopId][s.parcels.filter(p => p.shopId === shopId).length % goods[shopId].length];
    const amount = price ?? usual;
    const area = s.areas.find(a => a.id === areaId)!;
    const locality = area.localities[i % area.localities.length];
    const center = townPins[locality.en] ?? area.center;
    const mapPin = i % 6 === 3 ? undefined : {
      lat: center.lat + (i % 9 - 4) * 0.0008, lng: center.lng + (i % 7 - 3) * 0.001,
    };
    run("u-" + shopId, { type: "createParcel", submitKey: "order-" + i, draft: {
      contents, invoiceNumber: "INV-" + (201 + i), size: shopId === home ? "large" : "small",
      buyer: { name: names[i % names.length], locality, areaId, mapPin, phone: "0569000" + (101 + i),
        landmark: landmarks[i % landmarks.length] },
      payment: amount ? "on_delivery" : "prepaid", amountDueAgorot: amount, ...extra,
    } }, age + 48);
    return s.parcels.at(-1)!;
  }

  // Replay the same scans as a working route. Older orders use historical delivery windows.
  function assign(parcelIds: string[], driver: string, age: number) {
    run(dispatch, { type: "assignParcels", parcelIds, assignee: driver === dispatch
      ? { kind: "carrier" } : { kind: "driver", userId: driver } }, age);
  }
  function route(p: Parcel, driver: string, step: "confirmed" | "collected" | "picked_up" | "out",
                 age = 0, pickupDriver = driver, hubAge = age + 5) {
    const parcelId = p.id, parcelIds = [p.id];
    const time = timeOf(clock(age));
    const w = age ? { day: dayOf(clock(age)), from: time < "10:00" ? "00:00" : "09:00",
      to: time > "17:00" ? "23:59" : "17:00" } : window;
    run(dispatch, { type: "confirmParcel", parcelId, window: w }, age + 43);
    assign(parcelIds, pickupDriver, age + 32);
    if (step === "confirmed") return p;
    run(pickupDriver, { type: "markPickedUp", parcelId }, step === "collected" ? 0.25 : hubAge + 1);
    if (step === "collected") return p;
    run(pickupDriver, { type: "arriveAtHub", parcelIds }, hubAge);
    if (pickupDriver !== driver) assign(parcelIds, driver, hubAge - 0.25);
    if (step === "out") run(driver, { type: "startDelivery", parcelIds }, age + 3);
    return p;
  }

  function sale(shop: string, area: string, amount: number, age: number, paid = amount,
                driver = d1, pickupDriver = driver) {
    const waitHours = 1 + (s.parcels.length % 5) / 2;
    const p = route(order(shop, area, amount, age), driver, "out", age, pickupDriver, age + 3 + waitHours);
    run(driver, { type: "completeDelivery", parcelId: p.id, signedBy: p.buyer.name,
      signaturePath: "M12 90 Q64 12 92 68 T170 66 L246 47",
      receipt: paid ? { amountAgorot: paid, method: "cash", number: "R-" + p.id, paper: false } : undefined,
      partReason: paid < amount ? demo.balance.ar : undefined }, age);
    return p;
  }

  function shift(driver: string, age: number, difference = 0, match = true) {
    const held = s.parcels.flatMap(p => p.entries).filter(e => e.by === driver && e.stage === "held" && e.method === "cash");
    const countedAgorot = held.reduce((sum, e) => sum + e.amountAgorot, 0) - difference;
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
  const later = sale(phones, "bethlehem", 9000, 52, 6000);
  const waived = sale(shoes, "dura", 11000, 51, 10500);
  shift(d1, 49);
  run(finance, { type: "recordPayment", parcelId: later.id,
    receipt: { number: "OFF-01", amountAgorot: 3000, method: "electronic", paper: false } }, 45);
  run(finance, { type: "waiveBalance", parcelId: waived.id, reason: demo.approval.ar }, 44);
  refund(before, 2000, 43);
  refund(full, 7800, 42);
  batch(prepared, "prepared", 38);
  batch(approved, "approved", 37);
  sale(phones, "hebron", 0, 35);
  sale(home, "bethlehem", 14200, 33, 14200, d2);
  shift(d2, 30, 500);
  sale(shoes, "hebron", 14500, 24);
  shift(d1, 20, 0, false);
  sale(shoes, "hebron", 15000, 1, 10000, d1, d2);
  sale(phones, "dura", 6900, 1, 6900, d2, d1);
  sale(home, "halhul", 11800, 1, 11800, dispatch);

  const back = route(order(phones, "hebron"), d2, "picked_up", 0, d2, 25);
  run(dispatch, { type: "startReturn", parcelId: back.id, reason: demo.changeOrder.ar }, 8);
  run(d2, { type: "startDelivery", parcelIds: [back.id] }, 7);
  run(d2, { type: "handBackReturn", parcelId: back.id, receivedBy: demo.omar.ar }, 4);
  const returning = route(order(shoes, "bethlehem"), d1, "picked_up");
  run("u-shop-shoes", { type: "requestReturn", parcelId: returning.id, reason: demo.changeSize.ar }, 5);
  run(dispatch, { type: "startReturn", parcelId: returning.id, reason: demo.shopRequest.ar }, 4);
  run(d1, { type: "startDelivery", parcelIds: [returning.id] }, 3);
  const failed = route(order(shoes, "dura"), d1, "out");
  run(d1, { type: "reportFailure", parcelId: failed.id, reason: "no_answer", owner: "dispatch" }, 2);
  run(dispatch, { type: "arriveAtHub", parcelIds: [failed.id] }, 1.25);
  const retry = route(order(home, "halhul", undefined, 0, { fragile: true }), d2, "out");
  run(d2, { type: "reportFailure", parcelId: retry.id, reason: "buyer_not_home", owner: "buyer" }, 2);
  const retryEnd = timeOf(clock(0)) > "18:00" ? "23:59" : "18:00";
  run(dispatch, { type: "scheduleRetry", parcelId: retry.id, window: { day: today, from: "15:00", to: retryEnd },
    buyerAgreed: true }, 1);
  const first = route(order(shoes, "hebron"), d1, "out");
  const second = route(order(phones, "bethlehem", 8000), d2, "out", 0, d2, 25);
  run(d1, { type: "sendDriverUpdate", parcelIds: [first.id], update: { kind: "checkpoint" } }, 0.25);
  run(d2, { type: "sendDriverUpdate", parcelIds: [second.id], update: { kind: "arriving_soon" } }, 0.1);
  route(order(shoes, "hebron", 0), d1, "picked_up", 0, d1, 2.5);
  route(order(phones, "bethlehem"), d2, "confirmed");
  route(order(home, "dura"), dispatch, "confirmed");
  const check = route(order(shoes, "halhul"), d1, "confirmed");
  run(dispatch, { type: "placeHold", parcelId: check.id, reason: "check_order", note: demo.checkNumber.ar }, 4);
  const road = route(order(phones, "dura"), d2, "picked_up", 0, d2, 25);
  run(dispatch, { type: "placeHold", parcelId: road.id, reason: "road_closed" }, 3);
  const refused = route(order(home, "hebron"), d1, "confirmed");
  applyCommand(s, { kind: "buyer", token: refused.buyerToken }, { type: "buyerRefuse", reason: demo.refusal.ar },
    { newId: () => env.newId(), now: () => clock(2) });
  const other = order(home, "halhul");
  run(dispatch, { type: "placeHold", parcelId: other.id, reason: "other" }, 2);
  order(phones, "yatta");
  run(dispatch, { type: "pauseArea", areaId: "yatta", reason: demo.closure.ar }, 1);
  const cancelled = order(home, "dura");
  run("u-shop-home", { type: "cancelParcel", parcelId: cancelled.id, reason: demo.duplicate.ar }, 2);
  const submitted = order(shoes, "hebron", undefined, 0, { pickup: { placeId: "shop-shoes-warehouse" } });
  run("u-shop-shoes", { type: "requestPickup", parcelIds: [submitted.id] }, 1);
  order(phones, "bethlehem", 7500);
  // One pickup at Wasla's store covers four orders including the earlier confirmation.
  for (const areaId of ["halhul", "hebron", "bethlehem"]) route(order(phones, areaId), d2, "confirmed");
  route(order(home, "dura"), d1, "picked_up", 0, d2, 0.75);
  route(order(shoes, "hebron"), d1, "collected");
  const awaiting = order(home, "halhul", undefined, 0, { vehicles: ["car", "van"] });
  run(dispatch, { type: "confirmParcel", parcelId: awaiting.id, window }, 25);
  // Its warehouse is a second stop for the same driver.
  route(order(phones, "bethlehem", undefined, 0, { pickup: { placeId: "shop-phones-warehouse" } }), d2, "confirmed");
  run("u-shop-shoes", { type: "openIssue", parcelId: first.id, kind: "help", topic: "where_is_it",
    note: demo.arrival.ar }, 0.1);
  run("u-shop-phones", { type: "openIssue", parcelId: back.id, kind: "claim", topic: "damaged",
    note: demo.damage.ar }, 0.2);
  run(d1, { type: "shareLocation", at: { lat: 31.53741, lng: 35.09217 }, source: "pretend" });
  run(d2, { type: "shareLocation", at: { lat: 31.70213, lng: 35.19622 }, source: "pretend" });

  for (const rows of [s.messages, s.audit]) rows.sort((a, b) => a.at.localeCompare(b.at));
  return structuredClone(s);
}
