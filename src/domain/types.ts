/**
 * The shared contract for AbuLogi. Every screen and every rule uses these types.
 * Changing this file affects every area, so agree on it first (see AGENTS.md).
 *
 * Money is always a whole number of agorot. 150 shekels = 15000.
 * Dates are ISO strings. Calendar days are "YYYY-MM-DD" in Asia/Hebron.
 */
import type { Challenge } from "./challenge";

export type Id = string;
export type Agorot = number;
export type IsoTime = string;
export type Day = string;
export type Lang = "en" | "ar";
/** Names and places that people read in both languages. */
export type Text2 = { en: string; ar: string };
export type LatLng = { lat: number; lng: number };

// ---------- People and access ----------

/** Grants, not job titles. Admin, finance preparation and payout approval are granted separately. */
export type Role =
  | "owner"
  | "admin"
  | "dispatcher"
  | "finance"
  | "payout_approver"
  | "merchant"
  | "driver";

/** Pending and declined are for drivers who signed up themselves. Staff approve them first. */
export type UserStatus = "invited" | "active" | "suspended" | "pending" | "declined";

export type VehicleKind = "foot" | "bicycle" | "motorbike" | "car" | "taxi" | "van";

export interface Vehicle {
  kind: VehicleKind;
  /** Make and model, e.g. "Ford Transit". */
  name?: string;
  /** Nobody on foot has one. */
  plate?: string;
}

export interface DeviceSession {
  id: Id;
  device: string;
  lastSeenAt: IsoTime;
}

export interface User {
  id: Id;
  name: Text2;
  roles: Role[];
  status: UserStatus;
  /** Merchants and drivers sign in by phone. */
  phone?: string;
  /** With its code, like "+972599000001". Missing means it is the same as the phone. */
  whatsapp?: string;
  /** Staff sign in by email, password and authenticator code. */
  email?: string;
  /** Merchants belong to exactly one shop. */
  shopId?: Id;
  /** Drivers and dispatchers may be limited to areas. Empty or missing means all areas. */
  areaIds?: Id[];
  /** Drivers only: most open stops at once. */
  maxStops?: number;
  /** Drivers only. */
  vehicle?: Vehicle;
  online?: boolean;
  invitedAt?: IsoTime;
  inviteExpiresAt?: IsoTime;
  sessions: DeviceSession[];
}

/** Who is doing something. A buyer has no account, only the private link token.
 * A visitor has no account yet, only the phone, and maybe an email, a code confirmed. */
export type Actor = { kind: "user"; userId: Id } | { kind: "buyer"; token: string }
  | { kind: "visitor"; phone: string; email?: string };

/** What a person gives to open their own account. Staff are invited instead. */
export type NewAccount =
  | { kind: "merchant"; shopName: string; pickup: Omit<PickupPlace, "id"> }
  | { kind: "driver"; vehicle: VehicleKind; areaIds: Id[] };

// ---------- Company setup ----------

export interface Shop {
  id: Id;
  name: Text2;
  contactName: string;
  phone: string;
  /** Missing means it is the same as the phone. */
  whatsapp?: string;
  address: Text2;
  /** Where drivers pick up. Missing means dispatch only has the address. */
  at?: LatLng;
  /** Saved by the shop itself, the default first. Missing means the address above is its only pickup place. */
  pickupPlaces?: PickupPlace[];
  status: "active" | "suspended";
  /** Empty until a shop that signed up itself adds it. No payout is sent before that. */
  payoutAccount: { bank: string; last4: string; updatedAt: IsoTime };
  /** The shop's own choices. Missing on shops saved before this existed. */
  defaults?: ParcelDefaults;
}

/** What a shop usually sends. A new parcel starts with these. Anything missing keeps the form's own default. */
export interface ParcelDefaults {
  size?: ParcelSize;
  /** What the shop picked. The box can still narrow it, as it does on the form. */
  vehicles?: VehicleKind[];
  fragile?: boolean;
  payment?: PaymentType;
  /** One choice on screen. A town brings its area along, the same pair a buyer's address holds. */
  town?: Pick<Buyer, "areaId" | "locality">;
}

/** Where a driver collects parcels: a store, a warehouse, a home. Buyers never see it. */
export interface PickupPlace {
  id: Id;
  name: Text2;
  /** One town or neighborhood. A spot pinned for one parcel may have none. */
  locality?: Text2;
  /** May be empty when there is a pin. */
  landmark: string;
  /** Missing means the driver only has the words. */
  at?: LatLng;
  /** The picture itself stays in the browser that took it. */
  photoId?: Id;
}

/** One of the shop's saved places, or a spot for this parcel only. */
export type PickupChoice = { placeId: Id } | { once: Omit<PickupPlace, "id"> };

export interface Area {
  id: Id;
  name: Text2;
  localities: Text2[];
  /** Suggested delivery fee. The shop sets the actual amount. */
  feeAgorot: Agorot;
  dailyCapacity: number;
  /** Middle of the area, for the simple driver map. */
  center: LatLng;
  /** Orders after this local time ("14:00") go to the next day. */
  cutoff: string;
  active: boolean;
  paused: { reason: string; at: IsoTime; by: Id } | null;
}

export type ParcelSize = "small" | "medium" | "large";

export interface Settings {
  companyName: Text2;
  supportPhone: string;
  openFrom: string;
  openTo: string;
  /** Local weekday numbers the company works, 0 = Sunday. */
  workDays: number[];
  carrierName: Text2;
  sizeSurchargeAgorot: Record<ParcelSize, Agorot>;
  /** Taken from the shop's payout when a parcel comes back. 0 = no charge. */
  returnFeeAgorot: Agorot;
  /** Hundredths of a percent. 250 = 2.5%. */
  serviceFeeBps: number;
  maxAmountDueAgorot: Agorot;
  /** Days after delivery before an unpaid shop counts as overdue. */
  payoutDueDays: number;
  /** Off means a driver must collect the full amount or report a failed stop. */
  allowPartPayment: boolean;
}

// ---------- Parcels ----------

export type ParcelStatus =
  | "submitted" // the shop sent the order
  | "confirmed" // the pickup has been accepted
  | "picked_up" // the driver or carrier has it
  | "out_for_delivery"
  | "attempt_failed" // needs a retry or a return
  | "delivered"
  | "returning"
  | "returned"
  | "cancelled"; // only before pickup

/** Where the money is. Kept apart from where the parcel is. */
export type MoneyStatus =
  | "to_collect" // payment on delivery, not collected yet
  | "part_paid" // delivered, and the buyer still owes a balance
  | "collected" // the driver or carrier holds it
  | "short" // the handover did not match the receipts
  | "reconciled" // matched by finance, ready for a payout
  | "in_payout" // in a batch that is not paid yet
  | "paid"
  | "refunded" // everything the buyer paid was given back
  | "closed"; // cancelled or returned with nothing owed

export type PaymentType = "prepaid" | "on_delivery";
export type PaymentMethod = "cash" | "electronic";

export type FailureReason =
  | "no_answer"
  | "wrong_address"
  | "buyer_not_home"
  | "buyer_refused"
  | "no_money"
  | "damaged"
  | "road_closed"
  | "other";

/** Who has to act next on a failed stop. */
export type FailureOwner = "dispatch" | "shop" | "buyer";

export type HoldReason = "area_paused" | "road_closed" | "buyer_refused" | "other";

export interface DeliveryWindow {
  day: Day;
  from: string; // "10:00"
  to: string; // "13:00"
}

export interface Buyer {
  name: string;
  /** At least one of the next three is set. Buyers are matched by the first one present. */
  phone?: string;
  /** With its code. Missing means it is the same as the phone. */
  whatsapp?: string;
  email?: string;
  areaId: Id;
  locality: Text2;
  /** The shop supplied a general destination. The recipient and driver agree on the door. */
  general?: boolean;
  /** May be empty for a pin or a general destination. */
  landmark: string;
  mapPin?: LatLng;
}

/** Someone a shop sends to again. A contact of that shop, not an account. */
export interface Customer {
  id: Id;
  shopId: Id;
  name: string;
  /** One of these three is enough. */
  phone?: string;
  whatsapp?: string;
  email?: string;
  areaId?: Id;
  locality?: Text2;
  landmark?: string;
  mapPin?: LatLng;
  /** Parcels know nothing about this, so removing a customer cannot change them. */
  parcelIds: Id[];
  createdAt: IsoTime;
  updatedAt: IsoTime;
}

export type BuyerReply =
  | { state: "waiting" }
  | { state: "confirmed"; at: IsoTime }
  | { state: "reschedule_requested"; at: IsoTime; preferredDay: Day; note?: string }
  | { state: "refused"; at: IsoTime; reason: string };

export interface Attempt {
  at: IsoTime;
  by: Id;
  reason: FailureReason;
  owner: FailureOwner;
  note?: string;
}

/**
 * One movement of a buyer's money. A parcel can have several: a part payment, the balance later,
 * a refund. Each moves through handover, matching and payout on its own.
 * `Parcel.money` is a summary worked out from these entries. The entries are the truth.
 */
export interface MoneyEntry {
  id: Id;
  kind: "payment" | "refund";
  /** Always above 0. `kind` says which way it went. */
  amountAgorot: Agorot;
  method: PaymentMethod;
  /** Receipt or refund number. Unique across the whole company. */
  number: string;
  /** True when it was written on the numbered paper pad because there was no signal. */
  paper: boolean;
  at: IsoTime;
  by: string;
  /** Why it was a part payment, or why it was refunded. */
  note?: string;
  stage:
    | "held" // with the driver or carrier
    | "handed_over" // in a remittance, waiting for finance
    | "short"
    | "reconciled" // ready for the shop's next payout. Refunds and money paid at the office start here
    | "in_payout"
    | "settled"; // part of a payout that was sent
  remittanceId?: Id;
  payoutId?: Id;
}

/** A quick message from the driver, one tap, no typing. */
export type DriverUpdateKind =
  | "on_my_way"
  | "on_time"
  | "running_late"
  | "arriving_soon"
  | "checkpoint" // held at a checkpoint
  | "road_closed";

export interface DriverUpdate {
  kind: DriverUpdateKind;
  /** For running_late: 15, 30 or 60. */
  minutesLate?: number;
}

/** Last known position of a driver on shift. The prototype can also move it along by itself. */
export interface DriverLocation extends LatLng {
  userId: Id;
  at: IsoTime;
  source: "phone" | "pretend";
}

export interface Proof {
  signedBy: string;
  /** SVG path data on a 320x140 canvas, so it stays small in browser storage. */
  signaturePath: string;
  at: IsoTime;
}

export type Assignee = { kind: "driver"; userId: Id } | { kind: "carrier" };

/** Who physically has the parcel now. Changes only at a handoff. */
export type Holder =
  | { kind: "shop" }
  | { kind: "driver"; userId: Id }
  | { kind: "carrier" }
  | { kind: "buyer" };

/** Which of the two timelines an event belongs to. */
export type Track = "parcel" | "money";

/** Metadata only. The browser keeps the JPEG separately, keyed by id. */
export interface ParcelPhoto {
  id: Id;
  at: IsoTime;
  by: Id;
  stage: "pickup" | "delivery" | "problem" | "other";
}

export type ParcelEventType =
  | "submitted"
  | "edited"
  | "cancelled"
  | "pickup_cancelled"
  | "pickup_changed"
  | "confirmed"
  | "window_changed"
  | "assigned"
  | "unassigned"
  | "picked_up"
  | "out_for_delivery"
  | "driver_update"
  | "photo_added"
  | "delivered"
  | "attempt_failed"
  | "retry_scheduled"
  | "return_requested"
  | "return_started"
  | "returned"
  | "hold_placed"
  | "hold_lifted"
  | "buyer_confirmed"
  | "buyer_directions"
  | "buyer_reschedule"
  | "buyer_refused"
  | "contacted"
  | "issue_opened"
  | "issue_resolved"
  | "payment_collected"
  | "part_payment"
  | "balance_paid"
  | "balance_waived"
  | "refunded"
  | "handed_over"
  | "shortage_flagged"
  | "shortage_resolved"
  | "reconciled"
  | "added_to_payout"
  | "removed_from_payout"
  | "paid_out";

export interface ParcelEvent {
  id: Id;
  at: IsoTime;
  track: Track;
  type: ParcelEventType;
  /** A user id, "buyer" or "carrier". */
  by: string;
  note?: string;
  amountAgorot?: Agorot;
  /** Where it happened or where it left from: the pickup place or the buyer's town. */
  place?: Text2;
  update?: DriverUpdate;
  /** Set on handoffs: who has the parcel after this event. */
  holder?: Holder;
}

export interface TripDetails {
  pickupAt?: IsoTime;
  weightGrams?: number;
  /** The shop's choice. Missing or empty means anyone the box allows. */
  vehicles?: VehicleKind[];
}

export interface Parcel extends TripDetails {
  /** The private driver message holding the current door pin, never the coordinates themselves. */
  deliveryPinId?: Id;
  /** Merchant's recorded prepaid invoice value, separate from money due at the door. */
  prepaidAgorot?: Agorot;
  /** Shown as a QR code and used everywhere, e.g. "ABU-1042". */
  id: Id;
  shopId: Id;
  /** Given by AbuLogi, or typed by a shop that uses its own numbers. Unique within a shop and never changed. */
  invoiceNumber: string;
  /** Set by the form, so a double tap on Submit creates one parcel. */
  submitKey: string;
  createdAt: IsoTime;
  /** No longer asked for or shown. Parcels saved before that still hold it. */
  contents?: string;
  size: ParcelSize;
  fragile?: boolean;
  buyer: Buyer;
  payment: PaymentType;
  /** Item still due plus delivery. */
  amountDueAgorot: Agorot;
  /** The customer pays it and the driver earns it. */
  feeAgorot: Agorot;
  /** Quoted service charge and the rate agreed at creation. */
  serviceFeeAgorot: Agorot;
  serviceFeeBps: number;
  /** Set when a parcel is returned and settings charge for it. */
  returnFeeAgorot: Agorot;
  status: ParcelStatus;
  money: MoneyStatus;
  /** A hold sits on top of the status. Lifting it leaves the status as it was. */
  hold: { reason: HoldReason; note?: string; at: IsoTime; by: string } | null;
  window: DeliveryWindow | null;
  /** A copy, so removing the place later changes nothing here. Missing means the shop's address. */
  pickup?: PickupPlace;
  boardSince?: IsoTime;
  raisedAt?: IsoTime;
  /** Drivers who gave this pickup back. */
  cancelledDrivers?: Id[];
  /** Driver at cancellation can still read the chat. */
  lastDriver?: Id;
  /** One courier from pickup to final handoff. */
  assignee: Assignee | null;
  holder: Holder;
  holderSince: IsoTime;
  /** Order in the driver's route, 1 first. */
  stopOrder: number | null;
  buyerToken: string;
  /** For the recipient, e.g. "482739150648". Never changes. Blank for everyone but dispatch and the parcel's own shop. */
  trackingNumber: string;
  buyerReply: BuyerReply;
  attempts: Attempt[];
  retryUsed: boolean;
  /** The shop asked to cancel after pickup, or dispatch decided to send it back. */
  returnRequest: { at: IsoTime; by: Id; reason: string } | null;
  returnedTo?: { name: string; at: IsoTime };
  /** Set on hand-back until the shop records the condition. */
  inspectionPending?: boolean;
  pickedUpAt?: IsoTime;
  deliveredAt?: IsoTime;
  proof?: Proof;
  photos?: ParcelPhoto[];
  entries: MoneyEntry[];
  /** Driver read only. The open amount after office receipts, without sharing those receipts. */
  collectionBalanceAgorot?: Agorot;
  /** Finance gave up collecting the rest. */
  balanceWaived: { amountAgorot: Agorot; reason: string; by: Id; at: IsoTime } | null;
  /** Payout for a charged return, which has no receipt. */
  feePayoutId?: Id;
  history: ParcelEvent[];
}

/** A shop asking for help, or a claim on a parcel. */
export interface Issue {
  id: Id;
  parcelId: Id;
  kind: "help" | "claim";
  topic: "where_is_it" | "change_details" | "damaged" | "lost" | "wrong_amount" | "other";
  note: string;
  openedBy: Id;
  openedAt: IsoTime;
  status: "open" | "resolved";
  resolution?: string;
  resolvedBy?: Id;
  resolvedAt?: IsoTime;
}

// ---------- Money ----------

/** Money handed to the company: a driver's cash at End shift, or a carrier's transfer. */
export interface Remittance {
  id: Id;
  source: { kind: "driver"; userId: Id } | { kind: "carrier" };
  day: Day;
  createdAt: IsoTime;
  createdBy: Id;
  parcelIds: Id[];
  entryIds: Id[];
  /** Shift fees are recorded once, including returns and fees earned from bank receipts. */
  driverFees?: { parcelId: Id; amountAgorot: Agorot }[];
  /** Bank receipts that also contributed fees to this cash handover. */
  feeBankId?: Id;
  keptAgorot?: Agorot;
  driverOwedAgorot?: Agorot;
  driverPaid?: { at: IsoTime; by: Id };
  /** Cash after fees kept, or the full electronic or carrier transfer. */
  expectedAgorot: Agorot;
  /** What was counted or transferred. */
  receivedAgorot: Agorot;
  /** Drivers hand over cash and electronic payments separately. Missing on older and carrier handovers. */
  method?: MoneyEntry["method"];
  /** Carrier transfers: the bank reference. Unique. */
  reference?: string;
  note?: string;
  status: "submitted" | "short" | "matched";
  resolution?: { note: string; by: Id; at: IsoTime };
  matchedBy?: Id;
  matchedAt?: IsoTime;
}

export interface PayoutLine {
  parcelId: Id;
  entryIds: Id[];
  /** Payments minus refunds in this batch. Below 0 when a refund came after an earlier payout. */
  collectedAgorot: Agorot;
  /** Driver share of these receipts, or a return fee. */
  feeAgorot: Agorot;
  serviceFeeAgorot: Agorot;
  netAgorot: Agorot;
}

export interface Payout {
  id: Id;
  shopId: Id;
  lines: PayoutLine[];
  collectedAgorot: Agorot;
  driverFeesAgorot: Agorot;
  serviceFeesAgorot: Agorot;
  feesAgorot: Agorot;
  netAgorot: Agorot;
  status: "prepared" | "approved" | "paid" | "rejected";
  preparedBy: Id;
  preparedAt: IsoTime;
  /** Never the same person as preparedBy. */
  approvedBy?: Id;
  approvedAt?: IsoTime;
  /** A null note means the amount changed before the transfer. */
  rejection?: { by: Id; at: IsoTime; note: string | null };
  /** Bank transfer reference. Unique. */
  reference?: string;
  paidAt?: IsoTime;
}

// ---------- Messages and audit ----------

export type MessageTemplate =
  | "delivery_revised"
  | "road_resumed"
  | "road_held"
  | "invite"
  | "pickup_accepted"
  | "pickup_cancelled_shop"
  | "raise_fee_shop"
  | "pickup_cancelled_driver"
  | "driver_assigned"
  | "buyer_confirm_request"
  | "buyer_out_for_delivery"
  | "delay_dispatch"
  | "delay_shop"
  | "delay_buyer"
  | "retry_buyer"
  | "driver_update_buyer"
  | "driver_message_buyer"
  | "driver_update_dispatch"
  | "delivered_buyer"
  | "support_reply_buyer"
  | "tracking_buyer"
  | "fee_changed_buyer"
  | "delivered_shop"
  | "part_paid_shop"
  | "balance_paid_shop"
  | "refund_buyer"
  | "refund_shop"
  | "returned_shop"
  | "payout_paid"
  | "payout_overdue_shop"
  | "payout_overdue_finance";

/** A message the real app would have sent. The prototype only lists it. */
export interface Message {
  id: Id;
  at: IsoTime;
  template: MessageTemplate;
  channel: "whatsapp" | "sms" | "email" | "app";
  to: { name: string; address: string } & (
    | { kind: "driver"; userId: Id }
    | { kind: "buyer" | "shop" | "dispatch" | "finance" | "user" }
  );
  parcelId?: Id;
  payoutId?: Id;
  /** Values for the wording, e.g. window, amount, reason, support number. */
  values: Record<string, string>;
  /** Buyer messages link to the buyer page: "/b/<token>". */
  link?: string;
}

export interface AuditEntry {
  id: Id;
  at: IsoTime;
  by: string;
  action: Exclude<Command["type"], "passOffer" | "acceptOffer">;
  subject: { kind: "user" | "shop" | "area" | "settings" | "parcel" | "remittance" | "payout" | "issue"; id: Id };
  /** Short before and after text for sensitive changes such as roles and payout details. */
  before?: string;
  after?: string;
}

// ---------- The whole state ----------

export interface OfferAnswer {
  driverId: Id;
  at: IsoTime;
  accepted: boolean;
  /** A raise reopens the job, but the old response still informs price suggestions. */
  superseded?: boolean;
  parcelIds: Id[];
  feeAgorot: Agorot;
  addedKm: number;
  areaId: Id;
  tripKm: number;
  size: ParcelSize;
}

export interface AppState {
  offerAnswers?: OfferAnswer[];
  shiftCarry?: { driverId: Id; parcelIds: Id[]; until: Day; reason: string; at: IsoTime }[];
  balanceFollowUps?: { parcelId: Id; userId: Id; dueDay: Day; by: Id; at: IsoTime }[];
  returnInspections?: { parcelId: Id; condition: "sellable" | "damaged" | "missing"; by: Id; at: IsoTime }[];
  chats?: {
    id: Id; thread: string; sender: Id; text: string; at: IsoTime; update?: DriverUpdate; seen?: IsoTime;
    locationRequested?: boolean; deliveryPin?: LatLng;
  }[];
  /** Codes sent for "Contact driver" on the public page. What is kept in `sent` is a seal, never the code. */
  recipientCodes?: { parcelId: Id; asked: number; wrong: number; sent: Challenge | null }[];
  customers?: Customer[];
  /** Private command/relay data only. Never attach secrets to a parcel or an event. */
  callCodes?: Record<Id, { driverId: Id; buyerToken: string; buyer: string; driver: string }>;
  feedback?: { token: string; stars?: number; ratedAt?: IsoTime; complaints: Id[]; support?: Id[] }[];
  /** Raise SCHEMA_VERSION when this shape changes. Browsers with older data start over. */
  schemaVersion: number;
  nextParcelNumber: number;
  settings: Settings;
  users: User[];
  shops: Shop[];
  areas: Area[];
  parcels: Parcel[];
  issues: Issue[];
  remittances: Remittance[];
  payouts: Payout[];
  driverLocations: DriverLocation[];
  messages: Message[];
  audit: AuditEntry[];
}

export const SCHEMA_VERSION = 3;

// ---------- Commands: the only way to change anything ----------

export interface ParcelDraft extends TripDetails {
  prepaidAgorot?: Agorot;
  /** Only a number the shop typed. Empty means AbuLogi gives the next one. */
  invoiceNumber: string;
  size: ParcelSize;
  fragile?: boolean;
  buyer: Buyer;
  payment: PaymentType;
  /** Remaining item price, zero only for a prepaid item. */
  itemAgorot: Agorot;
  feeAgorot: Agorot;
  /** Missing means the shop's default, or no change when editing. */
  pickup?: PickupChoice;
}

export interface CarrierRow {
  line: number;
  parcelId: string;
  outcome: "delivered" | "failed" | "returned";
  amountAgorot: Agorot;
  receiptNumber: string;
  method: PaymentMethod;
  at: IsoTime;
  signedBy: string;
  reason?: FailureReason;
}

export interface ReceiptInput {
  number: string;
  method: PaymentMethod;
  amountAgorot: Agorot;
  paper: boolean;
}

export type RoadReview = { areaId: Id; parcels: { id: Id; lastEventId: Id }[] };

export type Command =
  // Someone new
  | { type: "signUp"; name: string; account: NewAccount }
  | { type: "addParcelPhoto"; parcelId: Id; photoId: Id; stage: ParcelPhoto["stage"] }
  // Shop
  | { type: "createParcel"; submitKey: string; draft: ParcelDraft; sendTracking?: boolean; customerId?: Id; updateCustomer?: Id }
  | { type: "importOrders"; rows: ParcelDraft[] }
  | { type: "inspectReturn"; parcelId: Id; condition: "sellable" | "damaged" | "missing" }
  | { type: "editParcel"; parcelId: Id; draft: ParcelDraft; expectedFeeAgorot?: Agorot; customerId?: Id; updateCustomer?: Id }
  | { type: "cancelParcel"; parcelId: Id; reason: string } // before pickup only
  | { type: "requestReturn"; parcelId: Id; reason: string } // after pickup
  | { type: "changePickup"; parcelId: Id; pickup: PickupChoice } // until a driver accepts
  | { type: "savePickupPlace"; place: Omit<PickupPlace, "id"> & { id?: Id } }
  | { type: "setDefaultPickupPlace"; placeId: Id }
  | { type: "removePickupPlace"; placeId: Id }
  | { type: "openIssue"; parcelId: Id; kind: Issue["kind"]; topic: Issue["topic"]; note: string }
  | { type: "addPayoutAccount"; bank: string; last4: string } // once, when there is none
  // Dispatch
  | { type: "changeWindow"; parcelId: Id; window: DeliveryWindow }
  | { type: "assignParcels"; parcelIds: Id[]; assignee: Assignee }
  | { type: "reorderStops"; driverId: Id; parcelIds: Id[] }
  | { type: "applyPlan"; day: Day; runs: { driverId: Id; parcelIds: Id[]; revision?: string }[] }
  | { type: "placeHold"; parcelId: Id; reason: HoldReason; note?: string; review?: RoadReview }
  | { type: "liftHold"; parcelId: Id; review?: RoadReview & { window?: DeliveryWindow } }
  | { type: "logContact"; parcelId: Id; who: "buyer" | "shop"; note: string }
  | { type: "scheduleRetry"; parcelId: Id; window: DeliveryWindow; buyerAgreed: boolean }
  | { type: "startReturn"; parcelId: Id; reason: string }
  | { type: "resolveIssue"; issueId: Id; resolution: string }
  | { type: "pauseArea"; areaId: Id; reason: string }
  | { type: "resumeArea"; areaId: Id }
  | { type: "importCarrierReport"; rows: CarrierRow[] }
  // Driver (dispatch may also record these for the carrier)
  | { type: "markPickedUp"; parcelId: Id }
  | { type: "acceptOffer"; parcelIds: Id[]; terms: string }
  | { type: "passOffer"; parcelIds: Id[]; terms: string }
  | { type: "raiseFee"; parcelId: Id; feeAgorot: Agorot }
  | { type: "cancelPickup"; parcelIds: Id[]; assignmentIds: Record<Id, Id>; reason?: string }
  | { type: "startDelivery"; parcelIds: Id[] }
  | { type: "sendDriverUpdate"; parcelIds: Id[]; update: DriverUpdate }
  | { type: "shareLocation"; at: LatLng; source: DriverLocation["source"] }
  | { type: "stopSharingLocation" }
  | { type: "setOnline"; online: boolean }
  | {
      type: "completeDelivery";
      parcelId: Id;
      signedBy: string;
      signaturePath: string;
      /** Required on every delivery, including prepaid items. */
      receipt?: ReceiptInput;
      /** Required when the receipt is for less than the amount due. */
      partReason?: string;
    }
  | { type: "recordPayment"; parcelId: Id; receipt: ReceiptInput; partReason?: string } // the balance, paid later
  | { type: "reportFailure"; parcelId: Id; reason: FailureReason; owner: FailureOwner; note?: string }
  | { type: "handBackReturn"; parcelId: Id; receivedBy: string }
  | { type: "endShift"; countedAgorot: Agorot; note?: string; carry?: { parcelIds: Id[]; until: Day; reason: string } }
  // Finance
  | { type: "assignBalance"; parcelId: Id; userId: Id; dueDay: Day }
  | { type: "recordCarrierTransfer"; parcelIds: Id[]; receivedAgorot: Agorot; reference: string }
  | { type: "issueRefund"; parcelId: Id; amountAgorot: Agorot; method: PaymentMethod; number: string; reason: string }
  | { type: "waiveBalance"; parcelId: Id; reason: string }
  | { type: "markDriverPaid"; remittanceId: Id }
  | { type: "matchRemittance"; remittanceId: Id }
  | { type: "resolveShortage"; remittanceId: Id; note: string }
  | { type: "preparePayout"; shopId: Id; parcelIds: Id[] }
  | { type: "approvePayout"; payoutId: Id }
  | { type: "rejectPayout"; payoutId: Id; note: string }
  | { type: "confirmPayoutSent"; payoutId: Id; reference: string }
  | { type: "sendOverdueNotices" }
  // Admin
  | {
      type: "inviteUser";
      name: Text2;
      roles: Role[];
      phone?: string;
      whatsapp?: string;
      email?: string;
      shopId?: Id;
      areaIds?: Id[];
      maxStops?: number;
      vehicle?: Vehicle;
    }
  | { type: "setVehicle"; userId: Id; vehicle?: Vehicle }
  | { type: "resendInvite"; userId: Id }
  | { type: "acceptInvite"; userId: Id }
  | { type: "approveDriver"; userId: Id }
  | { type: "declineDriver"; userId: Id }
  | { type: "changeRoles"; userId: Id; roles: Role[]; shopId?: Id; areaIds?: Id[] }
  | { type: "changePhone"; userId: Id; phone: string; whatsapp?: string; verifiedWith: string }
  | { type: "suspendUser"; userId: Id }
  | { type: "reactivateUser"; userId: Id }
  | { type: "signOutDevice"; userId: Id; sessionId: Id }
  | { type: "signOutEverywhere"; userId: Id }
  | { type: "saveShop"; shop: Omit<Shop, "id" | "payoutAccount" | "pickupPlaces"> & { id?: Id; payoutAccount: { bank: string; last4: string } } }
  | { type: "saveArea"; area: Omit<Area, "id" | "paused"> & { id?: Id } }
  | { type: "saveSettings"; settings: Settings }
  // Buyer, from the private link
  | { type: "optimizeRoute"; expected?: Id[] }
  | { type: "saveShopSettings"; contactName: string; phone: string; whatsapp?: string; defaults: ParcelDefaults } // always the sender's own shop
  | { type: "saveCustomer"; customer: Omit<Customer, "id" | "shopId" | "parcelIds" | "createdAt" | "updatedAt"> & { id?: Id } }
  | { type: "removeCustomer"; customerId: Id }
  | { type: "buyerComplaint"; note: string }
  | { type: "buyerSupport"; note: string }
  | { type: "sendChat"; contact: string; text: string; update?: DriverUpdate; requestLocation?: boolean }
  | { type: "readChat"; contact: string }
  | { type: "buyerRating"; stars: number }
  | { type: "buyerConfirm" }
  | { type: "buyerDirections"; landmark: string }
  | { type: "buyerDirections"; mapPin: LatLng; driverKey: string }
  | { type: "buyerReschedule"; preferredDay: Day; note?: string }
  | { type: "buyerRefuse"; reason: string };

export type ErrorCode =
  | "not_allowed" // the role or scope does not permit it
  | "not_found" // missing, or not yours to see
  | "wrong_status"
  | "assignment_changed"
  | "on_hold"
  | "missing_field"
  | "bad_phone"
  | "bad_email"
  | "contact_taken"
  | "customer_saved" // the shop already keeps this contact
  | "bad_amount"
  | "amount_over_limit"
  | "bad_weight"
  | "weight_over_limit"
  | "amount_mismatch" // more than the amount due, or a carrier row that does not match
  | "part_payment_off"
  | "fee_changed"
  | "part_reason_required"
  | "nothing_owed"
  | "refund_too_large"
  | "duplicate_invoice"
  | "duplicate_receipt"
  | "duplicate_reference"
  | "area_unavailable"
  | "driver_full"
  | "vehicle_not_allowed" // the shop or the box rules out what the driver drives
  | "bad_pickup_time"
  | "retry_used"
  | "buyer_not_agreed"
  | "signature_required"
  | "receipt_required"
  | "nothing_to_hand_over"
  | "own_payout" // cannot approve a payout you prepared
  | "own_access" // cannot change your own roles or status
  | "payout_not_positive"
  | "no_bank_details"
  | "invite_expired"
  | "last_owner";

export interface DomainError {
  code: ErrorCode;
  /** The form field to point at, when there is one. */
  field?: string;
  parcelId?: Id;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: DomainError };

/** Passed in so rules stay predictable and testable. */
export interface Env {
  now: () => Date;
  /** Random, unguessable ids and tokens. */
  newId: () => string;
}
