import type {
  Actor, Agorot, AppState, Area, CarrierRow, Command, Day, Env, ErrorCode, Id, Issue, MoneyStatus,
  Parcel, ParcelSize, Payout, Remittance, Result, Role, Settings, Shop, User,
} from "./types";

/** What a shop reads on its parcel, e.g. "Delivered · payout pending". */
export type ShopLabel =
  | "submitted" | "confirmed" | "picked_up" | "out_for_delivery" | "problem" | "on_hold"
  | "delivered_payout_pending" | "paid" | "returning" | "returned" | "cancelled";

/** The only fields a buyer may see. No fee, no shop phone, no history, no staff names. */
export interface BuyerView {
  parcelId: Id;
  shopName: Shop["name"];
  contents: string;
  status: Parcel["status"];
  onHold: boolean;
  window: Parcel["window"];
  amountDueAgorot: Agorot;
  payment: Parcel["payment"];
  landmark: string;
  locality: Parcel["buyer"]["locality"];
  reply: Parcel["buyerReply"];
  supportPhone: string;
  canReply: boolean;
}

export interface ExceptionItem {
  kind: "failed" | "hold" | "return_requested" | "reschedule" | "issue" | "late";
  parcel: Parcel;
  issue?: Issue;
  since: string;
}

export interface CarrierPreviewRow {
  line: number;
  row: CarrierRow | null;
  raw: string;
  /** null means the row is good to import. */
  problem: ErrorCode | "bad_row" | "duplicate_row" | null;
}

export interface ShopTotals {
  deliveredCount: number;
  returnedCount: number;
  collectedAgorot: Agorot;
  feesAgorot: Agorot;
  /** Net still to be paid to the shop. */
  owedAgorot: Agorot;
  paidAgorot: Agorot;
  overdueAgorot: Agorot;
}

export interface OwnerReport {
  volume: number;
  delivered: number;
  returned: number;
  /** 0 to 1, or null when nothing has been delivered yet. */
  onTimeRate: number | null;
  failedAttempts: number;
  reasons: { reason: string; count: number }[];
  byArea: { area: Area; delivered: number; revenueAgorot: Agorot; costAgorot: Agorot; profitAgorot: Agorot }[];
}

/** Everything `src/domain/index.ts` exports. Screens import from "@/domain" and nowhere deeper. */
export interface DomainApi {
  /** Checks permission and rules, then returns a new state. Never changes the one passed in. */
  execute(state: AppState, actor: Actor, command: Command, env: Env): Result<AppState>;
  /** True when this person may ever run this command. Use it to hide buttons. */
  can(state: AppState, actor: Actor, command: Command["type"]): boolean;
  createSeedState(env: Env): AppState;

  // Reads. Each one returns only what this person may see.
  parcelsFor(state: AppState, actor: Actor): Parcel[];
  parcelFor(state: AppState, actor: Actor, parcelId: Id): Parcel | null;
  searchParcels(state: AppState, actor: Actor, query: string): Parcel[];
  buyerView(state: AppState, token: string): BuyerView | null;
  exceptionsFor(state: AppState, actor: Actor, now: Date): ExceptionItem[];
  issuesFor(state: AppState, actor: Actor): Issue[];
  usersFor(state: AppState, actor: Actor): User[];
  shopsFor(state: AppState, actor: Actor): Shop[];
  driversFor(state: AppState, actor: Actor): User[];
  remittancesFor(state: AppState, actor: Actor): Remittance[];
  payoutsFor(state: AppState, actor: Actor): Payout[];
  /** Parcels ready for a shop's next payout. */
  payableParcels(state: AppState, actor: Actor, shopId: Id): Parcel[];
  /** Collected cash a driver still holds. */
  cashInHand(state: AppState, driverId: Id): { parcels: Parcel[]; totalAgorot: Agorot };
  shopTotals(state: AppState, actor: Actor, shopId: Id, now: Date): ShopTotals | null;
  ownerReport(state: AppState, actor: Actor, from: Day, to: Day): OwnerReport | null;
  auditFor(state: AppState, actor: Actor): AppState["audit"];

  shopLabel(parcel: Parcel): ShopLabel;
  isOverdue(parcel: Parcel, settings: Settings, now: Date): boolean;
  feeFor(area: Area, size: ParcelSize, settings: Settings): Agorot;
  payoutNet(parcel: Parcel): { collectedAgorot: Agorot; feeAgorot: Agorot; netAgorot: Agorot };
  homePathFor(roles: Role[]): string;
  isEditable(parcel: Parcel): boolean;
  moneyIsWithCompany(status: MoneyStatus): boolean;

  parseCarrierCsv(text: string): CarrierPreviewRow[];
  /** Adds the problems that need the state: unknown parcel, duplicate receipt, wrong amount. */
  previewCarrierRows(state: AppState, actor: Actor, rows: CarrierPreviewRow[]): CarrierPreviewRow[];
  statementCsv(state: AppState, actor: Actor, shopId: Id): string | null;
  manifestCsv(state: AppState, actor: Actor, driverId: Id, day: Day): string | null;

  dayOf(date: Date): Day;
  parseShekels(input: string): Agorot | null;
}
