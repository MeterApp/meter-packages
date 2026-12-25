import * as z from "zod";
import {
  campaignAudienceSchema,
  marketingCampaignDraftSchema,
  marketingCampaignsSchema,
  marketingCampaignWriteSchema,
  readyMadeCampaignKindSchema,
  readyMadeCampaignWriteSchema,
} from "../../dto/marketing-campaigns.ts";
import {
  dryRunSchema,
  fleetIdSchema,
  proposalIdSchema,
  READ_ONLY,
  SETTINGS_WRITE,
} from "./shared.ts";

const writeFields = {
  fleet_id: fleetIdSchema,
  dry_run: dryRunSchema,
  proposal_id: proposalIdSchema,
};
const promoCodeId = z
  .string()
  .uuid()
  .nullable()
  .default(null)
  .describe(
    "Promo code to add, from promo_codes in get_marketing_campaigns; null for none.",
  );

export const marketingCampaignSchemas = {
  get_marketing_campaigns: z.strictObject({ fleet_id: fleetIdSchema }),
  draft_marketing_campaign: z.strictObject({
    fleet_id: fleetIdSchema,
    description: z
      .string()
      .trim()
      .min(5)
      .max(600)
      .describe(
        'What the email is about, with every fact it should state, e.g. "Concert at the arena on Friday. Tell people to book their ride home early."',
      ),
  }),
  set_ready_made_campaign: z.strictObject({
    ...writeFields,
    kind: readyMadeCampaignKindSchema.describe(
      "Ready-made campaign from get_marketing_campaigns.",
    ),
    enabled: z.boolean().describe("true turns it on; false turns it off."),
    promo_code_id: promoCodeId,
  }),
  schedule_marketing_campaign: z.strictObject({
    ...writeFields,
    subject: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .describe("Email subject, no links."),
    body: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      .describe(
        "Email message, exactly as riders get it. No links: a button to the booking page is added below it.",
      ),
    audience: campaignAudienceSchema.describe(
      "Who gets it. past_riders: everyone who finished a booked trip; lapsed_riders: no trip in the last 30 days; airport_riders: took an airport trip.",
    ),
    promo_code_id: promoCodeId,
    send_at: z.iso
      .datetime({ offset: true })
      .nullable()
      .default(null)
      .describe(
        'When to send, ISO 8601 with offset, within the next year, e.g. "2027-02-05T10:00:00-05:00". Null sends within ten minutes of confirmation.',
      ),
  }),
  cancel_marketing_campaign: z.strictObject({
    ...writeFields,
    campaign_id: z
      .string()
      .uuid()
      .describe("A scheduled campaign from own in get_marketing_campaigns."),
  }),
} as const;

const access = {
  personas: ["fleet_admin", "fleet_owner"],
  requiresOperationalFleet: true,
} as const;
const confirm =
  "Preview with dry_run: true, show the human every change including the full email, then confirm the saved proposal with identical arguments.";

export const marketingCampaignTools = {
  get_marketing_campaigns: {
    name: "get_marketing_campaigns",
    title: "Read marketing campaigns",
    description:
      "Read the fleet's marketing emails to past riders: the ready-made campaigns and whether each is on, the fleet's own campaigns, how many riders each audience reaches, and the emails, bookings and fare of the last 90 days. Owners and admins of an operational fleet. Chain set_ready_made_campaign, draft_marketing_campaign, schedule_marketing_campaign or cancel_marketing_campaign.",
    domain: "customers",
    kind: "read",
    risk: "none",
    access,
    exposure: "on_demand",
    inputSchema: marketingCampaignSchemas.get_marketing_campaigns,
    outputSchema: marketingCampaignsSchema,
    returns: "MarketingCampaigns",
    example: {},
    annotations: READ_ONLY,
  },
  draft_marketing_campaign: {
    name: "draft_marketing_campaign",
    title: "Draft a marketing campaign",
    description:
      "Write a suggested subject, message and audience for a marketing email to the fleet's past riders from a short description. Saves and sends nothing. Show the draft to the human, who checks dates, places and offers, then pass the agreed text to schedule_marketing_campaign. Owners and admins of an operational fleet.",
    domain: "customers",
    kind: "read",
    risk: "none",
    access,
    exposure: "on_demand",
    inputSchema: marketingCampaignSchemas.draft_marketing_campaign,
    outputSchema: marketingCampaignDraftSchema,
    returns: "MarketingCampaignDraft",
    example: {
      description:
        "Concert at the arena on Friday. Tell people to book their ride home early.",
    },
    annotations: { ...READ_ONLY, idempotentHint: false },
  },
  set_ready_made_campaign: {
    name: "set_ready_made_campaign",
    title: "Turn a ready-made campaign on or off",
    description: `Turn one of the fleet's ready-made marketing emails on or off, or change its promo code. On means Meter keeps emailing riders as they become due, until it is turned off. Needs a saved postal address. Sends real email to customers. Owners and admins of an operational fleet. ${confirm}`,
    domain: "customers",
    kind: "write",
    risk: "standard",
    // Every change that sends email lists the email itself; turning off does not.
    escalate: { sensitive: ["email.*"] },
    access,
    exposure: "on_demand",
    inputSchema: marketingCampaignSchemas.set_ready_made_campaign,
    outputSchema: readyMadeCampaignWriteSchema,
    returns: "ReadyMadeCampaignWrite",
    example: { kind: "come_back", enabled: true, dry_run: true },
    annotations: { ...SETTINGS_WRITE, openWorldHint: true },
  },
  schedule_marketing_campaign: {
    name: "schedule_marketing_campaign",
    title: "Schedule a marketing campaign",
    description: `Send a marketing email the fleet wrote to its own past riders, now or at a set time. Riders who opted out are left out, and an unsubscribe link and a booking button are added. Needs a saved postal address; links are refused. Sends real email to customers. Owners and admins of an operational fleet. ${confirm}`,
    domain: "customers",
    kind: "write",
    risk: "sensitive",
    access,
    exposure: "on_demand",
    inputSchema: marketingCampaignSchemas.schedule_marketing_campaign,
    outputSchema: marketingCampaignWriteSchema,
    returns: "MarketingCampaignWrite",
    example: {
      subject: "Concert night",
      body: "The arena is full on Friday. Book your ride home early.",
      audience: "past_riders",
      dry_run: true,
    },
    annotations: {
      ...SETTINGS_WRITE,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  cancel_marketing_campaign: {
    name: "cancel_marketing_campaign",
    title: "Cancel a scheduled marketing campaign",
    description: `Cancel one of the fleet's own scheduled marketing emails before it starts sending. A campaign that is already sending or sent cannot be stopped, and a canceled one cannot be restored; schedule it again instead. Owners and admins of an operational fleet. ${confirm}`,
    domain: "customers",
    kind: "write",
    risk: "standard",
    access,
    exposure: "on_demand",
    inputSchema: marketingCampaignSchemas.cancel_marketing_campaign,
    outputSchema: marketingCampaignWriteSchema,
    returns: "MarketingCampaignWrite",
    example: {
      campaign_id: "44444444-4444-4444-8444-444444444444",
      dry_run: true,
    },
    annotations: { ...SETTINGS_WRITE, destructiveHint: true },
  },
} as const;
