/**
 * Rider savings with one fleet (wallet credit, offers, organization vouchers)
 * and the fleet tools that give credit and run voucher organizations. Credit
 * is fleet-funded only: riders cannot add money.
 */
import * as z from "zod";
import {
  codeRedemptionWriteSchema,
  riderCreditGrantWriteSchema,
  riderWalletPreferencesWriteSchema,
  riderWalletSchema,
  rideReferralSchema,
  rideReferralSettingsSchema,
  rideReferralSettingsWriteSchema,
  voucherCodeWriteSchema,
  voucherOrganizationListSchema,
  voucherOrganizationWriteSchema,
} from "../../dto/index.ts";
import {
  dryRunSchema,
  fleetIdSchema,
  proposalIdSchema,
  READ_ONLY,
  SETTINGS_WRITE,
} from "./shared.ts";

const riderFleetId = z.string().uuid().describe("Fleet id.");
const id = z.string().uuid();
const minorAmount = z.number().int().positive().max(1_000_000);
const currencyCode = z
  .string()
  .regex(/^[A-Za-z]{3}$/)
  .describe("ISO 4217 currency code, e.g. USD.");
const futureTime = z.iso.datetime({ offset: true });
const voucherCode = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/)
  .describe("Code riders enter, 2-64 letters, digits, - or _.");

/** Where and when a voucher pays; see voucher-rules in the backend. */
export const voucherRulesInputSchema = z.strictObject({
  areas: z
    .array(
      z.strictObject({
        label: z.string().trim().min(1).max(80).optional(),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        radius_meters: z.number().int().min(50).max(200_000),
      }),
    )
    .max(20)
    .optional()
    .describe("Circles the pickup or drop-off must be in; omit for anywhere."),
  area_match: z
    .enum(["pickup_or_dropoff", "pickup", "dropoff", "both"])
    .optional()
    .describe("Which end must be in an area (default pickup_or_dropoff)."),
  schedule: z
    .strictObject({
      timezone: z.string().min(1).max(64).describe("IANA time zone."),
      windows: z
        .array(
          z.strictObject({
            days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
            start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
            end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
          }),
        )
        .min(1)
        .max(14),
    })
    .optional()
    .describe(
      "Weekly windows (0 = Sunday) the pickup must fall in; omit for any time.",
    ),
});

export const riderWalletSchemas = {
  get_wallet: z.strictObject({ fleet_id: riderFleetId }),
  redeem_code: z.strictObject({
    fleet_id: riderFleetId,
    code: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .describe("Offer, voucher or a friend's referral code."),
    dry_run: dryRunSchema,
    proposal_id: proposalIdSchema,
  }),
  set_wallet_preferences: z.strictObject({
    fleet_id: riderFleetId,
    use_credit_on_rides: z.boolean().describe("Credit pays for rides."),
    dry_run: dryRunSchema,
    proposal_id: proposalIdSchema,
  }),
  get_referral: z.strictObject({ fleet_id: riderFleetId }),
  get_ride_referral_settings: z.strictObject({ fleet_id: fleetIdSchema }),
  save_ride_referral_settings: z.strictObject({
    fleet_id: fleetIdSchema,
    enabled: z.boolean().optional(),
    currency: currencyCode.optional().describe("Defaults to the fleet's."),
    reward_type: z
      .enum(["fixed", "percentage"])
      .optional()
      .describe("fixed: reward_max_discount_minor off each reward ride."),
    reward_driver_share_percentage: z
      .number()
      .min(0)
      .max(100)
      .optional()
      .describe(
        "Percent of each discount the ride's driver pays; 0: the fleet pays.",
      ),
    reward_discount_percentage: z.number().positive().max(100).optional(),
    reward_max_discount_minor: minorAmount
      .optional()
      .describe(
        "Amount off one reward ride when fixed, else the most taken off.",
      ),
    reward_rides: z.number().int().min(1).max(20).optional(),
    reward_expiry_days: z.number().int().min(1).max(365).optional(),
    yearly_reward_limit: z
      .number()
      .int()
      .min(1)
      .max(100)
      .optional()
      .describe("Most rewards one referrer earns in 365 days."),
    dry_run: dryRunSchema,
    proposal_id: proposalIdSchema,
  }),
  grant_rider_credit: z.strictObject({
    fleet_id: fleetIdSchema,
    rider_id: id.describe("Rider to credit, from list_customers or a booking."),
    amount_minor: minorAmount.describe("Credit in minor units."),
    currency: currencyCode,
    kind: z
      .enum(["credit", "promo"])
      .default("credit")
      .describe("promo credit is spent before plain credit."),
    reason: z
      .enum(["manual", "support", "promo"])
      .default("manual")
      .describe("Why the rider gets it."),
    expires_at: futureTime.optional().describe("Omit for no expiry."),
    note: z.string().trim().max(500).optional().describe("Internal note."),
    dry_run: dryRunSchema,
    proposal_id: proposalIdSchema,
  }),
  refund_ride_as_credit: z.strictObject({
    fleet_id: fleetIdSchema,
    booking_id: id.describe("The booking to refund as credit."),
    amount_minor: minorAmount
      .optional()
      .describe("Omit to refund all that is left of what the rider paid."),
    note: z.string().trim().max(500).optional().describe("Internal note."),
    dry_run: dryRunSchema,
    proposal_id: proposalIdSchema,
  }),
  list_voucher_organizations: z.strictObject({
    fleet_id: fleetIdSchema,
    include_archived: z.boolean().default(false),
  }),
  save_voucher_organization: z.strictObject({
    fleet_id: fleetIdSchema,
    organization_id: id
      .optional()
      .describe("Omit to add an organization; pass to change one."),
    name: z.string().trim().min(1).max(120).optional(),
    billing_email: z.email().max(320).nullable().optional(),
    may_issue_vouchers: z
      .boolean()
      .optional()
      .describe("false stops new redemptions and stops its vouchers paying."),
    status: z.enum(["active", "archived"]).optional(),
    dry_run: dryRunSchema,
    proposal_id: proposalIdSchema,
  }),
  save_voucher_code: z.strictObject({
    fleet_id: fleetIdSchema,
    voucher_code_id: id
      .optional()
      .describe("Omit to create a code; pass to change one."),
    organization_id: id.optional().describe("Required when creating."),
    code: voucherCode.optional().describe("Required when creating; fixed after."),
    currency: currencyCode.optional().describe("Required when creating."),
    max_per_ride_minor: minorAmount
      .optional()
      .describe("Most the organization pays per ride. Required when creating."),
    rides_per_rider: z
      .number()
      .int()
      .min(1)
      .max(1000)
      .optional()
      .describe("Rides each rider gets. Required when creating."),
    max_riders: z.number().int().positive().max(1_000_000).nullable().optional(),
    valid_until: futureTime.nullable().optional(),
    rules: voucherRulesInputSchema.optional(),
    status: z.enum(["active", "revoked"]).optional(),
    dry_run: dryRunSchema,
    proposal_id: proposalIdSchema,
  }),
} as const;

const RIDER = { personas: ["rider"], requiresOperationalFleet: false } as const;
const FLEET_ADMIN = {
  personas: ["fleet_admin", "fleet_owner"],
  requiresOperationalFleet: false,
} as const;
const confirm =
  "Preview with dry_run: true, show the human every change, then confirm the saved proposal with identical arguments.";

export const riderWalletTools = {
  get_wallet: {
    name: "get_wallet",
    title: "Your wallet with a fleet",
    description:
      "Your savings with one fleet: credit (promo, spent first, and fleet credit), what expires within 30 days, the use-credit preference, your offers and organization vouchers with their rules, and recent activity. Credit comes from the fleet; it cannot be topped up.",
    domain: "bookings",
    kind: "read",
    risk: "none",
    access: RIDER,
    exposure: "listed",
    inputSchema: riderWalletSchemas.get_wallet,
    outputSchema: riderWalletSchema,
    returns: "RiderWallet",
    example: { fleet_id: "11111111-1111-4111-8111-111111111111" },
    annotations: READ_ONLY,
  },
  redeem_code: {
    name: "redeem_code",
    title: "Redeem a code",
    description: `Add an offer (promo) code, an organization voucher code or a friend's referral code (new riders only) to your wallet with one fleet. Refusals say why (not found, expired, used, full). ${confirm}`,
    domain: "bookings",
    kind: "write",
    risk: "low",
    access: RIDER,
    exposure: "listed",
    inputSchema: riderWalletSchemas.redeem_code,
    outputSchema: codeRedemptionWriteSchema,
    returns: "CodeRedemptionWrite",
    example: {
      fleet_id: "11111111-1111-4111-8111-111111111111",
      code: "ACME2027",
      dry_run: true,
    },
    annotations: { ...SETTINGS_WRITE, idempotentHint: true },
  },
  set_wallet_preferences: {
    name: "set_wallet_preferences",
    title: "Wallet preferences",
    description: `Choose whether fleet credit pays for your rides automatically. ${confirm}`,
    domain: "bookings",
    kind: "write",
    risk: "low",
    access: RIDER,
    exposure: "listed",
    inputSchema: riderWalletSchemas.set_wallet_preferences,
    outputSchema: riderWalletPreferencesWriteSchema,
    returns: "RiderWalletPreferencesWrite",
    example: {
      fleet_id: "11111111-1111-4111-8111-111111111111",
      use_credit_on_rides: false,
      dry_run: true,
    },
    annotations: { ...SETTINGS_WRITE, idempotentHint: true },
  },
  get_referral: {
    name: "get_referral",
    title: "Refer a friend",
    description:
      "Your referral code and link with one fleet, the reward terms, your friends' progress and rewards this year. A friend new to the fleet enters the code with redeem_code; after their first completed ride both get an offer.",
    domain: "bookings",
    kind: "read",
    risk: "none",
    access: RIDER,
    exposure: "listed",
    inputSchema: riderWalletSchemas.get_referral,
    outputSchema: rideReferralSchema,
    returns: "RideReferral",
    example: { fleet_id: "11111111-1111-4111-8111-111111111111" },
    annotations: READ_ONLY,
  },
  get_ride_referral_settings: {
    name: "get_ride_referral_settings",
    title: "Ride referral program",
    description:
      "The fleet's rider referral program (on by default): on or off, the offer both sides get (amount or percent off, rides, days it lasts), who pays for it and the yearly limit per referrer. Owners/admins only.",
    domain: "customers",
    kind: "read",
    risk: "none",
    access: FLEET_ADMIN,
    exposure: "on_demand",
    inputSchema: riderWalletSchemas.get_ride_referral_settings,
    outputSchema: rideReferralSettingsSchema,
    returns: "RideReferralSettings",
    example: {},
    annotations: READ_ONLY,
  },
  save_ride_referral_settings: {
    name: "save_ride_referral_settings",
    title: "Change the ride referral program",
    description: `Turn the fleet's rider referral program off (it is on by default) or back on, and set its reward: amount or percent off, rides and days it lasts, how much of it the driver pays, and the yearly limit per referrer. New rewards use the new terms; given ones keep theirs. Owners/admins only. ${confirm}`,
    domain: "customers",
    kind: "write",
    risk: "standard",
    access: FLEET_ADMIN,
    exposure: "on_demand",
    inputSchema: riderWalletSchemas.save_ride_referral_settings,
    outputSchema: rideReferralSettingsWriteSchema,
    returns: "RideReferralSettingsWrite",
    escalate: {
      sensitive: [
        "enabled",
        "currency",
        "reward_type",
        "reward_driver_share_percentage",
        "reward_discount_percentage",
        "reward_max_discount_minor",
        "reward_rides",
      ],
    },
    example: { enabled: false, dry_run: true },
    annotations: { ...SETTINGS_WRITE, idempotentHint: true },
  },
  grant_rider_credit: {
    name: "grant_rider_credit",
    title: "Give a rider credit",
    description: `Give one of the fleet's riders credit they spend on their next rides with the fleet: plain credit (support, goodwill) or promo credit (spent first), optionally expiring. The fleet funds it; nothing is charged now. Owners/admins only. ${confirm}`,
    domain: "customers",
    kind: "write",
    risk: "sensitive",
    access: FLEET_ADMIN,
    exposure: "on_demand",
    inputSchema: riderWalletSchemas.grant_rider_credit,
    outputSchema: riderCreditGrantWriteSchema,
    returns: "RiderCreditGrantWrite",
    example: {
      rider_id: "44444444-4444-4444-8444-444444444444",
      amount_minor: 1000,
      currency: "USD",
      reason: "support",
      dry_run: true,
    },
    annotations: { ...SETTINGS_WRITE, idempotentHint: false },
  },
  refund_ride_as_credit: {
    name: "refund_ride_as_credit",
    title: "Refund a ride as credit",
    description: `Refund a booking as fleet credit instead of to the card: the rider gets non-expiring credit, up to what they paid for the ride (card charge plus credit they spent) less earlier credit refunds. The card is not refunded. Owners/admins only. ${confirm}`,
    domain: "customers",
    kind: "write",
    risk: "sensitive",
    access: FLEET_ADMIN,
    exposure: "on_demand",
    inputSchema: riderWalletSchemas.refund_ride_as_credit,
    outputSchema: riderCreditGrantWriteSchema,
    returns: "RiderCreditGrantWrite",
    example: {
      booking_id: "33333333-3333-4333-8333-333333333333",
      dry_run: true,
    },
    annotations: { ...SETTINGS_WRITE, idempotentHint: false },
  },
  list_voucher_organizations: {
    name: "list_voucher_organizations",
    title: "Voucher organizations",
    description:
      "The fleet's business customers that pay for riders' rides with vouchers: whether each may issue vouchers, its voucher codes with rules and redemptions, and what to bill it per month (voucher rides net of cancellations and refunds). Owners/admins only.",
    domain: "customers",
    kind: "read",
    risk: "none",
    access: FLEET_ADMIN,
    exposure: "on_demand",
    inputSchema: riderWalletSchemas.list_voucher_organizations,
    outputSchema: voucherOrganizationListSchema,
    returns: "VoucherOrganizationList",
    example: {},
    annotations: READ_ONLY,
  },
  save_voucher_organization: {
    name: "save_voucher_organization",
    title: "Add or change a voucher organization",
    description: `Add a business customer that pays for riders' rides with vouchers, or change one: name, billing email, whether it may issue vouchers (off stops redemptions and stops its vouchers paying), archive. Owners/admins only. ${confirm}`,
    domain: "customers",
    kind: "write",
    risk: "standard",
    access: FLEET_ADMIN,
    exposure: "on_demand",
    inputSchema: riderWalletSchemas.save_voucher_organization,
    outputSchema: voucherOrganizationWriteSchema,
    returns: "VoucherOrganizationWrite",
    example: { name: "Acme Corp", billing_email: "ap@acme.example", dry_run: true },
    annotations: SETTINGS_WRITE,
  },
  save_voucher_code: {
    name: "save_voucher_code",
    title: "Create or change a voucher code",
    description: `Create an organization's voucher code riders redeem with redeem_code, or change one (rules, rider limit, validity, revoke). Each rider who redeems it gets rides_per_rider rides, each paid by the organization up to max_per_ride_minor, only where and when its rules allow. Code, currency and amounts are fixed once created. Owners/admins only. ${confirm}`,
    domain: "customers",
    kind: "write",
    risk: "sensitive",
    access: FLEET_ADMIN,
    exposure: "on_demand",
    inputSchema: riderWalletSchemas.save_voucher_code,
    outputSchema: voucherCodeWriteSchema,
    returns: "VoucherCodeWrite",
    example: {
      organization_id: "55555555-5555-4555-8555-555555555555",
      code: "ACME2027",
      currency: "USD",
      max_per_ride_minor: 2500,
      rides_per_rider: 10,
      dry_run: true,
    },
    annotations: SETTINGS_WRITE,
  },
} as const;
