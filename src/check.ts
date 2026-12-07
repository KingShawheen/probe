export type CheckName =
  | "reachable"
  | "tools_list"
  | "inline_card"
  | "writes_marked"
  | "no_token";

export type CheckRow = {
  name: CheckName;
  pass: boolean;
  detail: string;
};

export type Card = {
  url: string;
  checks: CheckRow[];
  checkedAt: string;
};

type Tool = {
  name?: string;
  description?: string;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    openWorldHint?: boolean;
  };
  [key: string]: unknown;
};

const WRITE_RE = /\b(create|update|delete|send|post|write|remove|pay)\b/i;
const CARD_KEYS = ["card", "inlineCard", "xai/card"];

export function renderCard(card: Card): string {
  const lines = [`Probe ${card.url}`, ""];
  for (const row of card.checks) {
    lines.push(`${row.pass ? "pass" : "fail"}  ${row.name}  ${row.detail}`);
  }
  return lines.join("\n");
}

export async function checkMcp(url: string, timeoutMs = 8000): Promise<Card> {
  const authed = await session(url, {}, timeoutMs);
  const open = await session(url, {}, timeoutMs);

  const checks: CheckRow[] = [
    authed.reachable,
    authed.toolsList,
    authed.inlineCard,
    authed.writesMarked,
    {
      name: "no_token",
      pass: open.reachable.pass && open.toolsList.pass,
      detail:
        open.reachable.pass && open.toolsList.pass
          ? "initialize and tools/list succeeded with no Authorization header"
          : open.reachable.detail.startsWith("HTTP")
            ? "no-token initialize or tools/list failed"
            : open.reachable.detail,
    },
  ];

  return { url, checks, checkedAt: new Date().toISOString() };
}

type SessionResult = {
  reachable: CheckRow;
  toolsList: CheckRow;
  inlineCard: CheckRow;
  writesMarked: CheckRow;
};

async function session(
  url: string,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<SessionResult> {
  const init = await postRpc(
    url,
    {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "probe", version: "0.1.0" },
      },
    },
    headers,
    timeoutMs,
  );

  if (!init.ok) {
    const detail = init.detail;
    return {
      reachable: { name: "reachable", pass: false, detail },
      toolsList: { name: "tools_list", pass: false, detail: "not reached" },
      inlineCard: { name: "inline_card", pass: false, detail: "not reached" },
      writesMarked: { name: "writes_marked", pass: false, detail: "not reached" },
    };
  }

  const sessionHeaders = { ...headers };
  if (init.sessionId) sessionHeaders["mcp-session-id"] = init.sessionId;

  await postRpc(
    url,
    { jsonrpc: "2.0", method: "notifications/initialized" },
    sessionHeaders,
    timeoutMs,
  );

  const listed = await postRpc(
    url,
    { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
    sessionHeaders,
    timeoutMs,
  );

  const tools = readTools(listed.json);
  const toolsList: CheckRow = tools
    ? { name: "tools_list", pass: true, detail: `${tools.length} tool(s)` }
    : {
        name: "tools_list",
        pass: false,
        detail: listed.ok ? "tools/list result has no tools array" : listed.detail,
      };

  let cardField = tools ? findCard(tools) : null;
  if (!cardField && tools && tools.length > 0) {
    const readTool = tools.find((tool) => !isWriteLike(tool)) ?? tools[0];
    if (readTool?.name) {
      const called = await postRpc(
        url,
        {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: readTool.name, arguments: {} },
        },
        sessionHeaders,
        timeoutMs,
      );
      cardField = findCard(called.json);
    }
  }

  return {
    reachable: { name: "reachable", pass: true, detail: `HTTP ${init.status}` },
    toolsList,
    inlineCard: cardField
      ? { name: "inline_card", pass: true, detail: cardField }
      : { name: "inline_card", pass: false, detail: "no inline card field" },
    writesMarked: tools
      ? writesMarked(tools)
      : { name: "writes_marked", pass: false, detail: "no tools" },
  };
}

export function writesMarked(tools: Tool[]): CheckRow {
  const writeLike = tools.filter(isWriteLike);
  if (writeLike.length === 0) {
    const unmarked = tools.filter((tool) => tool.annotations?.readOnlyHint !== true);
    if (unmarked.length > 0) {
      return {
        name: "writes_marked",
        pass: false,
        detail: `read-only tools missing readOnlyHint: ${names(unmarked)}`,
      };
    }
    return { name: "writes_marked", pass: true, detail: "no writes" };
  }

  const unmarkedWrites = writeLike.filter((tool) => !writeAnnotated(tool));
  if (unmarkedWrites.length > 0) {
    return {
      name: "writes_marked",
      pass: false,
      detail: `write tools missing annotations: ${names(unmarkedWrites)}`,
    };
  }

  const unmarkedReads = tools.filter(
    (tool) => !isWriteLike(tool) && tool.annotations?.readOnlyHint !== true,
  );
  if (unmarkedReads.length > 0) {
    return {
      name: "writes_marked",
      pass: false,
      detail: `read-only tools missing readOnlyHint: ${names(unmarkedReads)}`,
    };
  }

  return {
    name: "writes_marked",
    pass: true,
    detail: `${writeLike.length} write tool(s) marked`,
  };
}

function writeAnnotated(tool: Tool): boolean {
  const annotations = tool.annotations;
  if (!annotations) return false;
  return (
    annotations.readOnlyHint === false ||
    annotations.destructiveHint === true ||
    annotations.openWorldHint === true
  );
}

function isWriteLike(tool: Tool): boolean {
  return WRITE_RE.test(tool.name ?? "") || WRITE_RE.test(tool.description ?? "");
}

function names(tools: Tool[]): string {
  return tools.map((tool) => tool.name ?? "(unnamed)").join(", ");
}

export function findCard(value: unknown, path = ""): string | null {
  if (!value || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findCard(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }

  const obj = value as Record<string, unknown>;
  const meta = obj._meta;
  if (meta && typeof meta === "object") {
    const record = meta as Record<string, unknown>;
    if (typeof record["openai/outputTemplate"] === "string") {
      return "_meta[openai/outputTemplate]";
    }
    const ui = record.ui;
    if (ui && typeof ui === "object" && typeof (ui as Record<string, unknown>).resourceUri === "string") {
      return "_meta.ui.resourceUri";
    }
  }

  for (const key of CARD_KEYS) {
    if (obj[key] != null) return path ? `${path}.${key}` : key;
  }

  for (const [key, child] of Object.entries(obj)) {
    if (typeof child === "string" && child.startsWith("ui://")) {
      return path ? `${path}.${key}` : key;
    }
    const hit = findCard(child, path ? `${path}.${key}` : key);
    if (hit) return hit;
  }
  return null;
}

function readTools(json: unknown): Tool[] | null {
  if (!json || typeof json !== "object") return null;
  const result = (json as { result?: unknown }).result;
  if (!result || typeof result !== "object") return null;
  const tools = (result as { tools?: unknown }).tools;
  if (!Array.isArray(tools)) return null;
  return tools as Tool[];
}

type RpcOutcome = {
  ok: boolean;
  status: number;
  json: unknown | null;
  sessionId: string | null;
  detail: string;
};

async function postRpc(
  url: string,
  body: unknown,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<RpcOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...headers,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    return {
      ok: response.status > 0,
      status: response.status,
      json: parseBody(text),
      sessionId: response.headers.get("mcp-session-id"),
      detail: `HTTP ${response.status}`,
    };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return {
      ok: false,
      status: 0,
      json: null,
      sessionId: null,
      detail: aborted ? "timeout" : "connection failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

function parseBody(text: string): unknown | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  const dataLines = trimmed.split(/\r?\n/).filter((line) => line.startsWith("data:"));
  for (let i = dataLines.length - 1; i >= 0; i--) {
    const payload = dataLines[i].slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    try {
      return JSON.parse(payload);
    } catch {
      continue;
    }
  }
  return null;
}
