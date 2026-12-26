import { applyCommand } from "./execute";
import { dayOf, timeOf } from "./rules";
import {
  SCHEMA_VERSION, type AppState, type Area, type Command, type Env, type LatLng, type Parcel,
  type Role, type Shop, type Text2, type User,
} from "./types";

const text = (en: string, ar: string): Text2 => ({ en, ar });
const shoeMerchant = text("Sameer", "سمير");

// Upgrade only the original demo labels, keeping saved activity and custom names.
export function updateDemoMerchant(state: AppState): AppState {
  const merchant = state.users.find(user => user.id === "u-shop-shoes");
  const shop = state.shops.find(shop => shop.id === "shop-shoes");
  const rename = merchant && (
    (merchant.name.en === "Samar" && merchant.name.ar === "سمر") ||
    (merchant.name.en === "Samir" && merchant.name.ar === shoeMerchant.ar)
  );
  const contact = shop?.contactName === "سمر";
  if (!rename && !contact) return state;
  return {
    ...state,
    users: rename ? state.users.map(u => u === merchant ? { ...u, name: shoeMerchant } : u) : state.users,
    shops: contact ? state.shops.map(s => s === shop ? { ...s, contactName: shoeMerchant.ar } : s) : state.shops,
  };
}
const hebron = text("Hebron", "الخليل");
const bethlehem = text("Bethlehem", "بيت لحم");
const dura = text("Dura", "دورا");
const halhul = text("Halhul", "حلحول");
const yatta = text("Yatta", "يطا");

// Approximate town centres. The individual stops are fictional offsets from them.
const townPins: Record<string, LatLng> = {
  "Ein Sara": { lat: 31.542, lng: 35.093 },
  "Ras al-Jura": { lat: 31.553, lng: 35.092 },
  Taffuh: { lat: 31.539, lng: 35.049 },
  "Beit Jala": { lat: 31.715, lng: 35.188 },
  "Beit Sahour": { lat: 31.7, lng: 35.216 },
  "Deir Samit": { lat: 31.521, lng: 34.974 },
  "Beit Awwa": { lat: 31.51, lng: 34.951 },
  "Beit Ummar": { lat: 31.625, lng: 35.104 },
  "Sa'ir": { lat: 31.579, lng: 35.14 },
  "Al-Karmil": { lat: 31.424, lng: 35.132 },
  "As-Samu": { lat: 31.397, lng: 35.066 },
};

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
  function shop(id: string, name: Text2, address: Text2, contactName: string, suffix: string, at: LatLng): Shop {
    return { id, name, address, at, contactName, status: "active", phone: "059900" + suffix,
      payoutAccount: { bank: "Demo Bank", last4: suffix, updatedAt } };
  }
  return [
    shop("shop-shoes", text("Khutwa Shoes", "أحذية خطوة"), hebron, shoeMerchant.ar, "0001", { lat: 31.536, lng: 35.098 }),
    shop("shop-phones", text("Wasla Phone Accessories", "وصلة لإكسسوارات الجوال"), bethlehem, "عمر", "0002",
      { lat: 31.704, lng: 35.205 }),
    shop("shop-home", text("Dar Home Goods", "دار للأدوات المنزلية"), dura, "لينا", "0003",
      { lat: 31.508, lng: 35.028 }),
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
    user("shop-shoes", shoeMerchant, "merchant", 1, "shop-shoes"),
    user("shop-phones", text("Omar", "عمر"), "merchant", 2, "shop-phones"),
    user("shop-home", text("Lina", "لينا"), "merchant", 3, "shop-home"),
    { ...user("driver-1", text("Karam", "كرم"), "driver", 4),
      vehicle: { kind: "van", name: "Ford Transit", plate: "DEMO-01" } },
    { ...user("driver-2", text("Dana", "دانا"), "driver", 5),
      vehicle: { kind: "car", name: "Skoda Fabia", plate: "DEMO-02" } },
    { ...user("invited", text("Reem", "ريم"), "dispatcher"), status: "invited",
      invitedAt: new Date(now - 86400000).toISOString(), inviteExpiresAt: new Date(now + 6 * 86400000).toISOString() },
    { ...user("suspended", text("Ali", "علي"), "driver", 6), status: "suspended",
      vehicle: { kind: "motorbike", name: "Honda PCX", plate: "DEMO-03" } },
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
  // What each shop sells, with its usual price. A sale above can agree another amount.
  const goods: Record<string, [contents: string, amountAgorot: number][]> = {
    [shoes]: [["حذاء رياضي", 15000], ["حذاء جلد رجالي", 24000], ["صندل أطفال", 8500], ["بوط شتوي", 21000], ["شبشب بيت", 4500]],
    [phones]: [["شاحن سريع", 6500], ["سماعات بلوتوث", 13000], ["غطاء وحماية شاشة", 5500], ["بطارية متنقلة", 9500]],
    [home]: [["طقم أكواب", 11000], ["طنجرة ضغط", 19000], ["بطانية شتوية", 16500], ["ميزان مطبخ", 7000]],
  };
  function order(shopId: string, areaId: string, price?: number, age = 0) {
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
      payment: amount ? "on_delivery" : "prepaid", amountDueAgorot: amount,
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
  sale(shoes, "hebron", 15000, 1, 10000, d1, d2);
  sale(phones, "dura", 6900, 1, 6900, d2, d1);
  sale(home, "halhul", 11800, 1, 11800, dispatch);

  const back = route(order(phones, "hebron"), d2, "picked_up", 0, d2, 25);
  run(dispatch, { type: "startReturn", parcelId: back.id, reason: "تغيير الطلب" }, 8);
  run(d2, { type: "startDelivery", parcelIds: [back.id] }, 7);
  run(d2, { type: "handBackReturn", parcelId: back.id, receivedBy: "عمر" }, 4);
  const returning = route(order(shoes, "bethlehem"), d1, "picked_up");
  run("u-shop-shoes", { type: "requestReturn", parcelId: returning.id, reason: "تغيير المقاس" }, 5);
  run(dispatch, { type: "startReturn", parcelId: returning.id, reason: "طلب المحل" }, 4);
  run(d1, { type: "startDelivery", parcelIds: [returning.id] }, 3);
  const failed = route(order(shoes, "dura"), d1, "out");
  run(d1, { type: "reportFailure", parcelId: failed.id, reason: "no_answer", owner: "dispatch" }, 2);
  run(dispatch, { type: "arriveAtHub", parcelIds: [failed.id] }, 1.25);
  const retry = route(order(home, "halhul"), d2, "out");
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
  run(dispatch, { type: "placeHold", parcelId: check.id, reason: "check_order", note: "مراجعة الرقم" }, 4);
  const road = route(order(phones, "dura"), d2, "picked_up", 0, d2, 25);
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
  // One pickup at Wasla covers four orders including the earlier confirmation.
  for (const areaId of ["halhul", "hebron", "bethlehem"]) route(order(phones, areaId), d2, "confirmed");
  route(order(home, "dura"), d1, "picked_up", 0, d2, 0.75);
  route(order(shoes, "hebron"), d1, "collected");
  const awaiting = order(home, "halhul");
  run(dispatch, { type: "confirmParcel", parcelId: awaiting.id, window }, 25);
  run("u-shop-shoes", { type: "openIssue", parcelId: first.id, kind: "help", topic: "where_is_it",
    note: "متى يصل الطلب؟" }, 0.1);
  run("u-shop-phones", { type: "openIssue", parcelId: back.id, kind: "claim", topic: "damaged",
    note: "العلبة مكسورة" }, 0.2);
  run(d1, { type: "shareLocation", at: { lat: 31.53741, lng: 35.09217 }, source: "pretend" });
  run(d2, { type: "shareLocation", at: { lat: 31.70213, lng: 35.19622 }, source: "pretend" });

  for (const rows of [s.messages, s.audit]) rows.sort((a, b) => a.at.localeCompare(b.at));
  return structuredClone(s);
}
