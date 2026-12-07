/**
 * Every write previews the saved value it starts from, which is null before a
 * creation, and the server validates that preview against the tool's output
 * schema. One tool at a time required a stored value there and turned its
 * valid preview into an internal error: save_service_zone, create_quote, then
 * save_booking_block.
 */
import { describe, expect, it } from 'vitest';
import type * as z from 'zod';

import { bookingBlockWriteSchema } from '../dto/booking-blocks.ts';
import { fareWriteSchema } from '../dto/fare-write.ts';
import { MCP_TOOL_LIST, MCP_TOOLS } from './tools.ts';

const envelopeKeys = new Set([
  'status',
  'proposal',
  'applied',
  'dry_run',
  'changes'
]);
const preview = {
  status: 'preview',
  applied: false,
  dry_run: true,
  changes: [],
  proposal: null
};
const applied = { ...preview, status: 'applied', applied: true, dry_run: false };
const writes = MCP_TOOL_LIST.filter(
  (tool) => tool.kind === 'write' && tool.outputSchema
);

it('validates the output of every write tool but the dispatcher', () => {
  // run_write_tool dispatches to a concrete write tool and returns its output.
  expect(
    MCP_TOOL_LIST.filter(
      (tool) => tool.kind === 'write' && !tool.outputSchema
    ).map((tool) => tool.name)
  ).toEqual(['run_write_tool']);
});

function resultKeys(schema: z.ZodType | undefined) {
  const shape = (schema as z.ZodObject | undefined)?.shape ?? {};
  return Object.keys(shape).filter((key) => !envelopeKeys.has(key));
}

describe.each(writes.map((tool) => [tool.name, tool] as const))(
  '%s output',
  (_name, tool) => {
    it('returns one result value in the write envelope', () => {
      expect(resultKeys(tool.outputSchema)).toHaveLength(1);
    });

    it('accepts a preview of a value that does not exist yet', () => {
      const [key] = resultKeys(tool.outputSchema);
      expect(
        tool.outputSchema?.safeParse({ ...preview, [key!]: null }).error
      ).toBeUndefined();
    });
  }
);

describe('save_booking_block output', () => {
  const schema = bookingBlockWriteSchema;

  it('is the catalog output schema', () => {
    expect(MCP_TOOLS.save_booking_block.outputSchema).toBe(schema);
  });
  const block = {
    id: '44444444-4444-4444-8444-444444444444',
    starts_at: '2026-12-07T04:48:21.357Z',
    ends_at: null,
    all_day: false,
    timezone: 'America/Chicago',
    note: null
  };

  it('requires the stored block after application', () => {
    expect(schema.safeParse({ ...applied, block: null }).success).toBe(false);
    expect(schema.parse({ ...applied, block }).block).toEqual(block);
  });

  it('keeps validating the block an edit starts from', () => {
    expect(schema.parse({ ...preview, block }).block).toEqual(block);
    expect(
      schema.safeParse({ ...preview, block: { ...block, private: true } })
        .success
    ).toBe(false);
  });
});

it('keeps a null stored result where the write deletes it', () => {
  expect(MCP_TOOLS.delete_fare.outputSchema).toBe(fareWriteSchema);
  expect(fareWriteSchema.safeParse({ ...applied, fare: null }).success).toBe(
    true
  );
});
