import { mkdir, writeFile } from "node:fs/promises";
import { checkMcp, renderCard } from "../src/check.ts";
import { startFixture } from "../src/fixture.ts";

const fixture = await startFixture("ok");
try {
  const card = await checkMcp(fixture.url);
  await mkdir("demo", { recursive: true });
  await writeFile("demo/card.json", JSON.stringify(card, null, 2) + "\n");
  console.log(renderCard(card));
} finally {
  await fixture.close();
}
