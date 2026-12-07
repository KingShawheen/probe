import assert from "node:assert/strict";
import test from "node:test";
import { checkMcp, findCard, writesMarked } from "../src/check.ts";
import { startFixture } from "../src/fixture.ts";

test("finds an openai output template", () => {
  const field = findCard({
    _meta: { "openai/outputTemplate": "ui://probe/card" },
  });
  assert.equal(field, "_meta[openai/outputTemplate]");
});

test("flags an unmarked write", () => {
  const row = writesMarked([{ name: "save_note", description: "Write a note." }]);
  assert.equal(row.pass, false);
});

test("passes a marked write and a read-only tool", () => {
  const row = writesMarked([
    { name: "lookup", description: "Read a record.", annotations: { readOnlyHint: true } },
    { name: "save_note", description: "Write a note.", annotations: { readOnlyHint: false } },
  ]);
  assert.equal(row.pass, true);
});

test("a good fixture passes all five checks", async () => {
  const fixture = await startFixture("ok");
  try {
    const card = await checkMcp(fixture.url, 2000);
    assert.deepEqual(
      card.checks.map((row) => row.pass),
      [true, true, true, true, true],
    );
  } finally {
    await fixture.close();
  }
});

test("missing card fails only the inline card check", async () => {
  const fixture = await startFixture("no-card");
  try {
    const card = await checkMcp(fixture.url, 2000);
    const byName = Object.fromEntries(card.checks.map((row) => [row.name, row.pass]));
    assert.equal(byName.reachable, true);
    assert.equal(byName.tools_list, true);
    assert.equal(byName.inline_card, false);
    assert.equal(byName.writes_marked, true);
    assert.equal(byName.no_token, true);
  } finally {
    await fixture.close();
  }
});

test("unmarked write fails writes_marked", async () => {
  const fixture = await startFixture("unmarked");
  try {
    const card = await checkMcp(fixture.url, 2000);
    const row = card.checks.find((item) => item.name === "writes_marked");
    assert.equal(row?.pass, false);
  } finally {
    await fixture.close();
  }
});

test("auth wall fails the no-token path and still counts as reachable", async () => {
  const fixture = await startFixture("auth");
  try {
    const card = await checkMcp(fixture.url, 2000);
    const byName = Object.fromEntries(card.checks.map((row) => [row.name, row.pass]));
    assert.equal(byName.reachable, true);
    assert.equal(byName.tools_list, false);
    assert.equal(byName.no_token, false);
  } finally {
    await fixture.close();
  }
});

test("a closed port is not reachable", async () => {
  const card = await checkMcp("http://127.0.0.1:1/", 500);
  const row = card.checks.find((item) => item.name === "reachable");
  assert.equal(row?.pass, false);
});
