import type {
  Actor, Agorot, AppState, Area, CarrierRow, Command, Day, DriverLocation, DriverUpdate, Env, ErrorCode, Id,
  IsoTime, Issue, LatLng, MoneyEntry, Parcel, ParcelEventType, ParcelSize, Payout, PickupPlace, Remittance, Result, Role, Settings, Shop, Text2, User,
} from "./types";

/** What a shop reads on its parcel, e.g. "Delivered · payout pending". */
export type ShopLabel =
  | "submitted" | "confirmed" | "picked_up" | "out_for_delivery" | "problem" | "on_hold"
  | "delivered_part_paid" | "delivered_payout_pending" | "paid" | "refunded" | "returning" | "returned" | "cancelled";

/** One step on the tracking timeline that buyers and shops see. Safe words only, no staff names or notes. */
export type TrackEvent = {
  id: Id;
  /** Where it was, or where it left from. */
  place?: Text2;
  update?: DriverUpdate;
} & (
  | { at: IsoTime; type: Extract<ParcelEventType,
      | "submitted" | "confirmed" | "window_changed" | "picked_up" | "arrived_hub" | "out_for_delivery"
      | "driver_update" | "delivered" | "attempt_failed" | "retry_scheduled" | "return_started" | "returned"
      | "cancelled" | "photo_added"> }
  | { at: IsoTime; type: "paid_to_shop" }
  | { at: IsoTime; type: "paid" | "part_paid" | "refunded"; amountAgorot: Agorot }
  | { at: null; type: "payment_due"; amountAgorot: Agorot }
);

/** The only fields a buyer may see. No fee, no shop phone, no staff names, no driver position. */
export interface BuyerView {
  stars?: number;
  complaints: Pick<Issue, "note" | "status" | "resolution" | "openedAt" | "resolvedAt">[];
  support: BuyerView["complaints"];
  alerts: Pick<import("./types").Message, "at" | "template" | "values">[];
  parcelId: Id;
  trackingNumber: string;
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
  /** Oldest first, followed by any expected payment. */
  track: TrackEvent[];
  latestUpdate: { update: DriverUpdate; at: IsoTime } | null;
  /** Stops before this one while the parcel is out for delivery. */
  stopsAhead: number | null;
  paidAgorot: Agorot;
  refundedAgorot: Agorot;
  balanceAgorot: Agorot;
}

export interface Balance {
  dueAgorot: Agorot;
  paidAgorot: Agorot;
  refundedAgorot: Agorot;
  waivedAgorot: Agorot;
  /** What the buyer still owes. Never below 0. */
  balanceAgorot: Agorot;
}

/** One row of the money book: every payment, refund, handover, fee and payout in one list. */
export interface LedgerRow {
  id: Id;
  at: IsoTime;
  kind: "payment" | "refund" | "fee" | "waived" | "handover" | "payout";
  /** Money in is above 0, money out is below 0. Fees and waived amounts move no cash. */
  amountAgorot: Agorot;
  movesCash: boolean;
  part: boolean;
  stage?: MoneyEntry["stage"];
  method?: MoneyEntry["method"];
  number?: string;
  by: string;
  parcelId?: Id;
  shopId?: Id;
  remittanceId?: Id;
  payoutId?: Id;
  note?: string;
}

/** Where every shekel is right now, and what needs attention. For owners, admins and finance. */
export interface Overview {
  parcelsByStatus: Record<Parcel["status"], number>;
  onHold: number;
  buyersStillOweAgorot: Agorot;
  withDriversAgorot: Agorot;
  withCarrierAgorot: Agorot;
  waitingForMatchAgorot: Agorot;
  shortAgorot: Agorot;
  readyForShopsAgorot: Agorot;
  inPayoutsAgorot: Agorot;
  paidToShopsAgorot: Agorot;
  refundedAgorot: Agorot;
  feesEarnedAgorot: Agorot;
  overdueShops: number;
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
  ratings: number;
  averageRating: number | null;
  complaints: number;
  supportRequests: number;
  volume: number;
  delivered: number;
  returned: number;
  /** 0 to 1, or null when nothing has been delivered yet. */
  onTimeRate: number | null;
  /** Middle value, pickup to delivery. */
  medianHoursToDeliver: number | null;
  failedAttempts: number;
  reasons: { reason: string; count: number }[];
  byArea: { area: Area; delivered: number; revenueAgorot: Agorot; costAgorot: Agorot; profitAgorot: Agorot; load: number; capacity: number }[];
}

/** What has to happen next to a parcel. */
export type NextStep =
  | "confirm" | "assign_pickup" | "pick_up" | "to_hub" | "assign_delivery" | "start_delivery" | "deliver"
  | "decide" | "hand_back" | "none";

/** One place on a run, in driving order. */
export interface RunPoint {
  key: string;
  kind: "shop" | "hub" | "delivery" | "return";
  /** Null when nobody has given a map position. The stop still counts and is listed. */
  at: LatLng | null;
  name: Text2;
  state: "done" | "current" | "next";
  /** When it was finished. */
  doneAt: IsoTime | null;
  window: Parcel["window"];
  parcelIds: Id[];
}

/** One driver's day, or the carrier's. For dispatch, admins, owners and that driver only. */
export interface RunView {
  who: { kind: "driver"; user: User } | { kind: "carrier" };
  day: Day;
  /** One stop per place, so a shop with a store and a warehouse can be two. */
  pickups: { shop: Shop; place: PickupPlace; parcels: Parcel[] }[];
  deliveries: Parcel[];
  returns: Parcel[];
  doneToday: Parcel[];
  points: RunPoint[];
  position: DriverLocation | null;
  /** First pickup or departure today. */
  startedAt: IsoTime | null;
  /** End of the last open window today. */
  expectedEnd: IsoTime | null;
  timing: "on_time" | "late" | "not_started" | "finished";
  done: number;
  left: number;
  late: number;
  failed: number;
  toCollectAgorot: Agorot;
  inHandAgorot: Agorot;
  load: { open: number; max: number | null };
  latestUpdate: { update: DriverUpdate; at: IsoTime } | null;
}

/** Where every parcel of the day is in the flow. Each open parcel is in exactly one of the first six lists. */
export interface DayBoard {
  day: Day;
  toCheck: Parcel[];
  toPickUp: Parcel[];
  /** Picked up and still with the driver or carrier, not yet at the hub or out for delivery. */
  collected: Parcel[];
  atHub: { parcel: Parcel; since: IsoTime }[];
  onTheWay: Parcel[];
  /** Failed, on hold, or going back to the shop. */
  problems: Parcel[];
  delivered: Parcel[];
  /** These two overlap the lists above. */
  late: Parcel[];
  unassigned: Parcel[];
  runs: RunView[];
  areas: { area: Area; planned: number; delivered: number; capacity: number }[];
}

/** One spot on the day map. A town is its centre, never a buyer's address. */
export interface DayPlace {
  /** "hub", "shop:<pickup place id>" or "town:<English name>". */
  key: string;
  kind: "hub" | "shop" | "town";
  name: Text2;
  at: LatLng;
  parcels: Parcel[];
}

export interface PlanEstimate {
  distanceKm: number;
  finishAt: IsoTime;
  late: number;
}

export interface PlanStop {
  kind: RunPoint["kind"];
  name: Text2;
  parcelIds: Id[];
  /** Estimated arrival, after waiting for the window to open. */
  at: IsoTime;
  late: boolean;
}

export interface PlanRun {
  driverId: Id;
  name: Text2;
  /** Delivery order. The itinerary also shows grouped pickups and the hub first. */
  parcelIds: Id[];
  newParcelIds: Id[];
  stops: PlanStop[];
  before: PlanEstimate;
  after: PlanEstimate;
  load: number;
  limit: number | null;
  changed: boolean;
  /** Pass this back with the order to catch edits even when the IDs still match. */
  revision: string;
}

export type PlanReason = "on_hold" | "area_unavailable" | "driver_full" | "no_driver" | "no_vehicle"
  | "needs_review" | "missing_window" | "attempt_failed" | "return_requested" | "reschedule_requested"
  | "buyer_refused" | "road_closed" | "check_order" | "unconfirmed";

export interface DayPlan {
  day: Day;
  revision: string;
  runs: PlanRun[];
  unassigned: { parcelId: Id; reason: PlanReason }[];
  changed: boolean;
  newlyAssigned: number;
  savedKm: number;
  fewerLate: number;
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
  /** Receipts a driver has not handed over yet. The total counts cash only. */
  cashInHand(state: AppState, driverId: Id): { entries: { parcel: Parcel; entry: MoneyEntry }[]; totalAgorot: Agorot };
  balanceOf(parcel: Parcel): Balance;
  moneyLedger(state: AppState, actor: Actor, filter?: { from?: Day; to?: Day; shopId?: Id }): LedgerRow[];
  overview(state: AppState, actor: Actor, now: Date): Overview | null;
  nextStep(parcel: Parcel): NextStep;
  assignmentAllowed(parcel: Parcel): boolean;
  suggestPlan(state: AppState, actor: Actor, day: Day, now: Date, excludedDrivers?: Id[]): DayPlan | null;
  /** Null for anyone who may not see this run. Leave driverId null for the carrier. */
  runFor(state: AppState, actor: Actor, driverId: Id | null, day: Day, now: Date): RunView | null;
  dayBoard(state: AppState, actor: Actor, day: Day, now: Date): DayBoard | null;
  /** Where the next handoff of each open parcel happens. Pass parcels from a read above. */
  placesFor(parcels: readonly Parcel[], shops: readonly Shop[], areas: readonly Area[], hub: Settings["hub"]): DayPlace[];
  trackFor(state: AppState, actor: Actor, parcelId: Id): TrackEvent[];
  /** Dispatch, admins and owners only. Never buyers, shops or other drivers. */
  driverLocationsFor(state: AppState, actor: Actor): DriverLocation[];
  shopTotals(state: AppState, actor: Actor, shopId: Id, now: Date): ShopTotals | null;
  ownerReport(state: AppState, actor: Actor, from: Day, to: Day): OwnerReport | null;
  auditFor(state: AppState, actor: Actor): AppState["audit"];

  shopLabel(parcel: Parcel): ShopLabel;
  isOverdue(parcel: Parcel, settings: Settings, now: Date): boolean;
  feeFor(area: Area, size: ParcelSize, settings: Settings): Agorot;
  /** What the next payout would hold for this parcel: unpaid entries and the fee if not charged yet. */
  payoutLineFor(parcel: Parcel): Payout["lines"][number];
  homePathFor(roles: Role[]): string;
  isEditable(parcel: Parcel): boolean;

  parseCarrierCsv(text: string): CarrierPreviewRow[];
  /** Adds the problems that need the state: unknown parcel, duplicate receipt, wrong amount. */
  previewCarrierRows(state: AppState, actor: Actor, rows: CarrierPreviewRow[]): CarrierPreviewRow[];
  statementCsv(state: AppState, actor: Actor, shopId: Id): string | null;
  ledgerCsv(state: AppState, actor: Actor, filter?: { from?: Day; to?: Day; shopId?: Id }): string | null;
  manifestCsv(state: AppState, actor: Actor, driverId: Id, day: Day): string | null;

  dayOf(date: Date): Day;
  parseShekels(input: string): Agorot | null;
}
