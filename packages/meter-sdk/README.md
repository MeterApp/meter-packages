# @meterapp/meter-sdk

TypeScript types, schemas and a small client for [Meter](https://www.meterapp.co)'s MCP servers. Meter is a taxi meter and fleet platform. Use this package to call a Meter account's tools from your own code: fleets, drivers, trips, bookings, earnings and accounting.

To work from a terminal or an AI agent instead, use the CLI: [`npx @meterapp/meter`](https://www.npmjs.com/package/@meterapp/meter).

## Install

```bash
npm install @meterapp/meter-sdk zod
```

Node.js 20.10 or newer, ES modules only. Types are included. `zod` 4 is the only dependency.

## See what Meter can do (no account needed)

The tool catalog ships in the package. Save this as `tools.mjs` and run `node tools.mjs`:

```js
import { MCP_TOOLS } from "@meterapp/meter-sdk/mcp";

const tools = Object.entries(MCP_TOOLS);
console.log(`${tools.length} tools`);
for (const [name, tool] of tools.slice(0, 5)) {
  console.log(`${name}: ${tool.description.split(". ")[0]}`);
}
```

## Call a tool

Calls need an access token from a Meter account, and see only what that account can see in the Meter apps. Get one with Meter's OAuth sign-in, which any MCP client discovers from the server.

```js
import { MeterMcpClient, MeterMcpError } from "@meterapp/meter-sdk/client";

const meter = new MeterMcpClient({
  url: "https://www.meterapp.co/api/mcp/fleet", // riders: https://www.meterapp.co/api/mcp/rider
  accessToken: process.env.METER_ACCESS_TOKEN,
});

try {
  await meter.initialize();
  const result = await meter.callTool("list_fleets");
  console.log(result.structuredContent);
} catch (error) {
  if (error instanceof MeterMcpError) console.error(error.status, error.message, error.requestId);
  else throw error;
}
```

Most tools that change something take `dry_run: true` first and return a preview with a `proposal_id`. Show the preview to a person, then send the same arguments with that id.

## What is in the package

| Import | Contents |
| --- | --- |
| `@meterapp/meter-sdk/mcp` | The tool catalog (`MCP_TOOLS`), each tool's input schema (`MCP_TOOL_SCHEMAS`) and helpers for tool results |
| `@meterapp/meter-sdk/dto` | zod schemas and TypeScript types for every public object: fleet, member, vehicle, trip, booking, earnings, accounting |
| `@meterapp/meter-sdk/docs` | The meaning, unit, allowed values and role visibility of every field |
| `@meterapp/meter-sdk/client` | `MeterMcpClient`, a fetch-based client with no dependencies of its own |

## Help

Report bugs in [GitHub issues](https://github.com/MeterApp/meter-packages/issues). Report vulnerabilities privately to hello@meterapp.co. MIT licence.
