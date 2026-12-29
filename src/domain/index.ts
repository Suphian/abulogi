import type { DomainApi } from "./api";
import * as commands from "./execute";
import * as access from "./access";
import * as seed from "./seed";
import * as carrier from "./carrier";
import * as csv from "./csv";
import * as reads from "./reads";
import * as reports from "./reports";
import * as money from "./money";
import * as rules from "./rules";
import * as runs from "./runs";
import * as planner from "./planner";
import * as places from "./places";

export * from "./types";
export { pickupOf } from "./places";
export { matchedShares } from "./reports";
export { itemDue, shipmentAmounts, pendingAmount, split } from "./money";
export type * from "./api";

const api: DomainApi = {
  execute: commands.execute, can: access.can, createSeedState: seed.createSeedState,
  ...reads, ...reports, ...csv,
  ...runs, nextStep: rules.nextStep,
  suggestPlan: planner.suggestPlan, placesFor: places.placesFor, assignmentAllowed: rules.assignmentAllowed,
  parseCarrierCsv: carrier.parseCarrierCsv, previewCarrierRows: carrier.previewCarrierRows,
  pricesFor: money.pricesFor, balanceOf: money.balanceOf, payoutLineFor: money.payoutLineFor, isOverdue: money.isOverdue,
  shopLabel: rules.shopLabel, feeFor: rules.feeFor, homePathFor: rules.homePathFor,
  isEditable: rules.isEditable, dayOf: rules.dayOf, parseShekels: rules.parseShekels,
};

export const {
  execute, can, createSeedState, parcelsFor, parcelFor, searchParcels, buyerView,
  exceptionsFor, issuesFor, usersFor, shopsFor, driversFor, remittancesFor,
  payoutsFor, payableParcels, cashInHand, pricesFor, balanceOf, moneyLedger, overview,
  nextStep, assignmentAllowed, suggestPlan, runFor, dayBoard, placesFor, trackFor, driverLocationsFor, shopTotals, ownerReport, auditFor, shopLabel,
  isOverdue, feeFor, payoutLineFor, homePathFor, isEditable, parseCarrierCsv,
  previewCarrierRows, statementCsv, ledgerCsv, manifestCsv, dayOf, parseShekels,
} = api;
