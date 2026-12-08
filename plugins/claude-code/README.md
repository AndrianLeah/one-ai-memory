# One AI Memory for Claude Code

A plugin that makes Claude Code use your [One AI Memory](https://github.com/AndrianLeah/one-ai-memory) without being asked:

- **When a session starts**, Claude reads the memory first: your rules, and the project of the folder you're in when the memory has one by that name.
- **When the conversation gets compacted**, the summary keeps the memory's rules, and Claude reads them again if they're gone.
- **After a commit**, if Claude saved nothing to the memory since, it stops once to save where the project stands, the next steps, decisions and lessons, or to say there's nothing worth keeping. At most once every half hour.

It adds only these reminders: it has no server of its own and calls no model. Claude Code uses the connection to One AI Memory it already has, so connect it first (Connections → Connect an assistant → Claude Code, or Claude on the same account). It needs Node.js 18 or newer.

## Install

```sh
claude plugin marketplace add AndrianLeah/one-ai-memory
claude plugin install one-ai-memory@one-ai-memory
```

Or inside Claude Code: `/plugin marketplace add AndrianLeah/one-ai-memory`, then `/plugin install one-ai-memory@one-ai-memory`.

With the plugin, the line "At the start of every conversation, call the memory_context tool…" in your `CLAUDE.md` is no longer needed.

## Remove

```sh
claude plugin uninstall one-ai-memory@one-ai-memory
```
