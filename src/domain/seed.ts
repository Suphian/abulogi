import { applyCommand } from "./execute";
import { dayOf, timeOf } from "./rules";
import {
  SCHEMA_VERSION, type AppState, type Area, type Command, type Env, type Parcel,
  type Role, type Shop, type Text2, type User,
} from "./types";

const text = (en: string, ar: string): Text2 => ({ en, ar });
const hebron = text("Hebron", "الخليل");
const bethlehem = text("Bethlehem", "بيت لحم");
const dura = text("Dura", "دورا");
const halhul = text("Halhul", "حلحول");
const yatta = text("Yatta", "يطا");

function areas(): Area[] {
  function area(id: string, name: Text2, localities: Text2[], lat: number, lng: number, feeAgorot: number): Area {
    return { id, name, localities: [name, ...localities], center: { lat, lng }, feeAgorot,
      costAgorot: feeAgorot - 750, active: true, paused: null, dailyCapacity: 45, cutoff: "14:00" };
  }
  return [
    area("hebron", hebron, [text("Ein Sara", "عين سارة"), text("Ras al-Jura", "رأس الجورة"),
      text("Taffuh", "تفوح")], 31.5326, 35.0998, 2000),
    area("bethlehem", bethlehem, [text("Beit Jala", "بيت جالا"), text("Beit Sahour", "بيت ساحور")],
      31.7054, 35.2024, 2500),
    area("dura", dura, [text("Deir Samit", "دير سامت"), text("Beit Awwa", "بيت عوا")], 31.507, 35.027, 2200),
    area("halhul", halhul, [text("Beit Ummar", "بيت أمر"), text("Sa'ir", "سعير")], 31.58, 35.102, 2300),
    area("yatta", yatta, [text("Al-Karmil", "الكرمل"), text("As-Samu", "السموع")], 31.445, 35.093, 2500),
  ];
}

function shops(updatedAt: string): Shop[] {
  function shop(id: string, name: Text2, address: Text2, contactName: string, suffix: string): Shop {
    return { id, name, address, contactName, status: "active", phone: "059900" + suffix,
      payoutAccount: { bank: "Demo Bank", last4: suffix, updatedAt } };
  }
  return [
    shop("shop-shoes", text("Khutwa Shoes", "أحذية خطوة"), hebron, "سمر", "0001"),
    shop("shop-phones", text("Wasla Phone Accessories", "وصلة لإكسسوارات الجوال"), bethlehem, "عمر", "0002"),
    shop("shop-home", text("Dar Home Goods", "دار للأدوات المنزلية"), dura, "لينا", "0003"),
  ];
}

function users(now: number): User[] {
  function user(id: string, name: Text2, role: Role, number?: number, shopId?: string): User {
    return { id: "u-" + id, name, status: "active", roles: [role], sessions: [], shopId,
      ...(number ? { phone: "059900000" + number } : { email: id + "@abulogi.example" }),
      ...(role === "driver" && { maxStops: 20 }) };
  }
  return [
    user("owner", text("Nour", "نور"), "owner"),
    user("admin", text("Rami", "رامي"), "admin"),
    user("dispatch", text("Hala", "هالة"), "dispatcher"),
    user("finance", text("Yazan", "يزن"), "finance"),
    user("approver", text("Maha", "مها"), "payout_approver"),
    user("shop-shoes", text("Samar", "سمر"), "merchant", 1, "shop-shoes"),
    user("shop-phones", text("Omar", "عمر"), "merchant", 2, "shop-phones"),
    user("shop-home", text("Lina", "لينا"), "merchant", 3, "shop-home"),
    user("driver-1", text("Karam", "كرم"), "driver", 4),
    user("driver-2", text("Dana", "دانا"), "driver", 5),
    { ...user("invited", text("Reem", "ريم"), "dispatcher"), status: "invited",
      invitedAt: new Date(now - 86400000).toISOString(), inviteExpiresAt: new Date(now + 6 * 86400000).toISOString() },
    { ...user("suspended", text("Ali", "علي"), "driver", 6), status: "suspended" },
  ];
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
      companyName: text("AbuLogi", "أبو لوجي"), supportPhone: "0599000000",
      openFrom: "08:00", openTo: "18:00", workDays: [0, 1, 2, 3, 4, 6],
      carrierName: text("South Express", "سريع الجنوب"),
      sizeSurchargeAgorot: { small: 0, medium: 0, large: 500 }, returnFeeAgorot: 0,
      maxAmountDueAgorot: 500000, payoutDueDays: 3, allowPartPayment: true,
      hub: { name: text("Hebron sorting hub", "مركز الفرز في الخليل"), at: { lat: 31.549, lng: 35.093 } },
    },
  };

  const dispatch = "u-dispatch", finance = "u-finance", approver = "u-approver";
  const d1 = "u-driver-1", d2 = "u-driver-2";
  const shoes = "shop-shoes", phones = "shop-phones", home = "shop-home";
  const clock = (hours: number) => new Date(now - hours * hour);
  function run(userId: string, command: Command, hours = 0) {
    applyCommand(s, { kind: "user", userId }, command, { newId: () => env.newId(), now: () => clock(hours) });
  }
  const names = ["هدى", "باسل", "ياسمين", "جمال", "رنا", "آية", "كريم", "وسام"];
  const landmarks = ["مقابل المخبز", "بجانب المكتبة", "فوق الصيدلية", "المدخل الثاني قرب المدرسة"];
  const window = { day: today, from: "10:00", to: "14:00" };
  function order(shopId: string, areaId: string, amount = 15000, age = 0) {
    const i = s.parcels.length;
    const area = s.areas.find(a => a.id === areaId)!;
    const locality = area.localities[i % area.localities.length];
    const contents = shopId === shoes ? "حذاء رياضي" : shopId === phones ? "شاحن وغطاء جوال" : "طقم أكواب";
    run("u-" + shopId, { type: "createParcel", submitKey: "order-" + i, draft: {
      contents, invoiceNumber: "INV-" + (201 + i), size: shopId === home ? "large" : "small",
      buyer: { name: names[i % names.length], locality, areaId, phone: "0569000" + (101 + i),
        landmark: landmarks[i % landmarks.length] },
      payment: amount ? "on_delivery" : "prepaid", amountDueAgorot: amount,
    } }, age + 48);
    return s.parcels.at(-1)!;
  }

  // Replay the same scans as a working route. Older orders use historical delivery windows.
  function route(p: Parcel, driver: string, step: "confirmed" | "picked_up" | "out", age = 0) {
    const parcelId = p.id, parcelIds = [p.id];
    const time = timeOf(clock(age));
    const w = age ? { day: dayOf(clock(age)), from: time < "10:00" ? "00:00" : "09:00",
      to: time > "17:00" ? "23:59" : "17:00" } : window;
    run(dispatch, { type: "confirmParcel", parcelId, window: w }, age + 43);
    run(dispatch, { type: "assignParcels", parcelIds, assignee: driver === dispatch
      ? { kind: "carrier" } : { kind: "driver", userId: driver } }, age + 32);
    if (step === "confirmed") return p;
    run(driver, { type: "markPickedUp", parcelId }, age + 25);
    run(driver, { type: "arriveAtHub", parcelIds }, age + 19);
    if (step === "out") run(driver, { type: "startDelivery", parcelIds }, age + 3);
    return p;
  }

  function sale(shop: string, area: string, amount: number, age: number, paid = amount, driver = d1) {
    const p = route(order(shop, area, amount, age), driver, "out", age);
    run(driver, { type: "completeDelivery", parcelId: p.id, signedBy: p.buyer.name,
      signaturePath: "M12 90 Q64 12 92 68 T170 66 L246 47",
      receipt: paid ? { amountAgorot: paid, method: "cash", number: "R-" + p.id, paper: false } : undefined,
      partReason: paid < amount ? "الباقي في المكتب" : undefined }, age);
    return p;
  }

  function shift(driver: string, age: number, difference = 0, match = true) {
    const held = s.parcels.flatMap(p => p.entries).filter(e => e.by === driver && e.stage === "held");
    const countedAgorot = held.reduce((sum, e) => sum + e.amountAgorot, 0) - difference;
    run(driver, { type: "endShift", countedAgorot }, age);
    if (match) run(finance, { type: "matchRemittance", remittanceId: s.remittances.at(-1)!.id }, age - 0.5);
  }

  function batch(p: Parcel, stage: "prepared" | "approved" | "paid" | "rejected", age: number) {
    run(finance, { type: "preparePayout", shopId: p.shopId, parcelIds: [p.id] }, age);
    const payoutId = s.payouts.at(-1)!.id;
    if (stage === "prepared") return;
    if (stage === "rejected") {
      run(approver, { type: "rejectPayout", payoutId, note: "مراجعة الفاتورة" }, age - 1);
      return;
    }
    run(approver, { type: "approvePayout", payoutId }, age - 1);
    if (stage === "paid") run(finance, { type: "confirmPayoutSent", payoutId, reference: "TR-" + p.id }, age - 2);
  }
  function refund(p: Parcel, amountAgorot: number, age: number) {
    run(finance, { type: "issueRefund", parcelId: p.id, amountAgorot, number: "RF-" + p.id,
      method: "cash", reason: "خصم من المحل" }, age);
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
  run(finance, { type: "waiveBalance", parcelId: waived.id, reason: "موافقة المحل" }, 44);
  refund(before, 2000, 43);
  refund(full, 7800, 42);
  batch(prepared, "prepared", 38);
  batch(approved, "approved", 37);
  sale(phones, "hebron", 0, 35);
  sale(home, "bethlehem", 14200, 33, 14200, d2);
  shift(d2, 30, 500);
  sale(shoes, "hebron", 14500, 24);
  shift(d1, 20, 0, false);
  sale(shoes, "hebron", 15000, 1, 10000);
  sale(phones, "dura", 6900, 1, 6900, d2);
  sale(home, "halhul", 11800, 1, 11800, dispatch);

  const back = route(order(phones, "hebron"), d2, "picked_up");
  run(dispatch, { type: "startReturn", parcelId: back.id, reason: "تغيير الطلب" }, 8);
  run(d2, { type: "handBackReturn", parcelId: back.id, receivedBy: "عمر" }, 4);
  const returning = route(order(shoes, "bethlehem"), d1, "picked_up");
  run("u-shop-shoes", { type: "requestReturn", parcelId: returning.id, reason: "تغيير المقاس" }, 5);
  run(dispatch, { type: "startReturn", parcelId: returning.id, reason: "طلب المحل" }, 4);
  const failed = route(order(shoes, "dura"), d1, "out");
  run(d1, { type: "reportFailure", parcelId: failed.id, reason: "no_answer", owner: "dispatch" }, 2);
  const retry = route(order(home, "halhul"), d2, "out");
  run(d2, { type: "reportFailure", parcelId: retry.id, reason: "buyer_not_home", owner: "buyer" }, 2);
  run(dispatch, { type: "scheduleRetry", parcelId: retry.id, window: { ...window, from: "15:00", to: "18:00" },
    buyerAgreed: true }, 1);
  const first = route(order(shoes, "hebron"), d1, "out");
  const second = route(order(phones, "bethlehem", 8000), d2, "out");
  run(d1, { type: "sendDriverUpdate", parcelIds: [first.id], update: { kind: "checkpoint" } }, 0.25);
  run(d2, { type: "sendDriverUpdate", parcelIds: [second.id], update: { kind: "arriving_soon" } }, 0.1);
  route(order(shoes, "hebron", 0), d1, "picked_up");
  route(order(phones, "bethlehem"), d2, "confirmed");
  route(order(home, "dura"), dispatch, "confirmed");
  const check = route(order(shoes, "halhul"), d1, "confirmed");
  run(dispatch, { type: "placeHold", parcelId: check.id, reason: "check_order", note: "مراجعة الرقم" }, 4);
  const road = route(order(phones, "dura"), d2, "picked_up");
  run(dispatch, { type: "placeHold", parcelId: road.id, reason: "road_closed" }, 3);
  const refused = route(order(home, "hebron"), d1, "confirmed");
  applyCommand(s, { kind: "buyer", token: refused.buyerToken }, { type: "buyerRefuse", reason: "لم أطلبه" },
    { newId: () => env.newId(), now: () => clock(2) });
  const other = order(home, "halhul");
  run(dispatch, { type: "placeHold", parcelId: other.id, reason: "other" }, 2);
  order(phones, "yatta");
  run(dispatch, { type: "pauseArea", areaId: "yatta", reason: "إغلاق مؤقت" }, 1);
  const cancelled = order(home, "dura");
  run("u-shop-home", { type: "cancelParcel", parcelId: cancelled.id, reason: "طلب مكرر" }, 2);
  const submitted = order(shoes, "hebron");
  run("u-shop-shoes", { type: "requestPickup", parcelIds: [submitted.id] }, 1);
  order(phones, "bethlehem", 7500);
  run("u-shop-shoes", { type: "openIssue", parcelId: first.id, kind: "help", topic: "where_is_it",
    note: "متى يصل الطلب؟" }, 0.1);
  run("u-shop-phones", { type: "openIssue", parcelId: back.id, kind: "claim", topic: "damaged",
    note: "العلبة مكسورة" }, 0.2);
  run(d1, { type: "shareLocation", at: { lat: 31.53741, lng: 35.09217 }, source: "pretend" });
  run(d2, { type: "shareLocation", at: { lat: 31.70213, lng: 35.19622 }, source: "pretend" });

  for (const rows of [s.messages, s.audit]) rows.sort((a, b) => a.at.localeCompare(b.at));
  return structuredClone(s);
}
