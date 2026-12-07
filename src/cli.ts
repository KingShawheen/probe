#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { checkMcp, renderCard } from "./check.ts";

const url = process.argv[2];
if (!url) {
  console.error("Usage: npx tsx src/cli.ts <mcp-url>");
  process.exit(2);
}

const card = await checkMcp(url);
console.log(renderCard(card));
if (process.env.PROBE_OUT) {
  await writeFile(process.env.PROBE_OUT, JSON.stringify(card, null, 2) + "\n");
}
const failed = card.checks.some((row) => !row.pass);
process.exit(failed ? 1 : 0);
