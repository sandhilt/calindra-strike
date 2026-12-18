---
name: update-calindra-strike-mcp
description: Use after ANY change to the Calindra Strike MCP server (tools/mcp/**, or code it imports from shared/src and server/src such as bot.ts and nav.ts) and before calling the work done. The MCP runs from this working tree, so there is no pin to bump: keep tools, docs and tests in step and reconnect the harness.
---

# Update the Calindra Strike MCP

The MCP runs from this repository, not from a copy outside it. `.mcp.json` (Claude Code and the plugin), `opencode.json` and the README and `docs/play-with-ai.md` commands all start `tools/mcp/launch.ts` from the working tree. Nothing outside the project (no home-manager or dotfiles pin) holds a version of it, so a change is live as soon as the harness restarts the server. Do not add config outside the repository for it; if a harness needs a config file, add it in the project.

## When it applies

Any change that alters what the MCP server does: `tools/mcp/**`, plus files it imports (`shared/src/**`, `server/src/bot.ts`, `server/src/nav.ts`). Docs-only, client-only and server-only changes that the MCP does not import do not need it.

## Steps

1. Update the tool's own `description` (agents read it), `docs/play-with-ai.md` and `.claude/skills/play-calindra-strike/SKILL.md` when a tool or a `get_state` field changes. Copy that skill over its plugin mirror `skills/play-calindra-strike/SKILL.md`; `tools/test/play-skill-copies.test.ts` fails while the two differ.
2. A new input bit in `BTN` or a remappable action needs its tool: `tools/test/mcp-actions-cover.test.ts` fails until it has one.
3. Run `node --run test` and `node --run typecheck`.
4. Check the server starts from the tree: `printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"probe","version":"0"}}}' | node tools/mcp/launch.ts` answers with `serverInfo`.
5. Tell the user to reconnect the MCP (`/mcp` in Claude Code) or restart the harness so it loads the new code.

## Notes

- `.mcp.json` resolves the launcher with `${CLAUDE_PLUGIN_ROOT:-.}`: the plugin root when the repo is installed as a plugin, the project directory when Claude Code reads it as the project config. A bare `${CLAUDE_PLUGIN_ROOT}` stays unexpanded in the project case and the server fails to connect.
- Record the change in `FORK_CHANGES.md` like any other.
