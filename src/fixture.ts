import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

export type FixtureMode = "ok" | "no-card" | "unmarked" | "auth";

export type Fixture = {
  url: string;
  close: () => Promise<void>;
};

export function startFixture(mode: FixtureMode = "ok"): Promise<Fixture> {
  const tools = toolsFor(mode);
  const server = createServer(async (req, res) => {
    if (mode === "auth" && !req.headers.authorization) {
      send(res, 401, {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: "token required" },
      });
      return;
    }
    const body = await readBody(req);
    let message: { id?: number; method?: string };
    try {
      message = JSON.parse(body || "{}") as typeof message;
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
          serverInfo: { name: "probe-fixture", version: "0.1.0" },
        },
      });
      return;
    }
    if (message.method === "tools/list") {
      send(res, 200, { jsonrpc: "2.0", id: message.id, result: { tools } });
      return;
    }
    if (message.method === "tools/call") {
      send(res, 200, {
        jsonrpc: "2.0",
        id: message.id,
        result: {
          content: [{ type: "text", text: "ok" }],
          ...(mode === "ok" ? { card: { title: "fixture" } } : {}),
        },
      });
      return;
    }
    send(res, 200, {
      jsonrpc: "2.0",
      id: message.id ?? null,
      error: { code: -32601, message: "method not found" },
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}/`,
        close: () =>
          new Promise((done, reject) => {
            server.close((error) => (error ? reject(error) : done()));
          }),
      });
    });
  });
}

function toolsFor(mode: FixtureMode) {
  if (mode === "no-card") {
    return [
      {
        name: "lookup",
        description: "Read a public record.",
        annotations: { readOnlyHint: true },
      },
    ];
  }
  if (mode === "unmarked") {
    return [
      {
        name: "save_note",
        description: "Write a note.",
      },
    ];
  }
  return [
    {
      name: "lookup",
      description: "Read a public record.",
      annotations: { readOnlyHint: true },
      _meta: {
        "openai/outputTemplate": "ui://fixture/card",
        ui: { resourceUri: "ui://fixture/card" },
      },
    },
    {
      name: "save_note",
      description: "Write a note.",
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
  ];
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    "content-type": "application/json",
    "mcp-session-id": "fixture",
  });
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

if (process.argv[1]?.endsWith("fixture.ts")) {
  const mode = (process.env.FIXTURE_MODE as FixtureMode | undefined) ?? "ok";
  const fixture = await startFixture(mode);
  console.log(fixture.url);
}
