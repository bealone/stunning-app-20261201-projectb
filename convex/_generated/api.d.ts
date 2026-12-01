/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accountGuard from "../accountGuard.js";
import type * as admins from "../admins.js";
import type * as alerts from "../alerts.js";
import type * as areas from "../areas.js";
import type * as auth from "../auth.js";
import type * as callBridge from "../callBridge.js";
import type * as callCheck from "../callCheck.js";
import type * as callDuration from "../callDuration.js";
import type * as callGuard from "../callGuard.js";
import type * as callStats from "../callStats.js";
import type * as callSwitch from "../callSwitch.js";
import type * as cleanup from "../cleanup.js";
import type * as contact from "../contact.js";
import type * as courierCleanup from "../courierCleanup.js";
import type * as courierFix from "../courierFix.js";
import type * as courierInspect from "../courierInspect.js";
import type * as couriers from "../couriers.js";
import type * as crons from "../crons.js";
import type * as customerAudit from "../customerAudit.js";
import type * as customerCounts from "../customerCounts.js";
import type * as dailyCleanup from "../dailyCleanup.js";
import type * as debug from "../debug.js";
import type * as duplicates from "../duplicates.js";
import type * as http from "../http.js";
import type * as incoming from "../incoming.js";
import type * as messages from "../messages.js";
import type * as notifySettings from "../notifySettings.js";
import type * as orders from "../orders.js";
import type * as phone from "../phone.js";
import type * as products from "../products.js";
import type * as promotions from "../promotions.js";
import type * as push from "../push.js";
import type * as pushData from "../pushData.js";
import type * as reports from "../reports.js";
import type * as router from "../router.js";
import type * as seed from "../seed.js";
import type * as settings from "../settings.js";
import type * as shipments from "../shipments.js";
import type * as siteControl from "../siteControl.js";
import type * as staleAccounts from "../staleAccounts.js";
import type * as storage from "../storage.js";
import type * as stunningAi from "../stunningAi.js";
import type * as support from "../support.js";
import type * as twilio from "../twilio.js";
import type * as twilioBlock from "../twilioBlock.js";
import type * as twilioCalls from "../twilioCalls.js";
import type * as twilioGeo from "../twilioGeo.js";
import type * as twilioInspect from "../twilioInspect.js";
import type * as twilioPerms from "../twilioPerms.js";
import type * as twilioWhy from "../twilioWhy.js";
import type * as users from "../users.js";
import type * as voiceSettings from "../voiceSettings.js";
import type * as welcome from "../welcome.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accountGuard: typeof accountGuard;
  admins: typeof admins;
  alerts: typeof alerts;
  areas: typeof areas;
  auth: typeof auth;
  callBridge: typeof callBridge;
  callCheck: typeof callCheck;
  callDuration: typeof callDuration;
  callGuard: typeof callGuard;
  callStats: typeof callStats;
  callSwitch: typeof callSwitch;
  cleanup: typeof cleanup;
  contact: typeof contact;
  courierCleanup: typeof courierCleanup;
  courierFix: typeof courierFix;
  courierInspect: typeof courierInspect;
  couriers: typeof couriers;
  crons: typeof crons;
  customerAudit: typeof customerAudit;
  customerCounts: typeof customerCounts;
  dailyCleanup: typeof dailyCleanup;
  debug: typeof debug;
  duplicates: typeof duplicates;
  http: typeof http;
  incoming: typeof incoming;
  messages: typeof messages;
  notifySettings: typeof notifySettings;
  orders: typeof orders;
  phone: typeof phone;
  products: typeof products;
  promotions: typeof promotions;
  push: typeof push;
  pushData: typeof pushData;
  reports: typeof reports;
  router: typeof router;
  seed: typeof seed;
  settings: typeof settings;
  shipments: typeof shipments;
  siteControl: typeof siteControl;
  staleAccounts: typeof staleAccounts;
  storage: typeof storage;
  stunningAi: typeof stunningAi;
  support: typeof support;
  twilio: typeof twilio;
  twilioBlock: typeof twilioBlock;
  twilioCalls: typeof twilioCalls;
  twilioGeo: typeof twilioGeo;
  twilioInspect: typeof twilioInspect;
  twilioPerms: typeof twilioPerms;
  twilioWhy: typeof twilioWhy;
  users: typeof users;
  voiceSettings: typeof voiceSettings;
  welcome: typeof welcome;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  presence: import("@convex-dev/presence/_generated/component.js").ComponentApi<"presence">;
};
