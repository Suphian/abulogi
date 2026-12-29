import type { Area, ParcelDraft, Text2 } from "@/domain";
import { parseShekels } from "@/domain/rules";
import { westernDigits } from "../draft";
import { batch, headers } from "./strings";
import type { SheetRow } from "./workbook";

function matches(value: string, item: Text2) {
  return value === item.en.toLowerCase() || value === item.ar;
}

export function orders(rows: SheetRow[], areas: Area[]) {
  const [first, ...rest] = rows;
  const columns = Object.entries(headers);
  const header = first?.fields.map(s => s.trim().toLowerCase()) ?? [];
  const positions = Object.fromEntries(columns.map(([key, names]) =>
    [key, header.findIndex(value => matches(value, names))]));
  // A sheet from the original template has no pickup column. Every row is ASAP.
  const expected = columns.length - Number(positions.pickupAt === -1);
  if (first?.bad || expected !== header.length || columns.some(([key]) => key !== "pickupAt" && positions[key] === -1)) {
    throw new Error("Missing column");
  }
  return rest.map(({ line, fields, bad }) => {
    const get = (key: keyof typeof headers) => fields[positions[key]]?.trim() ?? "";
    const areaName = get("area").toLowerCase();
    const area = areas.find(a => a.id === areaName || matches(areaName, a.name));
    const town = area?.localities.find(l => matches(get("town").toLowerCase(), l));
    const sizes: Record<string, ParcelDraft["size"]> = {
      small: "small", medium: "medium", large: "large", صغير: "small", متوسط: "medium", كبير: "large",
    };
    const size = sizes[get("size").toLowerCase()];
    const pay = get("payment").toLowerCase();
    const cod = ["cod", "on_delivery", "عند الاستلام"].includes(pay);
    const prepaid = ["prepaid", "مدفوع"].includes(pay);
    const amount = parseShekels(westernDigits(get("amount"))) ?? NaN;
    const draft: ParcelDraft = {
      invoiceNumber: get("invoice"), contents: get("contents"), size,
      pickupAt: westernDigits(get("pickupAt")) || undefined,
      // Read like the form's number, so one that lost its 0 or + in Excel still works.
      buyer: { name: get("name"), phone: get("phone"), areaId: area?.id ?? "", landmark: get("landmark"),
        locality: town ?? { en: "", ar: "" } },
      payment: cod ? "on_delivery" : "prepaid", amountDueAgorot: cod ? amount : 0,
      prepaidAgorot: prepaid ? amount : undefined,
    };
    const problem = bad || fields.length > header.length ? batch.malformed :
      !town ? batch.badTown : !["small", "medium", "large"].includes(size) ? batch.badSize :
        !cod && !prepaid ? batch.badPayment : null;
    return { draft, line, problem };
  });
}
