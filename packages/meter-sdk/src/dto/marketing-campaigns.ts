import * as z from "zod";
import { field } from "./common.ts";
import { writeResultSchema } from "./settings.ts";

export const readyMadeCampaignKindSchema = z.enum([
  "finish_booking",
  "come_back",
  "airport_trip",
  "holiday",
]);
export const campaignAudienceSchema = z.enum([
  "past_riders",
  "lapsed_riders",
  "airport_riders",
]);

const AUDIENCE_DESCRIPTION =
  "past_riders: everyone who finished a booked trip; lapsed_riders: no trip in the last 30 days; airport_riders: took an airport trip.";

export const campaignResultSchema = z
  .strictObject({
    emails: field(
      z.number().int(),
      "Emails sent in the last results_period_days days.",
    ),
    bookings: field(
      z.number().int(),
      "Bookings riders made within 7 days of an email.",
    ),
    fare: field(
      z.number(),
      "Fare from those bookings' completed trips, in the overview's currency_code.",
      { unit: "major currency units" },
    ),
  })
  .meta({ description: "What a campaign's emails brought in." });

export const readyMadeCampaignSchema = z
  .strictObject({
    kind: field(
      readyMadeCampaignKindSchema,
      "finish_booking: one hour after a past rider saw a price on the website and did not book; come_back: 30 days after the last trip; airport_trip: 45 days after the last airport trip; holiday: four days before each big holiday.",
    ),
    enabled: field(z.boolean(), "True while Meter sends it by itself."),
    promo_code_id: field(
      z.string().uuid().nullable(),
      "Promo code added to the email, or null.",
    ),
    subject: field(z.string(), "Subject riders get. Written by Meter."),
    body: field(z.string(), "Message riders get. Written by Meter."),
    riders_due: field(
      z.number().int().nullable(),
      "Riders who would get it now (for holiday: on its send date); null for finish_booking, which waits for a website visit.",
    ),
    next_holiday: field(
      z
        .strictObject({
          name: field(z.string(), "Holiday name."),
          send_date: field(
            z.string(),
            "Calendar date its email goes out in the fleet's time zone, YYYY-MM-DD.",
          ),
        })
        .nullable(),
      "The next holiday email; null for every other kind.",
    ),
    result: field(campaignResultSchema, "Results of this campaign."),
  })
  .meta({
    description: "A campaign Meter writes and sends once it is turned on.",
  });
export type ReadyMadeCampaign = z.infer<typeof readyMadeCampaignSchema>;

export const readyMadeCampaignStateSchema = readyMadeCampaignSchema
  .pick({ kind: true, enabled: true, promo_code_id: true })
  .meta({ description: "Whether a ready-made campaign is on." });
export type ReadyMadeCampaignState = z.infer<
  typeof readyMadeCampaignStateSchema
>;

export const marketingCampaignSchema = z
  .strictObject({
    id: field(z.string().uuid(), "Campaign id."),
    subject: field(z.string(), "Email subject."),
    body: field(z.string(), "Email message."),
    audience: field(campaignAudienceSchema, AUDIENCE_DESCRIPTION),
    send_at: field(z.string(), "When it starts sending, ISO 8601.", {
      unit: "ISO 8601",
    }),
    status: field(
      z.enum(["scheduled", "sending", "sent", "canceled"]),
      "scheduled: can still be canceled; sending: going out now; sent: finished; canceled: never sent.",
    ),
  })
  .meta({ description: "A marketing email the fleet wrote and scheduled." });
export type MarketingCampaign = z.infer<typeof marketingCampaignSchema>;

export const marketingCampaignsSchema = z
  .strictObject({
    mailing_address: field(
      z.string().nullable(),
      "Postal address shown in every campaign email. Null means none is saved: nothing can be turned on or scheduled until the owner saves one on the Campaigns page.",
    ),
    language: field(
      z.string(),
      "Language code the ready-made emails and drafts are written in.",
    ),
    time_zone: field(
      z.string(),
      "The fleet's IANA time zone; ready-made emails go out 9:00 to 19:00 there.",
    ),
    currency_code: field(z.string(), "ISO 4217 currency of every fare."),
    results_period_days: field(
      z.number().int(),
      "Days every result covers, ending now.",
    ),
    total: field(campaignResultSchema, "Results of all campaigns together."),
    audiences: field(
      z.strictObject({
        past_riders: field(
          z.number().int(),
          "Everyone who finished a booked trip.",
        ),
        lapsed_riders: field(
          z.number().int(),
          "No trip in the last 30 days.",
        ),
        airport_riders: field(z.number().int(), "Took an airport trip."),
      }),
      "Riders the fleet can email now, by audience. Riders without an email address or who opted out are left out.",
    ),
    ready_made: field(
      z.array(readyMadeCampaignSchema),
      "Campaigns Meter wrote; each is off until turned on.",
    ),
    own: field(
      z.array(
        marketingCampaignSchema.extend({
          result: field(campaignResultSchema, "Results of this campaign."),
        }),
      ),
      "The fleet's own campaigns, newest first, at most 50.",
    ),
    promo_codes: field(
      z.array(
        z.strictObject({
          id: field(z.string().uuid(), "Promo code id."),
          code: field(z.string(), "The code riders enter."),
        }),
      ),
      "Codes past riders can use now, so a campaign may carry them.",
    ),
  })
  .meta({
    description:
      "The fleet's marketing campaigns: settings, ready-made campaigns, its own campaigns and what they brought in.",
  });
export type MarketingCampaigns = z.infer<typeof marketingCampaignsSchema>;

export const marketingCampaignDraftSchema = z
  .strictObject({
    subject: field(z.string(), "Suggested subject."),
    body: field(z.string(), "Suggested message."),
    audience: field(campaignAudienceSchema, AUDIENCE_DESCRIPTION),
  })
  .meta({
    description:
      "A suggested marketing email. Nothing is saved or sent; the fleet checks dates, places and offers before scheduling it.",
  });

export const readyMadeCampaignWriteSchema = writeResultSchema(
  "campaign",
  readyMadeCampaignStateSchema
    .nullable()
    .describe("The campaign's saved state."),
  "Result of set_ready_made_campaign: the exact email riders get and the saved state.",
);

export const marketingCampaignWriteSchema = writeResultSchema(
  "campaign",
  marketingCampaignSchema
    .nullable()
    .describe("Saved campaign, or null on a schedule preview."),
  "Result of scheduling or canceling a marketing campaign.",
);
