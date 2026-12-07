# Probe

Probe checks a public MCP URL and returns one card for Grok Bot.

The card answers five questions:

- Can it be reached?
- Does `tools/list` work?
- Is there an inline card?
- Are writes marked?
- Is there a path that needs no token?

## Try it

You need Node 20 or newer.

```bash
npm install
npx tsx src/cli.ts http://127.0.0.1:8787/
```

That command prints one card. `pass` or `fail` is on each line. Exit code `0` means every check passed.

To check a server on your own machine, start one first:

```bash
npm run fixture
```

Copy the URL it prints, then run the check command against that URL.

## Read the card

| Line | Pass means |
| --- | --- |
| reachable | The URL answered an HTTP `initialize` request |
| tools_list | `tools/list` returned a `tools` array |
| inline_card | A tool exposes `_meta["openai/outputTemplate"]`, `_meta.ui.resourceUri`, a `ui://` resource, or a `card` / `inlineCard` / `xai/card` field |
| writes_marked | Write-like tools set `readOnlyHint: false`, `destructiveHint`, or `openWorldHint`. Read-only tools set `readOnlyHint: true` |
| no_token | `initialize` and `tools/list` succeed with no `Authorization` header |

## Use it from Grok Bot

Probe is itself a connector. Start it:

```bash
npm start
```

Point Grok Bot at `http://127.0.0.1:8787/`. The tool is `probe_check`. Pass a public MCP URL. The result is the same card, plus an inline card.

## Built with Grok Build

Probe was built in Grok Build with Grok 4.7. It is a Grok Bot connector: `probe_check` speaks MCP and returns the card Grok Bot can show. The sample card in `demo/card.json` is from a real run of this check on the local fixture.

## Demo

Regenerate the sample card:

```bash
npx tsx scripts/demo.ts
```

`demo/card.json` is the card from the fixture that passes all five checks.
