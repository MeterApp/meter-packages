# Contributing

```sh
pnpm install --frozen-lockfile
pnpm check
```

- Relative imports inside `src/` use explicit `.ts` extensions. The build rewrites them to `.js` in `dist/`, and `scripts/postbuild.mjs` does the same for the declaration files.
- Use only erasable TypeScript syntax: no enums, namespaces or constructor parameter properties. Node's built-in type stripping loads the source directly.
- To add a tool, add its input schema to `MCP_TOOL_SCHEMAS` and its definition to `MCP_TOOLS`. The description is at least 120 characters and says when to use the tool, when not to, which roles may call it and what it returns.
- A new object gets a strict schema in `packages/meter-sdk/src/dto/`, documented with `field(...)` and registered in `DTO_SCHEMAS`.
