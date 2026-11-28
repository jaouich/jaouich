// Espaces d'abonnés : isolation, codes, expiration, panneau Magiscom, messages — node test/tenants.test.mjs
import { start } from "./server.mjs";
const { server, env } = await start(8810);
const B = "http://localhost:8810";
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else { failN++; console.log("ÉCHEC:", m); } };
class Agent {
  constructor() { this.cookie = ""; }
  async req(method, path, body, headers = {}) {
    const h = { "X-Requested-With": "terrain", ...headers };
    if (this.cookie) h.Cookie = this.cookie;
    let b = body;
    if (body && !(body instanceof Uint8Array) && typeof body !== "string") { b = JSON.stringify(body); h["Content-Type"] = "application/json"; }
    const r = await fetch(B + path, { method, headers: h, body: b });
    for (const c of r.headers.getSetCookie?.() || []) { const v = c.split(";")[0]; if (/^tr_session=/.test(v)) this.cookie = v; }
    const ct = r.headers.get("content-type") || "";
    return { status: r.status, data: ct.includes("json") ? await r.json() : new Uint8Array(await r.arrayBuffer()) };
  }
}
const uuid = () => crypto.randomUUID();
const db = env.DB.db;
let r;
// --- Magiscom (espace principal, compte plateforme)
const main = new Agent();
r = await main.req("POST", "/api/setup", { login: "aziza", password: "motdepasse-1", name: "Aziza", company: "Magiscom Tech", phone: "0613220933" });
ok(r.status === 201 && r.data.user.perms.platform, "premier compte = plateforme");
r = await main.req("POST", "/api/users", { name: "Mouloud", login: "mouloud", password: "mouloud-1234" });
const mouloud = new Agent(); await mouloud.req("POST", "/api/auth/login", { login: "mouloud", password: "mouloud-1234" });
const secret = uuid();
await main.req("PUT", "/api/clients/" + secret, { name: "Client Secret Magiscom", kind: "client", phone: "0600000000" });
const secretVisit = uuid();
await main.req("PUT", "/api/visits/" + secretVisit, { client_id: secret, kind: "visite", summary: "Confidentiel" });
await main.req("PUT", "/api/files/" + uuid(), new TextEncoder().encode("pdf secret"), { "Content-Type": "application/pdf", "X-Client-Id": secret, "X-File-Name": "contrat.pdf" });
const secretFile = db.prepare("SELECT id FROM files WHERE name = 'contrat.pdf'").get().id;

// --- codes d'abonnement
r = await mouloud.req("POST", "/api/platform/licences", { count: 1 });
ok(r.status === 403, "codes : réservé à la plateforme");
r = await main.req("POST", "/api/platform/licences", { count: 2, months: 12, max_users: 2, features: { ia: 1 }, price_note: "1200 DH/an", label: "Salon OFEC" });
ok(r.status === 201 && r.data.codes.length === 2 && /^MAGI-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(r.data.codes[0]), "codes générés");
const [code1, code2] = r.data.codes;
ok(!JSON.stringify(db.prepare("SELECT * FROM licences").all()).includes(code1.slice(5, 9) + "-" + code1.slice(10, 14)), "codes stockés hachés");

// --- inscription d'un abonné
const bob = new Agent();
r = await bob.req("POST", "/api/signup", { company: "Bob Distribution", name: "Bob", login: "bob", password: "bob-12345", code: "MAGI-AAAA-BBBB-CCCC" });
ok(r.status === 400, "inscription : faux code refusé");
r = await bob.req("POST", "/api/signup", { company: "Bob Distribution", name: "Bob", login: "aziza", password: "bob-12345", code: code1 });
ok(r.status === 409, "inscription : identifiant déjà pris");
r = await bob.req("POST", "/api/signup", { company: "Bob Distribution", name: "Bob", login: "bob", password: "bob-12345", code: code1.toLowerCase().replace(/-/g, " ") });
ok(r.status === 201 && r.data.tenant.features.ia === 1 && r.data.tenant.features.magi === 0 && r.data.tenant.max_users === 2 && r.data.tenant.days_left > 360 && r.data.recovery_code, "inscription avec code " + JSON.stringify(r.data.tenant));
ok(!r.data.user.perms.platform && r.data.user.role === "admin", "abonné = admin de son espace, pas plateforme");
const bobTenant = r.data.tenant.id;
r = await new Agent().req("POST", "/api/signup", { company: "X", name: "X", login: "xx1", password: "xx-123456", code: code1 });
ok(r.status === 400, "code déjà utilisé");

// --- isolation entre espaces
const bc = uuid();
r = await bob.req("PUT", "/api/clients/" + bc, { name: "Client de Bob", kind: "prospect" });
ok(r.status === 201 && r.data.client.code === "PR-00001", "même numérotation dans chaque espace");
r = await main.req("PUT", "/api/clients/" + uuid(), { name: "Prospect Magiscom", kind: "prospect" });
ok(r.status === 201, "codes identiques autorisés dans deux espaces : " + (r.data.client && r.data.client.code));
r = await bob.req("GET", "/api/sync");
ok(r.data.clients.length === 1 && r.data.clients[0].name === "Client de Bob" && r.data.visits.length === 0 && r.data.files.length === 0, "sync : seulement son espace");
ok(r.data.users.length === 1 && r.data.users[0].name === "Bob", "sync : seulement ses utilisateurs");
ok(r.data.settings.company === "Bob Distribution", "réglages de son espace");
r = await bob.req("GET", "/api/clients/" + secret); ok(r.status === 404, "lire une fiche d'un autre espace : 404");
r = await bob.req("PUT", "/api/clients/" + secret, { name: "Piraté" }); ok(r.status === 404, "modifier une fiche d'un autre espace : 404");
ok(db.prepare("SELECT name FROM clients WHERE id = ?").get(secret).name === "Client Secret Magiscom", "fiche intacte");
r = await bob.req("PUT", "/api/visits/" + uuid(), { client_id: secret, kind: "note", summary: "x" }); ok(r.status === 404, "activité sur un autre espace : 404");
r = await bob.req("PUT", "/api/visits/" + secretVisit, { summary: "piraté" }); ok(r.status === 404, "modifier l'activité d'un autre espace : 404");
r = await bob.req("DELETE", "/api/visits/" + secretVisit); ok(r.status === 404, "supprimer l'activité d'un autre espace : 404");
r = await bob.req("GET", "/api/files/" + secretFile); ok(r.status === 404, "fichier d'un autre espace : 404");
r = await bob.req("DELETE", "/api/files/" + secretFile); ok(r.status === 404, "supprimer un fichier d'un autre espace : 404");
r = await bob.req("PUT", "/api/files/" + secretFile, new TextEncoder().encode("x"), { "Content-Type": "application/pdf", "X-Client-Id": bc }); ok(r.status === 404, "réutiliser l'identifiant d'un fichier d'un autre espace : 404");
r = await bob.req("DELETE", "/api/clients/" + secret); ok(r.status === 404, "supprimer une fiche d'un autre espace : 404");
r = await bob.req("POST", "/api/clients/reassign", { ids: [secret], to: (await bob.req("GET", "/api/me")).data.user.id });
ok(db.prepare("SELECT owner_id FROM clients WHERE id = ?").get(secret).owner_id !== null && r.data.moved === 0 || r.data.n === 0 || db.prepare("SELECT c.owner_id = u.id AS same FROM clients c, users u WHERE c.id = ? AND u.login = 'aziza'").get(secret).same === 1, "transfert d'une fiche d'un autre espace : sans effet");
r = await bob.req("GET", "/api/stats");
ok(r.data.totals.clients + r.data.totals.prospects === 1 && r.data.per_user.length === 1 && r.data.totals.files === 0, "tableau de bord : son espace " + JSON.stringify(r.data.totals));
r = await bob.req("GET", "/api/audit");
ok(r.data.entries.every((e) => !/Secret|aziza|mouloud/i.test(JSON.stringify(e))) && r.data.entries.length >= 1, "journal : son espace");
r = await bob.req("GET", "/api/users");
ok(r.data.users.length === 1, "utilisateurs : son espace");
r = await bob.req("GET", "/api/export/clients.xlsx");
ok(r.status === 200 && !Buffer.from(r.data).includes(Buffer.from("Secret")), "export : son espace");
r = await bob.req("POST", "/api/clients/import", { rows: [{ code: "CL-00001", name: "Import Bob" }] });
ok(r.data.created === 1 && db.prepare("SELECT COUNT(*) n FROM clients WHERE code = 'CL-00001'").get().n >= 1 && db.prepare("SELECT name FROM clients WHERE id = ?").get(secret).name === "Client Secret Magiscom", "import : n'écrase pas une fiche d'un autre espace");
r = await main.req("GET", "/api/sync");
ok(!r.data.clients.some((c) => /Bob/.test(c.name)) && !r.data.users.some((u) => u.name === "Bob"), "Magiscom ne voit pas les fiches de Bob dans le CRM");
r = await main.req("GET", "/api/clients/" + bc); ok(r.status === 404, "dans l'autre sens aussi : 404");
r = await main.req("PATCH", "/api/settings", { company: "Magiscom Tech" });
r = await bob.req("PATCH", "/api/settings", { company: "Bob SARL", prospect_prefix: "BP" });
r = await main.req("GET", "/api/me");
ok(r.data.settings.company === "Magiscom Tech" && r.data.settings.prospect_prefix === "PR", "réglages séparés");
r = await bob.req("PUT", "/api/clients/" + uuid(), { name: "Deuxième de Bob", kind: "prospect" });
ok(r.data.client.code === "BP-00001", "préfixe de son espace : " + r.data.client.code);

// --- options (à la carte) et nombre d'utilisateurs
r = await bob.req("POST", "/api/ai/assistant", { text: "salut" }); ok(r.status === 403 && r.data.code === "feature", "Magi non acheté : 403");
r = await bob.req("PUT", "/api/deals/" + uuid(), { client_id: bc, title: "Affaire" }); ok(r.status === 403, "pipeline non acheté : 403");
r = await bob.req("POST", "/api/users", { name: "Ali", login: "ali", password: "ali-123456" }); ok(r.status === 201, "2e utilisateur autorisé");
r = await bob.req("POST", "/api/users", { name: "Omar", login: "omar", password: "omar-123456" }); ok(r.status === 403 && r.data.code === "max_users", "3e utilisateur refusé");
r = await main.req("PATCH", "/api/platform/tenants/" + bobTenant, { features: { ia: 1, magi: 1, pipeline: 1 }, max_users: 3 });
r = await bob.req("PUT", "/api/deals/" + uuid(), { client_id: bc, title: "Affaire" }); ok(r.status === 201, "option ajoutée par Magiscom");
r = await bob.req("POST", "/api/users", { name: "Omar", login: "omar", password: "omar-123456" }); ok(r.status === 201, "plus d'utilisateurs après changement d'offre");

// --- expiration, alerte, renouvellement
r = await bob.req("GET", "/api/me"); ok(r.data.tenant.days_left > 300 && !r.data.tenant.blocked, "abonnement en cours");
await main.req("PATCH", "/api/platform/tenants/" + bobTenant, { expires_at: Date.now() + 10 * 86400000 });
r = await bob.req("GET", "/api/me"); ok(r.data.tenant.days_left === 10, "jours restants : " + r.data.tenant.days_left);
await main.req("PATCH", "/api/platform/tenants/" + bobTenant, { expires_at: Date.now() - 1000 });
r = await bob.req("GET", "/api/sync"); ok(r.status === 402 && r.data.code === "expired", "abonnement fini : bloqué");
r = await bob.req("PUT", "/api/clients/" + uuid(), { name: "Pendant blocage" }); ok(r.status === 402, "écriture bloquée");
r = await bob.req("GET", "/api/me"); ok(r.status === 200 && r.data.tenant.blocked, "compte visible pour renouveler");
r = await bob.req("POST", "/api/messages", { body: "Bonjour, je veux renouveler" }); ok(r.status === 201, "message à Magiscom possible pendant le blocage");
r = await bob.req("POST", "/api/licence/redeem", { code: code2 });
ok(r.status === 200 && !r.data.tenant.blocked && r.data.tenant.days_left > 360, "renouvellement avec un code");
r = await bob.req("GET", "/api/sync"); ok(r.status === 200, "débloqué");
r = await bob.req("POST", "/api/licence/redeem", { code: code2 }); ok(r.status === 400, "code déjà utilisé");
await main.req("PATCH", "/api/platform/tenants/" + bobTenant, { status: "suspended" });
r = await bob.req("GET", "/api/sync"); ok(r.status === 402 && /suspendu/.test(r.data.error), "espace suspendu");
await main.req("PATCH", "/api/platform/tenants/" + bobTenant, { status: "active" });
r = await main.req("PATCH", "/api/platform/tenants/main", { status: "suspended" }); ok(r.status === 400, "espace principal intouchable");

// --- panneau de Magiscom
r = await bob.req("GET", "/api/platform/overview"); ok(r.status === 403, "panneau interdit à un abonné");
r = await mouloud.req("GET", "/api/platform/overview"); ok(r.status === 403, "panneau interdit à un commercial de Magiscom");
r = await main.req("GET", "/api/platform/overview");
const tb = r.data.tenants.find((x) => x.id === bobTenant);
ok(r.status === 200 && tb && tb.name === "Bob SARL" && tb.users === 3 && tb.clients >= 3 && tb.owner.login === "bob" && r.data.tenants.some((x) => x.main), "panneau : espaces " + JSON.stringify(tb && { users: tb.users, clients: tb.clients }));
ok(r.data.licences.length === 2 && r.data.licences.every((l) => l.used_at && l.hint.length === 4), "panneau : codes utilisés");
r = await main.req("POST", "/api/platform/tenants", { company: "Société Créée", name: "Karima", login: "karima", password: "karima-123", months: 6, max_users: 1, features: { magi: 1 } });
ok(r.status === 201 && r.data.recovery_code, "création manuelle d'un espace");
const karima = new Agent(); r = await karima.req("POST", "/api/auth/login", { login: "karima", password: "karima-123" });
ok(r.status === 200, "connexion de l'espace créé à la main");
r = await karima.req("GET", "/api/me"); ok(r.data.tenant.features.magi === 1 && r.data.tenant.features.ia === 0 && r.data.tenant.days_left > 170 && r.data.tenant.days_left < 190, "offre de l'espace créé à la main");
const kid = r.data.user.id;
r = await main.req("POST", "/api/platform/users/" + kid + "/password"); ok(r.status === 200 && r.data.password, "Magiscom redonne un mot de passe");
r = await karima.req("GET", "/api/me"); ok(r.status === 401, "anciennes sessions fermées");

// --- messages (texte + vocal) entre abonnés et Magiscom
r = await main.req("GET", "/api/me"); ok(r.data.unread === 1, "Magiscom : 1 message non lu");
r = await main.req("GET", "/api/messages");
const th = r.data.threads.find((x) => x.login === "bob");
ok(th && th.unread === 1 && th.tenant_name === "Bob SARL", "liste des conversations");
const bobId = th.id;
r = await main.req("GET", "/api/messages?user=" + bobId); ok(r.data.messages.length === 1 && r.data.with.name === "Bob", "conversation ouverte");
r = await main.req("GET", "/api/me"); ok(r.data.unread === 0, "marqué comme lu");
r = await main.req("POST", "/api/messages", { to: bobId, body: "Bonjour Bob, c'est fait." }); ok(r.status === 201 && r.data.message.from_platform, "réponse de Magiscom");
r = await main.req("POST", "/api/messages", new TextEncoder().encode("audio-bytes"), { "Content-Type": "audio/webm", "X-To": bobId, "X-Duration": "4" }); ok(r.status === 201 && r.data.message.audio, "message vocal de Magiscom");
const audioId = r.data.message.id;
r = await bob.req("GET", "/api/me"); ok(r.data.unread === 2, "Bob : 2 non lus");
r = await bob.req("GET", "/api/messages"); ok(r.data.messages.length === 3 && r.data.with.phone, "Bob voit sa conversation + numéro Magiscom");
r = await bob.req("GET", "/api/messages/" + audioId + "/audio"); ok(r.status === 200 && Buffer.from(r.data).toString() === "audio-bytes", "Bob écoute le vocal");
r = await mouloud.req("GET", "/api/messages/" + audioId + "/audio"); ok(r.status === 404, "un autre ne peut pas écouter");
r = await mouloud.req("GET", "/api/messages"); ok(r.data.messages.length === 0, "chacun sa conversation");
r = await bob.req("POST", "/api/messages", new TextEncoder().encode("vocal bob"), { "Content-Type": "audio/webm", "X-To": "nimporte", "X-Duration": "3" });
ok(r.status === 201 && db.prepare("SELECT user_id FROM messages WHERE id = ?").get(r.data.message.id).user_id === bobId, "un abonné écrit seulement à Magiscom");

// --- code de secours par espace
const bobRec = db.prepare("SELECT v FROM settings WHERE k = ?").get(bobTenant + ":recovery_hash");
ok(!!bobRec, "code de secours de l'espace");
console.log(`${pass} réussis, ${failN} échoués`);
server.close();
process.exit(failN ? 1 : 0);
