import { parseShekels, type PaymentMethod } from "@/domain";

export const emptyDraft = {
  method: "cash" as PaymentMethod, amount: "", number: "", paper: false,
  partReason: "", signedBy: "", signaturePath: "",
};

export type Draft = typeof emptyDraft;

export function validDraft(value: unknown): value is Draft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Draft;
  return (draft.method === "cash" || draft.method === "electronic") &&
    typeof draft.paper === "boolean" &&
    [draft.amount, draft.number, draft.partReason, draft.signedBy, draft.signaturePath]
      .every(field => typeof field === "string");
}

// Live form hints only. The command validates the receipt against the latest balance.
export function paymentHint(input: string, due: number, allowPart: boolean) {
  const amount = parseShekels(input);
  if (amount === null) return { error: input.trim() ? "invalid" : "empty" } as const;
  if (amount > due) return { error: "over" } as const;
  if (amount < due && !allowPart) return { error: "full" } as const;
  if (amount === 0) return { error: "zero" } as const;
  return { amount, remaining: due - amount } as const;
}
