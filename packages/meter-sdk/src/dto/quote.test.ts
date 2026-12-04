import { expect, it } from "vitest";
import { quoteWriteSchema } from "./quote.ts";

const preview = {
  status: "preview",
  applied: false,
  dry_run: true,
  changes: [],
  quote: null,
};

it("accepts creation previews before a stored quote exists", () => {
  expect(quoteWriteSchema.parse(preview).quote).toBeNull();
});

it("requires stored quote facts after application", () => {
  expect(
    quoteWriteSchema.safeParse({
      ...preview,
      status: "applied",
      applied: true,
      dry_run: false,
    }).success,
  ).toBe(false);
});

it("continues to reject malformed and private quote facts", () => {
  expect(quoteWriteSchema.safeParse({ ...preview, quote: {} }).success).toBe(
    false,
  );
  expect(
    quoteWriteSchema.safeParse({
      ...preview,
      private_delivery_url: "https://example.com",
    }).success,
  ).toBe(false);
});

it("accepts committed creation and pricing results", () => {
  const quote = {
    id: "11111111-1111-4111-8111-111111111111",
    fleet_id: null,
    status: "draft",
    revision: 1,
    currency: "KWD",
    total_unit_amount: 1234,
    custom_price_unit_amount: null,
    pickup_at: "2026-12-04T05:00:00Z",
    expires_at: "2026-12-04T04:45:00Z",
    created_at: "2026-12-04T04:00:00Z",
    updated_at: "2026-12-04T04:00:00Z",
    sent_at: null,
    is_asap: false,
    is_time_booking: false,
  };
  expect(
    quoteWriteSchema.parse({
      ...preview,
      status: "applied",
      applied: true,
      dry_run: false,
      quote,
    }).quote,
  ).toEqual(quote);
  expect(quoteWriteSchema.parse({ ...preview, quote }).quote).toEqual(quote);
  expect(
    quoteWriteSchema.safeParse({
      ...preview,
      quote: { ...quote, private_delivery_url: "https://example.com" },
    }).success,
  ).toBe(false);
});
