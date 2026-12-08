// Magiscom Tech Desk — Support ticketing system
// Admin: magiscom2021@gmail.com | Consultant-admin: l4medo2@gmail.com

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    company TEXT,
    role TEXT NOT NULL DEFAULT 'client',
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    exp INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    subject TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    priority TEXT NOT NULL DEFAULT 'normal',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL,
    filename TEXT NOT NULL,
    url TEXT NOT NULL,
    size INTEGER,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_messages_ticket ON messages(ticket_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(exp)`,
];

const ADMIN_EMAILS = ["magiscom2021@gmail.com", "l4medo2@gmail.com"];

// ---- utils ----
const json = (o, s = 200) =>
  new Response(JSON.stringify(o), {
    status: s,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

class Err extends Error {
  constructor(msg, status = 400) { super(msg); this.status = status; }
}
const bad = (msg, status = 400) => { throw new Err(msg, status); };

async function hashPassword(password) {
  const enc = new TextEncoder().encode(password);
  const buf = await crypto.subtle.digest("SHA-256", enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function rand() { return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, ""); }

const ready = new WeakSet();
async function ensureSchema(env) {
  if (ready.has(env.DB)) return;
  for (const q of SCHEMA) await env.DB.prepare(q).run();

  // Seed default admin accounts
  const now = Date.now();
  for (const email of ADMIN_EMAILS) {
    const exists = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
    if (!exists) {
      const hash = await hashPassword("Magiscom2024!");
      const name = email === "l4medo2@gmail.com" ? "Mohammed Jaouich" : "Magiscom Admin";
      await env.DB.prepare(
        "INSERT INTO users (email, password_hash, name, role, created_at) VALUES (?, ?, ?, 'admin', ?)"
      ).bind(email, hash, name, now).run();
    }
  }
  ready.add(env.DB);
}

async function auth(req, env) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!t) bad("Non authentifié", 401);
  const s = await env.DB.prepare("SELECT user_id, exp FROM sessions WHERE token = ?").bind(t).first();
  if (!s || s.exp < Date.now()) bad("Session expirée", 401);
  const u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(s.user_id).first();
  if (!u) bad("Utilisateur introuvable", 401);
  return u;
}

// ---- routes ----
const routes = {

  // Auth
  "POST /api/auth/login": async (req, env, body) => {
    const { email, password } = body;
    if (!email || !password) bad("Email et mot de passe requis");
    const u = await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email.toLowerCase().trim()).first();
    if (!u) bad("Email ou mot de passe incorrect", 401);
    const hash = await hashPassword(password);
    if (hash !== u.password_hash) bad("Email ou mot de passe incorrect", 401);
    const token = rand();
    const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
    await env.DB.prepare("INSERT INTO sessions (token, user_id, exp) VALUES (?, ?, ?)").bind(token, u.id, exp).run();
    await env.DB.prepare("DELETE FROM sessions WHERE exp < ?").bind(Date.now()).run();
    return { token, user: { id: u.id, name: u.name, email: u.email, role: u.role, company: u.company } };
  },

  "POST /api/auth/logout": async (req, env, body) => {
    const t = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
    if (t) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(t).run();
    return { ok: true };
  },

  "GET /api/auth/me": async (req, env) => {
    const u = await auth(req, env);
    return { id: u.id, name: u.name, email: u.email, role: u.role, company: u.company };
  },

  "PUT /api/auth/profile": async (req, env, body) => {
    const u = await auth(req, env);
    const { name, company, current_password, new_password } = body;
    if (new_password) {
      const hash = await hashPassword(current_password || "");
      if (hash !== u.password_hash) bad("Mot de passe actuel incorrect");
      const newHash = await hashPassword(new_password);
      await env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(newHash, u.id).run();
    }
    if (name) await env.DB.prepare("UPDATE users SET name = ?, company = ? WHERE id = ?").bind(name, company || null, u.id).run();
    return { ok: true };
  },

  // Admin: user management
  "GET /api/admin/users": async (req, env) => {
    const u = await auth(req, env);
    if (u.role !== "admin") bad("Accès refusé", 403);
    const users = (await env.DB.prepare("SELECT id, email, name, company, role, created_at FROM users ORDER BY created_at DESC").all()).results;
    return { users };
  },

  "POST /api/admin/users": async (req, env, body) => {
    const u = await auth(req, env);
    if (u.role !== "admin") bad("Accès refusé", 403);
    const { email, name, company, role = "client", password } = body;
    if (!email || !name || !password) bad("Champs requis: email, nom, mot de passe");
    const hash = await hashPassword(password);
    const r = await env.DB.prepare(
      "INSERT INTO users (email, password_hash, name, company, role, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(email.toLowerCase().trim(), hash, name, company || null, role, Date.now()).run();
    return { ok: true, id: r.meta.last_row_id };
  },

  "DELETE /api/admin/users/:id": async (req, env, body, params) => {
    const u = await auth(req, env);
    if (u.role !== "admin") bad("Accès refusé", 403);
    if (Number(params.id) === u.id) bad("Impossible de supprimer votre propre compte");
    await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(Number(params.id)).run();
    return { ok: true };
  },

  // Tickets
  "GET /api/tickets": async (req, env, body, params, url) => {
    const u = await auth(req, env);
    const status = url.searchParams.get("status") || "";
    let q, results;
    if (u.role === "admin") {
      const where = status ? "WHERE t.status = ?" : "";
      const args = status ? [status] : [];
      results = (await env.DB.prepare(
        `SELECT t.*, u.name as user_name, u.email as user_email, u.company
         FROM tickets t JOIN users u ON u.id = t.user_id
         ${where} ORDER BY t.updated_at DESC`
      ).bind(...args).all()).results;
    } else {
      const where = status ? "WHERE t.user_id = ? AND t.status = ?" : "WHERE t.user_id = ?";
      const args = status ? [u.id, status] : [u.id];
      results = (await env.DB.prepare(
        `SELECT t.* FROM tickets t ${where} ORDER BY t.updated_at DESC`
      ).bind(...args).all()).results;
    }
    // Count unread messages per ticket (messages after ticket updated_at by other party)
    return { tickets: results };
  },

  "POST /api/tickets": async (req, env, body) => {
    const u = await auth(req, env);
    const { subject, description, priority = "normal" } = body;
    if (!subject || !description) bad("Sujet et description requis");
    const now = Date.now();
    const r = await env.DB.prepare(
      "INSERT INTO tickets (user_id, subject, description, status, priority, created_at, updated_at) VALUES (?, ?, ?, 'open', ?, ?, ?)"
    ).bind(u.id, subject, description, priority, now, now).run();
    return { ok: true, id: r.meta.last_row_id };
  },

  "GET /api/tickets/:id": async (req, env, body, params) => {
    const u = await auth(req, env);
    const ticket = await env.DB.prepare(
      "SELECT t.*, u.name as user_name, u.email as user_email, u.company FROM tickets t JOIN users u ON u.id = t.user_id WHERE t.id = ?"
    ).bind(Number(params.id)).first();
    if (!ticket) bad("Ticket introuvable", 404);
    if (u.role !== "admin" && ticket.user_id !== u.id) bad("Accès refusé", 403);
    const messages = (await env.DB.prepare(
      `SELECT m.*, u.name as author_name, u.role as author_role
       FROM messages m JOIN users u ON u.id = m.user_id
       WHERE m.ticket_id = ? ORDER BY m.created_at ASC`
    ).bind(Number(params.id)).all()).results;
    // Attach files
    for (const msg of messages) {
      msg.attachments = (await env.DB.prepare(
        "SELECT * FROM attachments WHERE message_id = ?"
      ).bind(msg.id).all()).results;
    }
    return { ticket, messages };
  },

  "PUT /api/tickets/:id/status": async (req, env, body, params) => {
    const u = await auth(req, env);
    if (u.role !== "admin") bad("Accès refusé", 403);
    const { status } = body;
    const valid = ["open", "in_progress", "resolved", "closed"];
    if (!valid.includes(status)) bad("Statut invalide");
    await env.DB.prepare("UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?")
      .bind(status, Date.now(), Number(params.id)).run();
    return { ok: true };
  },

  // Messages
  "POST /api/tickets/:id/messages": async (req, env, body, params) => {
    const u = await auth(req, env);
    const ticket = await env.DB.prepare("SELECT * FROM tickets WHERE id = ?").bind(Number(params.id)).first();
    if (!ticket) bad("Ticket introuvable", 404);
    if (u.role !== "admin" && ticket.user_id !== u.id) bad("Accès refusé", 403);
    if (["resolved", "closed"].includes(ticket.status) && u.role !== "admin") bad("Ce ticket est fermé");
    const { body: msgBody, attachments = [] } = body;
    if (!msgBody && attachments.length === 0) bad("Message vide");
    const now = Date.now();
    const r = await env.DB.prepare(
      "INSERT INTO messages (ticket_id, user_id, body, created_at) VALUES (?, ?, ?, ?)"
    ).bind(Number(params.id), u.id, msgBody || "", now).run();
    const msgId = r.meta.last_row_id;
    for (const att of attachments) {
      await env.DB.prepare(
        "INSERT INTO attachments (message_id, filename, url, size, created_at) VALUES (?, ?, ?, ?, ?)"
      ).bind(msgId, att.filename, att.url, att.size || 0, now).run();
    }
    // Update ticket updated_at and reopen if resolved
    const newStatus = (ticket.status === "resolved" && u.role !== "admin") ? "open" : ticket.status;
    await env.DB.prepare("UPDATE tickets SET updated_at = ?, status = ? WHERE id = ?")
      .bind(now, newStatus, Number(params.id)).run();
    return { ok: true, id: msgId };
  },

  // Stats for admin dashboard
  "GET /api/admin/stats": async (req, env) => {
    const u = await auth(req, env);
    if (u.role !== "admin") bad("Accès refusé", 403);
    const total = (await env.DB.prepare("SELECT COUNT(*) as n FROM tickets").first()).n;
    const open = (await env.DB.prepare("SELECT COUNT(*) as n FROM tickets WHERE status = 'open'").first()).n;
    const in_progress = (await env.DB.prepare("SELECT COUNT(*) as n FROM tickets WHERE status = 'in_progress'").first()).n;
    const resolved = (await env.DB.prepare("SELECT COUNT(*) as n FROM tickets WHERE status = 'resolved'").first()).n;
    const clients = (await env.DB.prepare("SELECT COUNT(*) as n FROM users WHERE role = 'client'").first()).n;
    const recent = (await env.DB.prepare(
      `SELECT t.id, t.subject, t.status, t.priority, t.updated_at, u.name as user_name
       FROM tickets t JOIN users u ON u.id = t.user_id
       ORDER BY t.updated_at DESC LIMIT 5`
    ).all()).results;
    return { total, open, in_progress, resolved, clients, recent };
  },
};

// Simple route matcher with params
function matchRoute(method, pathname) {
  for (const [key, handler] of Object.entries(routes)) {
    const [m, pattern] = key.split(" ");
    if (m !== method) continue;
    const paramNames = [];
    const regex = new RegExp("^" + pattern.replace(/:([^/]+)/g, (_, n) => { paramNames.push(n); return "([^/]+)"; }) + "$");
    const match = pathname.match(regex);
    if (match) {
      const params = {};
      paramNames.forEach((n, i) => { params[n] = match[i + 1]; });
      return { handler, params };
    }
  }
  return null;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      await ensureSchema(env);
      const match = matchRoute(req.method, url.pathname);
      if (!match) return json({ error: "Route introuvable" }, 404);
      let body = {};
      if (["POST", "PUT", "PATCH"].includes(req.method)) {
        const text = await req.text();
        if (text) body = JSON.parse(text);
      }
      return json(await match.handler(req, env, body, match.params, url));
    } catch (e) {
      if (e instanceof Err) return json({ error: e.message }, e.status);
      if (e instanceof SyntaxError) return json({ error: "JSON invalide" }, 400);
      console.error(e?.stack || e);
      return json({ error: "Erreur serveur" }, 500);
    }
  },
};
