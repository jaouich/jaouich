// Local server for manual/UI checks: the Worker on in-memory SQLite, static files from public/. Pi calls are faked.
import { DatabaseSync } from "node:sqlite";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import worker from "../src/worker.js";
const db = new DatabaseSync(":memory:");
const mk = (sql, p = []) => ({ bind: (...b) => mk(sql, b), first: async () => db.prepare(sql).get(...p) ?? null, all: async () => ({ results: db.prepare(sql).all(...p) }), run: async () => { const r = db.prepare(sql).run(...p); return { meta: { changes: Number(r.changes) } }; } });
const ROOT = new URL("../public", import.meta.url).pathname, MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const env = { DB: { prepare: (s) => mk(s) }, PI_API_KEY: "KEY", ADMIN_USERNAMES: "boss", ASSETS: { fetch: async (req) => { let p = new URL(req.url).pathname; if (p === "/") p = "/index.html"; try { return new Response(fs.readFileSync(path.join(ROOT, p)), { headers: { "Content-Type": MIME[path.extname(p)] || "text/plain" } }); } catch { return new Response("nf", { status: 404 }); } } } };
http.createServer(async (rq, rs) => { const chunks = []; for await (const c of rq) chunks.push(c); const body = Buffer.concat(chunks); const r = await worker.fetch(new Request("http://localhost:3460" + rq.url, { method: rq.method, headers: rq.headers, body: ["GET", "HEAD"].includes(rq.method) ? undefined : body }), env); rs.writeHead(r.status, Object.fromEntries(r.headers)); rs.end(Buffer.from(await r.arrayBuffer())); }).listen(3460, () => console.log("up 3460"));
