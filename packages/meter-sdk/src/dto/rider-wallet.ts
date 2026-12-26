import * as z from "zod";
import { field, opaqueIdSchema } from "./common.ts";
import { writeResultSchema } from "./settings.ts";

const currency = field(
  z.string().regex(/^[A-Z]{3}$/),
  "ISO 4217 currency code, upper-case.",
);
const minor = (description: string) =>
  field(
    z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    description,
    { unit: "minor currency units" },
  );
const signedMinor = (description: string) =>
  field(
    z
      .number()
      .int()
      .min(-Number.MAX_SAFE_INTEGER)
      .max(Number.MAX_SAFE_INTEGER),
    description,
    { unit: "minor currency units" },
  );
const timestamp = (description: string) =>
  field(z.string().nullable(), description);

// ---------------------------------------------------------------------------
// Savings on one ride

export const rideSavingsLineSchema = z
  .strictObject({
    kind: field(
      z.enum(["voucher", "offer", "credit"]),
      "voucher: an organization pays; offer: a fleet promo; credit: the rider's fleet credit.",
    ),
    id: field(
      opaqueIdSchema.nullable(),
      "voucher_id or offer_id to pick it again in savings; null for credit.",
    ),
    label: field(z.string(), "Line label for the human, e.g. Paid by Acme."),
    amount_minor: minor("What this line takes off the ride."),
  })
  .meta({ description: "One saving on a ride." });

export const rideSavingsSchema = z
  .strictObject({
    currency,
    lines: field(
      z.array(rideSavingsLineSchema),
      "Savings in the order they apply: voucher, offer, credit.",
    ),
    total_savings_minor: minor("Sum of the lines."),
    amount_charged_minor: minor(
      "What the rider pays after savings. On an estimate the card fee, when the fleet passes it on, is recalculated at booking, so the charge can be slightly lower.",
    ),
    offers_available: field(
      z.number().int().nonnegative(),
      "Offers the rider could apply to this ride.",
    ),
    vouchers_available: field(
      z.number().int().nonnegative(),
      "Vouchers that can pay for this ride.",
    ),
    credit_available_minor: minor(
      "Fleet credit the rider holds in this currency, used or not.",
    ),
  })
  .meta({
    id: "RideSavings",
    description:
      "A rider's savings on one ride with a fleet, and what is left to pay.",
  });
export type RideSavings = z.infer<typeof rideSavingsSchema>;

// ---------------------------------------------------------------------------
// Offers and vouchers

export const riderOfferSchema = z
  .strictObject({
    offer_id: field(opaqueIdSchema, "Pass as savings.offer_id to pick it."),
    code: field(
      z.string().nullable(),
      "The promo code, or null for a code-less offer.",
    ),
    label: field(z.string(), "Offer name for the human."),
    source: field(
      z.enum(["code", "first_ride_offer", "referral_reward", "saved"]),
      "How the rider holds it.",
    ),
    discount: field(
      z.strictObject({
        type: field(z.enum(["percentage", "fixed"]), "Discount type."),
        percentage: field(z.number().nullable(), "Percent off, or null."),
        amount_minor: field(
          z.number().int().nullable(),
          "Fixed amount off, or null.",
        ),
        max_minor: field(
          z.number().int().nullable(),
          "Most a percentage takes off one ride, or null.",
        ),
        currency: field(z.string().nullable(), "Currency of the amounts."),
      }),
      "What the offer takes off the fare.",
    ),
    min_fare_minor: field(
      z.number().int().nullable(),
      "Smallest fare it applies to, or null.",
    ),
    new_riders_only: field(z.boolean(), "Only for a first ride with the fleet."),
    uses_left: field(
      z.number().int().nonnegative().nullable(),
      "Rides the rider can still use it on, or null with no limit.",
    ),
    expires_at: timestamp("When it ends, ISO 8601, or null."),
  })
  .meta({ id: "RiderOffer", description: "A fleet offer the rider can use." });

export const riderOfferListSchema = z
  .strictObject({
    items: field(
      z.array(riderOfferSchema),
      "Offers the rider can use with this fleet; one applies per ride.",
    ),
  })
  .meta({ id: "RiderOfferList" });

export const voucherRulesSummarySchema = z
  .strictObject({
    areas: field(
      z.array(
        z.strictObject({
          label: field(z.string().nullable(), "Area name, or null."),
          latitude: field(z.number(), "Center latitude."),
          longitude: field(z.number(), "Center longitude."),
          radius_meters: field(z.number().int(), "Radius.", { unit: "meters" }),
        }),
      ),
      "Pickup or drop-off must be in one of these; empty: anywhere.",
    ),
    area_match: field(
      z.enum(["pickup_or_dropoff", "pickup", "dropoff", "both"]),
      "Which end of the ride must be in an area.",
    ),
    schedule: field(
      z
        .strictObject({
          timezone: field(z.string(), "IANA time zone of the windows."),
          windows: field(
            z.array(
              z.strictObject({
                days: field(
                  z.array(z.number().int().min(0).max(6)),
                  "Days of week, 0 = Sunday.",
                ),
                start: field(z.string(), "Start, HH:MM."),
                end: field(z.string(), "End, HH:MM; before start runs overnight."),
              }),
            ),
            "Weekly windows the pickup time must fall in.",
          ),
        })
        .nullable(),
      "When rides may be taken, or null for any time.",
    ),
  })
  .meta({ description: "Where and when a voucher pays." });

export const riderVoucherSchema = z
  .strictObject({
    voucher_id: field(opaqueIdSchema, "Pass as savings.voucher_id to pick it."),
    organization_name: field(z.string(), "Who pays."),
    rides_left: field(z.number().int().nonnegative(), "Rides it still pays for."),
    max_per_ride_minor: minor("Most it pays on one ride."),
    currency,
    expires_at: timestamp("Valid until, ISO 8601, or null."),
    rules: field(voucherRulesSummarySchema, "Where and when it pays."),
  })
  .meta({ id: "RiderVoucher", description: "An organization voucher." });

export const riderVoucherListSchema = z
  .strictObject({
    items: field(
      z.array(riderVoucherSchema),
      "Vouchers the rider holds with this fleet.",
    ),
  })
  .meta({ id: "RiderVoucherList" });

// ---------------------------------------------------------------------------
// Wallet

export const walletActivitySchema = z
  .strictObject({
    id: field(opaqueIdSchema, "Activity entry id."),
    at: field(z.string(), "When it happened, ISO 8601."),
    type: field(
      z.enum(["issued", "spent", "returned", "refunded", "expired", "adjusted"]),
      "issued: credit or a voucher given; spent: used on a ride; returned: given back after a cancellation; refunded: given back after a refund.",
    ),
    credit_kind: field(
      z.enum(["promo", "credit", "voucher"]),
      "What moved: promo credit, fleet credit or an organization voucher.",
    ),
    amount_minor: field(
      signedMinor("Money moved: positive into the wallet, negative out.").nullable(),
      "Null for a voucher issue (it is rides, not money).",
    ),
    rides: field(
      z.number().int().nullable(),
      "Voucher rides moved (+ given, − used); null for credit.",
    ),
    currency: field(z.string().nullable(), "Currency of amount_minor."),
    booking_id: field(
      opaqueIdSchema.nullable(),
      "The booking it was spent on or returned from, or null.",
    ),
    reason: field(
      z.enum(["manual", "support", "refund", "promo", "referral", "voucher_code"]),
      "Why the credit or voucher was given.",
    ),
  })
  .meta({ description: "One wallet movement." });

export const riderWalletSchema = z
  .strictObject({
    fleet_id: field(opaqueIdSchema, "The fleet this wallet is with."),
    currency: field(
      z.string().nullable(),
      "Currency of the balance; null with no credit.",
    ),
    balance: field(
      z.strictObject({
        promo_minor: minor("Promo credit; spent first."),
        credit_minor: minor("Fleet credit from refunds and support."),
        total_minor: minor("Both together."),
      }),
      "Credit the rider can spend on rides with this fleet.",
    ),
    expiring: field(
      z.array(
        z.strictObject({
          amount_minor: minor("Credit that expires."),
          expires_at: field(z.string(), "When, ISO 8601."),
        }),
      ),
      "Credit expiring within 30 days, soonest first.",
    ),
    use_credit_on_rides: field(
      z.boolean(),
      "True when credit pays for rides automatically (set_wallet_preferences).",
    ),
    offers: field(
      z.array(riderOfferSchema),
      "Offers the rider can use; one applies per ride (the biggest saving unless savings.offer_id picks one).",
    ),
    vouchers: field(
      z.array(riderVoucherSchema),
      "Organization vouchers; a matching one pays first unless savings.voucher_id is null.",
    ),
    activity: field(
      z.array(walletActivitySchema),
      "Recent movements, newest first (at most 20).",
    ),
  })
  .meta({
    id: "RiderWallet",
    description:
      "A rider's savings with one fleet. Credit is given by the fleet (refunds, support, promotions); riders cannot add money.",
  });
export type RiderWallet = z.infer<typeof riderWalletSchema>;

export const riderWalletPreferencesSchema = z
  .strictObject({
    fleet_id: field(opaqueIdSchema, "Fleet id."),
    use_credit_on_rides: field(
      z.boolean(),
      "Credit pays for rides automatically when true.",
    ),
  })
  .meta({ description: "A rider's wallet preferences with one fleet." });
export const riderWalletPreferencesWriteSchema = writeResultSchema(
  "wallet_preferences",
  riderWalletPreferencesSchema,
  "Preview or applied wallet preferences.",
).meta({ id: "RiderWalletPreferencesWrite" });

// ---------------------------------------------------------------------------
// Ride referrals

export const rideReferralTermsSchema = z
  .strictObject({
    discount_percentage: field(
      z.number().positive().max(100),
      "Percent off each reward ride's fare; 100 when the reward is an amount.",
    ),
    amount_off_minor: field(
      z.number().int().positive().nullable(),
      "Amount off each reward ride, in minor units; null for a percentage.",
    ),
    max_discount_minor: minor("Most taken off one ride."),
    currency,
    rides: field(z.number().int().positive(), "Rides each reward covers."),
    expiry_days: field(
      z.number().int().positive(),
      "Days a reward lasts once given.",
    ),
  })
  .meta({
    id: "RideReferralTerms",
    description:
      "The reward both sides get after the friend's first completed ride.",
  });

const referralStatus = field(
  z.enum(["signed_up", "first_ride_completed", "rewarded", "blocked"]),
  "signed_up: code entered; first_ride_completed: reward being issued; rewarded: both got the offer; blocked: no reward.",
);
const referralBlockedReason = field(
  z
    .enum([
      "shared_phone",
      "shared_card",
      "yearly_limit",
      "program_off",
      "not_new_rider",
    ])
    .nullable(),
  "Why a blocked referral earned nothing, or null.",
);

export const rideReferralInviteSchema = z.strictObject({
  status: referralStatus,
  blocked_reason: referralBlockedReason,
  signed_up_at: field(z.string(), "When the friend entered the code."),
  first_ride_at: timestamp("The friend's first completed ride, or null."),
  rewarded_at: timestamp("When both got the reward, or null."),
  reward_offer_id: field(
    opaqueIdSchema.nullable(),
    "Your reward offer (in get_wallet offers), or null.",
  ),
});

export const rideReferralSchema = z
  .strictObject({
    fleet_id: field(opaqueIdSchema, "The fleet."),
    program_on: field(
      z.boolean(),
      "False: the fleet runs no referral program; codes earn nothing.",
    ),
    code: field(z.string(), "Your code; friends enter it with redeem_code."),
    link: field(z.string(), "Link to share; it carries ?referral=<code>."),
    terms: field(rideReferralTermsSchema, "What each side gets."),
    rewards_this_year: field(
      z.number().int().nonnegative(),
      "Rewards you earned in the last 365 days.",
    ),
    yearly_reward_limit: field(
      z.number().int().positive(),
      "Most rewards you can earn in 365 days.",
    ),
    invites: field(
      z.array(rideReferralInviteSchema),
      "Friends who entered your code, newest first (up to 50).",
    ),
    referred_by: field(
      rideReferralInviteSchema.nullable(),
      "Your own referral to this fleet, or null.",
    ),
  })
  .meta({
    id: "RideReferral",
    description:
      "Your referral code with one fleet: share it; after a friend new to the fleet finishes a first ride, you both get an offer.",
  });

export const codeRedemptionSchema = z
  .strictObject({
    kind: field(
      z.enum(["offer", "voucher", "referral"]),
      "offer: saved to the wallet and applied when it is the best saving; voucher: pays first on matching rides; referral: a friend's code, both get an offer after your first ride.",
    ),
    code: field(z.string(), "The code as entered, normalized."),
    offer: field(riderOfferSchema.nullable(), "The saved offer, or null."),
    voucher: field(riderVoucherSchema.nullable(), "The voucher, or null."),
    referral: field(
      rideReferralTermsSchema.nullable(),
      "For a referral code: the reward after your first completed ride, or null.",
    ),
  })
  .meta({ description: "What a redeemed code added to the wallet." });
export const codeRedemptionWriteSchema = writeResultSchema(
  "redemption",
  codeRedemptionSchema,
  "Preview or applied code redemption.",
).meta({ id: "CodeRedemptionWrite" });

// ---------------------------------------------------------------------------
// Fleet side: credit, refunds as credit, organizations and voucher codes

export const riderCreditGrantSchema = z
  .strictObject({
    grant_id: field(opaqueIdSchema.nullable(), "Grant id; null in a preview."),
    rider_id: field(opaqueIdSchema, "The rider credited."),
    kind: field(z.enum(["credit", "promo"]), "promo credit is spent first."),
    reason: field(
      z.enum(["manual", "support", "promo", "refund"]),
      "Why it was given.",
    ),
    amount_minor: minor("Credit given."),
    currency,
    expires_at: timestamp("When it expires, or null."),
    booking_id: field(
      opaqueIdSchema.nullable(),
      "The booking refunded as credit, or null.",
    ),
    refundable_left_minor: field(
      z.number().int().nonnegative().nullable(),
      "For a refund: what of the ride can still be refunded as credit.",
    ),
  })
  .meta({ description: "Credit a fleet gave a rider." });
export const riderCreditGrantWriteSchema = writeResultSchema(
  "credit_grant",
  riderCreditGrantSchema,
  "Preview or applied rider credit.",
).meta({ id: "RiderCreditGrantWrite" });

export const voucherCodeSchema = z
  .strictObject({
    voucher_code_id: field(opaqueIdSchema.nullable(), "Id; null in a preview."),
    organization_id: field(opaqueIdSchema, "Organization that pays."),
    code: field(z.string(), "The code riders enter in redeem_code."),
    currency,
    max_per_ride_minor: minor("Most the organization pays on one ride."),
    rides_per_rider: field(z.number().int().positive(), "Rides each rider gets."),
    max_riders: field(
      z.number().int().positive().nullable(),
      "How many riders may redeem it, or null for any.",
    ),
    riders_redeemed: field(z.number().int().nonnegative(), "Riders so far."),
    valid_until: timestamp("Last moment it can be redeemed or used, or null."),
    status: field(z.enum(["active", "revoked"]), "revoked stops new redemptions."),
    rules: field(voucherRulesSummarySchema, "Where and when it pays."),
  })
  .meta({ id: "VoucherCode", description: "An organization's voucher code." });
export const voucherCodeWriteSchema = writeResultSchema(
  "voucher_code",
  voucherCodeSchema,
  "Preview or applied voucher code.",
).meta({ id: "VoucherCodeWrite" });

export const voucherOrganizationSchema = z
  .strictObject({
    organization_id: field(opaqueIdSchema.nullable(), "Id; null in a preview."),
    name: field(z.string(), "Organization name riders see."),
    billing_email: field(z.string().nullable(), "Where the fleet bills, or null."),
    may_issue_vouchers: field(
      z.boolean(),
      "False stops new redemptions and stops its vouchers paying.",
    ),
    status: field(z.enum(["active", "archived"]), "archived hides it."),
    codes: field(z.array(voucherCodeSchema), "Its voucher codes."),
    billing: field(
      z.array(
        z.strictObject({
          month: field(z.string(), "Billing month, YYYY-MM."),
          currency,
          rides: field(z.number().int().nonnegative(), "Voucher rides."),
          amount_minor: signedMinor(
            "What the organization owes for them, net of cancellations and refunds.",
          ),
        }),
      ),
      "What to bill, newest month first (12 months).",
    ),
  })
  .meta({
    id: "VoucherOrganization",
    description: "A business customer that pays for riders' rides with vouchers.",
  });
export const voucherOrganizationListSchema = z
  .strictObject({ items: field(z.array(voucherOrganizationSchema), "Organizations.") })
  .meta({ id: "VoucherOrganizationList" });
export const voucherOrganizationWriteSchema = writeResultSchema(
  "organization",
  voucherOrganizationSchema,
  "Preview or applied organization.",
).meta({ id: "VoucherOrganizationWrite" });

export const rideReferralSettingsSchema = z
  .strictObject({
    enabled: field(z.boolean(), "Whether riders earn referral rewards."),
    currency,
    reward_type: field(
      z.enum(["fixed", "percentage"]),
      "fixed: reward_max_discount_minor off each reward ride. percentage: reward_discount_percentage off, up to that amount.",
    ),
    reward_driver_share_percentage: field(
      z.number().min(0).max(100),
      "Percent of each discount the ride's driver pays; the fleet pays the rest.",
    ),
    reward_discount_percentage: field(
      z.number().positive().max(100),
      "Percent off each reward ride; 100 when fixed.",
    ),
    reward_max_discount_minor: minor(
      "The amount off one reward ride when fixed, else the most taken off.",
    ),
    reward_rides: field(
      z.number().int().positive(),
      "Rides each reward covers.",
    ),
    reward_expiry_days: field(
      z.number().int().positive(),
      "Days a reward lasts.",
    ),
    yearly_reward_limit: field(
      z.number().int().positive(),
      "Most rewards one referrer earns in 365 days.",
    ),
  })
  .meta({
    id: "RideReferralSettings",
    description:
      "A fleet's ride referral program. On for every fleet unless it opts out.",
  });
export const rideReferralSettingsWriteSchema = writeResultSchema(
  "referral_settings",
  rideReferralSettingsSchema,
  "Preview or applied referral settings.",
).meta({ id: "RideReferralSettingsWrite" });
