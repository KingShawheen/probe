# Posts and submission

Shawheen posts these. Probe does not post them.

## X

Post 1

I built Probe, a public Grok Bot connector.

Give it another MCP URL. It returns one card: can it be reached, does tools/list work, is there an inline card, are writes marked, and is there a path that needs no token.

Ordinary linters do not speak Grok Bot's connector rules. This one does.

https://github.com/KingShawheen/probe

Post 2

Builders keep asking whether a connector is actually ready for Grok Bot.

Probe answers that with one card. Public, MIT, no account required to run the check.

Built in Grok Build with Grok 4.7.

https://github.com/KingShawheen/probe

## grok.com/builders

Name: Probe

One line: A public Grok Bot connector that checks another MCP URL and returns one card.

What it does:

Probe is a small open-source MCP server and command-line check. You give it a public MCP URL. It returns one card with five answers a Grok Bot reviewer can read: the server can be reached, tools/list works, an inline card is present, write tools are marked, and a path works with no token.

Who it is for:

Builders who want Grok Bot to call their MCP server and cannot tell, from a generic linter, whether the connector rules are met.

How it uses Grok:

Built in Grok Build with Grok 4.7. Probe is the connector. Grok Bot calls the tool probe_check. The tool returns the card as text and as an inline card.

Run it:

Node 20. npm install. npx tsx src/cli.ts <mcp-url>

Repo: https://github.com/KingShawheen/probe

License: MIT. No account, no private data, no token required to run the check.
