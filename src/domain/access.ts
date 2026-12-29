import type { Actor, AppState, Command, Issue, Parcel, Role, User } from "./types";
import { isOpen } from "./rules";

type Grant = Role | "buyer" | "visitor";
const shop: Grant[] = ["merchant"];
const dispatch: Grant[] = ["dispatcher", "owner"];
const transport: Grant[] = [...dispatch, "driver"];
const finance: Grant[] = ["finance", "owner"];
const approve: Grant[] = ["payout_approver", "owner"];
const admin: Grant[] = ["admin", "owner"];
const accounts: Grant[] = ["owner", "admin", "dispatcher", "finance", "payout_approver", "merchant", "driver"];

export const permissions: Record<Command["type"], Grant[]> = {
  signUp: ["visitor"], approveDriver: admin, declineDriver: admin, addPayoutAccount: shop,
  sendChat: [...accounts, "buyer"], readChat: [...accounts, "buyer"],
  assignBalance: finance, inspectReturn: shop, importOrders: shop,
  addParcelPhoto: [...transport, "admin", "merchant"],
  createParcel: shop, editParcel: shop, cancelParcel: shop, requestReturn: shop,
  openIssue: [...shop, ...dispatch],
  changeWindow: dispatch, assignParcels: dispatch,
  changePickup: shop, savePickupPlace: shop, setDefaultPickupPlace: shop, removePickupPlace: shop,
  reorderStops: dispatch, applyPlan: dispatch, placeHold: dispatch, liftHold: dispatch, logContact: dispatch,
  scheduleRetry: dispatch, startReturn: dispatch, resolveIssue: dispatch,
  pauseArea: dispatch, resumeArea: dispatch, importCarrierReport: dispatch,
  acceptOffer: ["driver"], passOffer: ["driver"], raiseFee: shop,
  markPickedUp: transport, cancelPickup: transport, startDelivery: transport,
  sendDriverUpdate: ["driver"], shareLocation: ["driver"], stopSharingLocation: ["driver"],
  setOnline: ["driver"],
  completeDelivery: transport, recordPayment: [...finance, "driver"],
  reportFailure: transport, handBackReturn: transport, endShift: ["driver"],
  recordCarrierTransfer: finance, issueRefund: finance, waiveBalance: finance,
  markDriverPaid: finance, matchRemittance: finance, resolveShortage: finance, preparePayout: finance,
  approvePayout: approve, rejectPayout: approve, confirmPayoutSent: finance,
  sendOverdueNotices: finance, inviteUser: admin, resendInvite: admin, acceptInvite: admin,
  changeRoles: admin, changePhone: admin, setVehicle: admin, suspendUser: admin, reactivateUser: admin,
  signOutDevice: accounts, signOutEverywhere: accounts, saveShop: admin,
  saveArea: admin, saveSettings: admin,
  optimizeRoute: ["driver"], saveShopSettings: shop, saveCustomer: shop, removeCustomer: shop,
  buyerComplaint: ["buyer"], buyerSupport: ["buyer"], buyerRating: ["buyer"],
  buyerConfirm: ["buyer"], buyerDirections: ["buyer"], buyerReschedule: ["buyer"], buyerRefuse: ["buyer"],
};

export function has(user: User | undefined, ...roles: Role[]) {
  return !!user && roles.some(r => user.roles.includes(r));
}

export function active(state: AppState, actor: Actor) {
  if (actor.kind !== "user") return;
  return state.users.find(u => u.id === actor.userId && u.status === "active");
}

export function inArea(user: User, areaId: string) {
  return !user.areaIds?.length || user.areaIds.includes(areaId);
}

export function assigned(p: Parcel, driverId: string) {
  return p.assignee?.kind === "driver" && p.assignee.userId === driverId;
}

export function shopOf(state: AppState, user: User) {
  if (has(user, "merchant")) return state.shops.find(s => s.id === user.shopId && s.status === "active");
}

export function dispatchScope(user: User, areaId: string) {
  return has(user, "owner") || (has(user, "dispatcher") && inArea(user, areaId));
}

export function canAssignDriver(viewer: User, driver: User) {
  return viewer.status === "active" && has(viewer, "dispatcher", "owner") &&
    driver.status === "active" && has(driver, "driver") &&
    (!driver.areaIds?.length || driver.areaIds.some(id => dispatchScope(viewer, id)));
}

export function managesRuns(user: User) {
  return has(user, "admin", "owner", "dispatcher");
}

export function managesArea(user: User, areaId: string) {
  return has(user, "admin") || dispatchScope(user, areaId);
}

export function seesDriver(state: AppState, user: User, driverId: string) {
  return has(user, "admin", "owner") || (has(user, "dispatcher") && (!user.areaIds?.length ||
    state.parcels.some(p => isOpen(p) && assigned(p, driverId) && inArea(user, p.buyer.areaId))));
}

export function seesBuyer(state: AppState, user: User, p: Parcel) {
  return has(user, "admin", "finance", "payout_approver") || dispatchScope(user, p.buyer.areaId) ||
    shopOf(state, user)?.id === p.shopId;
}

export function seesParcel(state: AppState, user: User, p: Parcel) {
  return seesBuyer(state, user, p) || (has(user, "driver") && assigned(p, user.id));
}

export function currentDriver(state: AppState, p: Parcel) {
  if (!isOpen(p) || p.status === "submitted" || p.assignee?.kind !== "driver") return;
  const driver = active(state, { kind: "user", userId: p.assignee.userId });
  return has(driver, "driver") ? driver : undefined;
}

// A driver may still have a stop on the run after the buyer takes custody.
export function canUsePhotos(state: AppState, user: User, p: Parcel) {
  return managesArea(user, p.buyer.areaId) || shopOf(state, user)?.id === p.shopId ||
    (has(user, "driver") && assigned(p, user.id) && p.holder.kind === "driver" && p.holder.userId === user.id);
}

/** An issue may be filed by a different shop employee from the one who placed the order. */
export function openedByShop(state: AppState, p: Parcel, issue: Issue) {
  return p.id === issue.parcelId && state.users.some(user => user.id === issue.openedBy && user.shopId === p.shopId);
}

/** Removing or replacing a contact rotates the private link. Never forward an old request to a new recipient. */
export function currentBuyerIssue(state: AppState & { currentIssues?: string[] }, issue: Issue) {
  if (issue.openedBy !== "buyer") return false;
  if (state.currentIssues) return state.currentIssues.includes(issue.id);
  const token = state.parcels.find(p => p.id === issue.parcelId)?.buyerToken;
  const feedback = state.feedback?.find(item => item.token === token);
  return !!feedback && (feedback.complaints.includes(issue.id) || !!feedback.support?.includes(issue.id));
}

export function seesShopMoney(state: AppState, user: User | undefined, id: string) {
  return !!user && (has(user, "owner", "admin", "finance", "payout_approver") || shopOf(state, user)?.id === id)
    && state.shops.some(s => s.id === id);
}

export function can(state: AppState, actor: Actor, type: Command["type"]) {
  const grants = permissions[type];
  if (actor.kind === "buyer") {
    return grants.includes("buyer") && !!actor.token && state.parcels.some(p => p.buyerToken === actor.token);
  }
  if (actor.kind === "visitor") return grants.includes("visitor");
  const user = active(state, actor);
  return !!user && user.roles.some(role => grants.includes(role) && (role !== "merchant" || !!shopOf(state, user)));
}

// Check the grant used for this command. A second role must never widen its scope.
export function mayActOn(state: AppState, user: User, type: Command["type"], p: Parcel) {
  if (type === "addParcelPhoto") return canUsePhotos(state, user, p);
  const grants = permissions[type];
  if (grants.includes("merchant") && shopOf(state, user)?.id === p.shopId) return true;
  if (grants.includes("driver") && has(user, "driver") && assigned(p, user.id)) return true;
  if (grants.includes("finance") && has(user, "finance", "owner")) return true;
  if (grants.includes("dispatcher") && dispatchScope(user, p.buyer.areaId)) {
    return type === "cancelPickup" || !grants.includes("driver") || p.assignee?.kind === "carrier";
  }
  return false;
}
