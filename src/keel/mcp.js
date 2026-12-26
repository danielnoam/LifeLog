// keel: an MCP server's protocol half, for Node and Workers (never the
// page). MCP is JSON-RPC 2.0, and the few methods below are all a server of
// tools and a few readable files needs, so no SDK. The app gives the tools
// and runs them.
//
//   const mcp = require("../src/keel/mcp.js");
//   const s = mcp.create({
//     name: "lifelog", title: "LifeLog", version, instructions,
//     tools,        [{ name, description, inputSchema, annotations }]
//     call,         async (name, args) => a tools/call result ({ content, isError });
//                   mcp.text() and mcp.refused() make one
//     resources,    [{ uri, name, mimeType, description, read() }], optional
//     onClient,     (name) => {}: who connected, optional
//   });
//   await s.handle(msg)   the reply to one message, or null for none
//   mcp.stdio(s)          serves it over stdin and stdout, a message per line.
//                         stdout is the protocol's alone: log to stderr
//
// An error thrown with a `code` goes out as that JSON-RPC error.
(function () {
  const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
  const error = (code, message) => Object.assign(new Error(message), { code });
  const text = (t) => ({ content: [{ type: "text", text: t }], isError: false });
  const refused = (e) => ({ content: [{ type: "text", text: (e && e.message) || String(e) }], isError: true });

  function create({ name, title, version, instructions, tools, call, resources = [], onClient }) {
    async function answer(method, params) {
      if (method === "initialize") {
        if (onClient) onClient(params.clientInfo && params.clientInfo.name);
        return {
          protocolVersion: PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOLS[0],
          capabilities: { tools: {}, ...(resources.length ? { resources: {} } : {}) },
          serverInfo: { name, title: title || name, version },
          instructions,
        };
      }
      if (method === "ping") return {};
      if (method === "tools/list") return { tools };
      if (method === "tools/call") return call(params.name, params.arguments || {});
      if (resources.length && method === "resources/list") return { resources: resources.map(({ read, ...r }) => r) };
      if (resources.length && method === "resources/read") {
        const r = resources.find((x) => x.uri === params.uri);
        if (!r) throw error(-32602, "Unknown resource");
        return { contents: [{ uri: r.uri, mimeType: r.mimeType, text: await r.read() }] };
      }
      throw error(-32601, "Method not found: " + method);
    }
    async function handle(msg) {
      // A reply to us, though we ask nothing, or no message at all.
      if (!msg || typeof msg !== "object" || msg.method === undefined) return null;
      const quiet = msg.id === undefined;
      if (quiet && String(msg.method).startsWith("notifications/")) return null;
      try {
        const result = await answer(msg.method, msg.params || {});
        return quiet ? null : { jsonrpc: "2.0", id: msg.id, result };
      } catch (e) {
        return quiet ? null : { jsonrpc: "2.0", id: msg.id, error: { code: Number.isInteger(e && e.code) ? e.code : -32603, message: (e && e.message) || String(e) } };
      }
    }
    return { handle, tools };
  }

  // Ends when the client closes stdin, once what it asked for is answered.
  function stdio(server, { input = process.stdin, output = process.stdout, exit = () => process.exit(0) } = {}) {
    const send = (m) => new Promise((done) => output.write(JSON.stringify(m) + "\n", done));
    const open = new Set();
    const track = (p) => { open.add(p); p.finally(() => open.delete(p)); };
    async function take(line) {
      let msg;
      try { msg = JSON.parse(line); }
      catch (e) { return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); }
      await Promise.all((Array.isArray(msg) ? msg : [msg]).map(async (m) => { const r = await server.handle(m); if (r) await send(r); }));
    }
    // Split by hand, not with readline: a Worker's bundle takes this file in.
    let rest = "";
    const lines = (text) => { rest += text; const all = rest.split("\n"); rest = all.pop(); for (const l of all) if (l.trim()) track(take(l)); };
    input.setEncoding("utf8");
    input.on("data", lines);
    input.on("end", async () => { lines("\n"); while (open.size) await Promise.all(open); exit(); });
  }

  module.exports = { create, stdio, text, refused, error, PROTOCOLS };
})();
