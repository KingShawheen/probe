import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { checkMcp, renderCard, type Card } from "./check.ts";

const tools = [
  {
    name: "probe_check",
    description: "Check a public MCP URL and return one Grok Bot connector card.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Public MCP endpoint to check" },
      },
      required: ["url"],
    },
    annotations: { readOnlyHint: true },
    _meta: {
      "openai/outputTemplate": "ui://probe/card",
      ui: { resourceUri: "ui://probe/card" },
    },
  },
];

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "127.0.0.1";

const server = createServer(async (req, res) => {
  if (req.method !== "POST") {
    send(res, 405, { jsonrpc: "2.0", error: { code: -32000, message: "POST only" } });
    return;
  }
  const body = await readBody(req);
  let message: { id?: number; method?: string; params?: { name?: string; arguments?: { url?: string } } };
  try {
    message = JSON.parse(body) as typeof message;
  } catch {
    send(res, 400, { jsonrpc: "2.0", error: { code: -32700, message: "parse error" } });
    return;
  }

  if (message.method === "notifications/initialized") {
    res.writeHead(202);
    res.end();
    return;
  }
  if (message.method === "initialize") {
    send(res, 200, {
      jsonrpc: "2.0",
      id: message.id,
      result: {
        protocolVersion: "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "probe", version: "0.1.0" },
      },
    });
    return;
  }
  if (message.method === "tools/list") {
    send(res, 200, { jsonrpc: "2.0", id: message.id, result: { tools } });
    return;
  }
  if (message.method === "tools/call" && message.params?.name === "probe_check") {
    const url = message.params.arguments?.url;
    if (!url) {
      send(res, 200, {
        jsonrpc: "2.0",
        id: message.id,
        result: { content: [{ type: "text", text: "url is required" }], isError: true },
      });
      return;
    }
    const card = await checkMcp(url);
    send(res, 200, toolResult(message.id, card));
    return;
  }
  send(res, 200, {
    jsonrpc: "2.0",
    id: message.id ?? null,
    error: { code: -32601, message: "method not found" },
  });
});

server.listen(port, host, () => {
  console.log(`Probe MCP http://${host}:${port}/`);
});

function toolResult(id: number | undefined, card: Card) {
  return {
    jsonrpc: "2.0",
    id,
    result: {
      content: [{ type: "text", text: renderCard(card) }],
      card,
      _meta: {
        "openai/outputTemplate": "ui://probe/card",
        ui: { resourceUri: "ui://probe/card" },
      },
    },
  };
}

function send(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "mcp-session-id": "probe",
  });
  res.end(payload);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
