# Contributing

Thanks for helping One AI Memory. The project is small on purpose: a Cloudflare Worker (`src/`) and a React interface (`web/`), with tests for everything the server does.

## Add a language

The interface ships in Italian and English. Every text lives in small dictionaries, one pair per area of the app:

| File | What it covers |
|---|---|
| `web/src/i18n/messages/app.*.ts` | Memory, proposals, connections, settings, sign-in |
| `web/src/i18n/messages/setup.*.ts` | The setup wizard |
| `web/src/i18n/messages/connect.*.ts` | "Connect an assistant" and the instructions for each AI app |

To add, say, Spanish (`es`):

1. Copy each `*.en.ts` file to `*.es.ts` and rename the exported constant (`appEn` → `appEs`, and so on).
2. Translate the values. Keep the keys as they are, and keep every `{placeholder}` and the `.one` / `.other` plural pairs.
   Translating only part of a file? Delete the keys you leave out and make the constant's type partial, or the type check fails: the copied type, `Record<keyof typeof appIt, string>`, asks for every key. Write `export const appEs: Partial<Record<keyof typeof appIt, string>> = { … }`, and likewise `Partial<Record<keyof typeof setupIt, string>>` for `setupEs` and `Partial<Record<keyof typeof connectIt, string>>` for `connectEs`.
3. Register the language in `web/src/i18n/index.ts`: add `{ code: "es", name: "Español" }` to `LANGUAGES`, add `"es"` to the `Lang` type, and add `es: { ...appEs, ...setupEs, ...connectEs }` to `DICTIONARIES`.
4. Check it: `npm run typecheck`, then `npm run demo` and switch the language in Settings.
5. Open a pull request.

A text you leave out falls back to English, so a partial translation still works. Product names (Claude, ChatGPT, Codex, GitHub), commands and file names stay as they are.

The server has a few texts of its own (the consent page an assistant opens, error messages, commit subjects) in `src/i18n.ts`, and the starter notes of a new memory in `src/templates.ts`. Those are in Italian and English only for now: adding a language there is welcome too, but not required.

## Develop

```powershell
npm install
```

```powershell
npm run check
```

`check` runs the type checks, every test (server, MCP protocol, web API and setup wizard, all against an in-memory GitHub), the interface build and a dry-run deploy.

```powershell
npm run demo
```

The demo runs the real Worker locally with sample notes and no account: open `http://localhost:8790/login`. Each step of the setup wizard can be previewed at `http://localhost:8790/api/demo/setup/<step>` (`github`, `owner-missing`, `gone`, `wrong`, `failed`, `signin`, `repo`, `all`, `public`, `choose`, `profile`, `connect`); `http://localhost:8790/api/demo/app` goes back to the app.

## Ground rules

- Dependencies are pinned to exact versions published at least two weeks earlier.
- The interface stays calm: flat surfaces, no gradients, no glass, colors only from `web/src/styles/tokens.css` (they come from the design file in `design/`).
- Nothing an assistant writes may run in the page: Markdown never renders raw HTML, and the CSP in `web/public/_headers` stays strict.
- Never store secrets in the memory or in the repository. Rendered PNG mockups are not versioned; the FigCraft and VectorCraft sources go through Git LFS.

Contributions are released under the project's [MIT License](LICENSE).
