import type { Lang, Text2 } from "./types";

// Some samples also appear in plain string fields (including old message snapshots).
// Keep their original spellings so we can recognize either language exactly.
export const demoText = {
  hebron: { en: "Hebron", ar: "الخليل" },
  bethlehem: { en: "Bethlehem", ar: "بيت لحم" },
  dura: { en: "Dura", ar: "دورا" },
  halhul: { en: "Halhul", ar: "حلحول" },
  yatta: { en: "Yatta", ar: "يطا" },
  einSara: { en: "Ein Sara", ar: "عين سارة" },
  rasAlJura: { en: "Ras al-Jura", ar: "رأس الجورة" },
  taffuh: { en: "Taffuh", ar: "تفوح" },
  beitJala: { en: "Beit Jala", ar: "بيت جالا" },
  beitSahour: { en: "Beit Sahour", ar: "بيت ساحور" },
  deirSamit: { en: "Deir Samit", ar: "دير سامت" },
  beitAwwa: { en: "Beit Awwa", ar: "بيت عوا" },
  beitUmmar: { en: "Beit Ummar", ar: "بيت أمر" },
  sair: { en: "Sa'ir", ar: "سعير" },
  alKarmil: { en: "Al-Karmil", ar: "الكرمل" },
  asSamu: { en: "As-Samu", ar: "السموع" },
  shoes: { en: "Khutwa Shoes", ar: "أحذية خطوة" },
  phones: { en: "Wasla Phone Accessories", ar: "وصلة لإكسسوارات الجوال" },
  home: { en: "Dar Home Goods", ar: "دار للأدوات المنزلية" },
  nour: { en: "Nour", ar: "نور" },
  rami: { en: "Rami", ar: "رامي" },
  hala: { en: "Hala", ar: "هالة" },
  yazan: { en: "Yazan", ar: "يزن" },
  maha: { en: "Maha", ar: "مها" },
  karam: { en: "Karam", ar: "كرم" },
  dana: { en: "Dana", ar: "دانا" },
  reem: { en: "Reem", ar: "ريم" },
  ali: { en: "Ali", ar: "علي" },
  company: { en: "AbuLogi", ar: "أبو لوجي" },
  carrier: { en: "South Express", ar: "سريع الجنوب" },
  hub: { en: "Hebron sorting hub", ar: "مركز الفرز في الخليل" },
  sameer: { en: "Sameer", ar: "سمير" },
  omar: { en: "Omar", ar: "عمر" },
  lina: { en: "Lina", ar: "لينا" },
  bank: { en: "Demo Bank", ar: "بنك تجريبي" },
  huda: { en: "Huda", ar: "هدى" },
  basel: { en: "Basel", ar: "باسل" },
  yasmin: { en: "Yasmin", ar: "ياسمين" },
  jamal: { en: "Jamal", ar: "جمال" },
  rana: { en: "Rana", ar: "رنا" },
  aya: { en: "Aya", ar: "آية" },
  kareem: { en: "Kareem", ar: "كريم" },
  wisam: { en: "Wisam", ar: "وسام" },
  bakery: { en: "Across from the bakery", ar: "مقابل المخبز" },
  bookshop: { en: "Next to the bookshop", ar: "بجانب المكتبة" },
  pharmacy: { en: "Above the pharmacy", ar: "فوق الصيدلية" },
  school: { en: "Second entrance near the school", ar: "المدخل الثاني قرب المدرسة" },
  trainers: { en: "Running shoes", ar: "حذاء رياضي" },
  leatherShoes: { en: "Men’s leather shoes", ar: "حذاء جلد رجالي" },
  sandals: { en: "Children’s sandals", ar: "صندل أطفال" },
  boots: { en: "Winter boots", ar: "بوط شتوي" },
  slippers: { en: "Slippers", ar: "شبشب بيت" },
  charger: { en: "Fast charger", ar: "شاحن سريع" },
  headphones: { en: "Bluetooth headphones", ar: "سماعات بلوتوث" },
  phoneCase: { en: "Case and screen protector", ar: "غطاء وحماية شاشة" },
  powerBank: { en: "Power bank", ar: "بطارية متنقلة" },
  cups: { en: "Set of cups", ar: "طقم أكواب" },
  cooker: { en: "Pressure cooker", ar: "طنجرة ضغط" },
  blanket: { en: "Winter blanket", ar: "بطانية شتوية" },
  scale: { en: "Kitchen scale", ar: "ميزان مطبخ" },
  store: { en: "Store", ar: "المتجر" },
  warehouse: { en: "Warehouse", ar: "المستودع" },
  juiceShop: { en: "Ground floor, next to the juice shop", ar: "الطابق الأرضي، بجانب محل العصير" },
  greenGate: { en: "Green gate behind the petrol station", ar: "البوابة الخضراء خلف محطة المحروقات" },
  sideStairs: { en: "Second floor, side stairs", ar: "الطابق الثاني، الدرج الجانبي" },
  blueDoor: { en: "Blue door across from the playground", ar: "الباب الأزرق مقابل الملعب" },
  balance: { en: "Balance to be paid at the office", ar: "الباقي في المكتب" },
  invoice: { en: "Check the invoice", ar: "مراجعة الفاتورة" },
  discount: { en: "Shop discount", ar: "خصم من المحل" },
  cashDifference: { en: "Cash counted twice, still short", ar: "عدّيت المبلغ مرتين ولسّه في نقص" },
  approval: { en: "Shop approved", ar: "موافقة المحل" },
  changeOrder: { en: "Order change", ar: "تغيير الطلب" },
  changeSize: { en: "Size change", ar: "تغيير المقاس" },
  shopRequest: { en: "Shop request", ar: "طلب المحل" },
  checkNumber: { en: "Check the phone number", ar: "مراجعة الرقم" },
  refusal: { en: "I didn’t order it", ar: "لم أطلبه" },
  closure: { en: "Temporary closure", ar: "إغلاق مؤقت" },
  duplicate: { en: "Duplicate order", ar: "طلب مكرر" },
  arrival: { en: "When will the order arrive?", ar: "متى يصل الطلب؟" },
  damage: { en: "The box is damaged", ar: "العلبة مكسورة" },
  // Earlier demos can still have these in saved records.
  samar: { en: "Samar", ar: "سمر" },
  chargerAndCase: { en: "Charger and phone case", ar: "شاحن وغطاء جوال" },
} satisfies Record<string, Text2>;

const samples = new Map<string, Text2>();
for (const pair of Object.values(demoText)) {
  samples.set(pair.en, pair);
  samples.set(pair.ar, pair);
}

export function sayText(text: string, lang: Lang): string {
  return samples.get(text)?.[lang] ?? text;
}

// Submitting the displayed translation must not overwrite the stored spelling.
export function storedText(input: string, original?: string): string {
  const pair = samples.get(input);
  return pair && (original === pair.en || original === pair.ar) ? original : input;
}
