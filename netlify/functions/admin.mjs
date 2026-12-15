// Controlante: the admin API. Every call needs header x-admin-key = the ADMIN_PASSWORD environment variable.
//
// GET  /api/admin                                   → { users: [{ id, name, mult, posts, total, created }], misses: [{ raw, t, by }] }
// POST /api/admin { action: "check" }               → 200 if the key is right
//      { action: "create", name, code, mult }       → 201 · 409 code already used
//      { action: "update", id, name?, code?, mult? } → 200 · 409 code already used
//      { action: "delete", id }                     → 200 (their past sightings stay on record)
import { store, json, env, eq, codeKey, countPosts, points, newId } from "../lib/common.mjs";

const cleanName = (n) => String(n ?? "").trim().slice(0, 60);
const cleanMult = (m) => { const v = Number(m); return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null; };
const cleanCode = (c) => { const v = String(c ?? "").trim(); return v.length >= 4 && v.length <= 64 ? v : null; };

export default async (req) => {
  const want = env("ADMIN_PASSWORD");
  if (!want) return json(503, { error: "ADMIN_PASSWORD is not set in Netlify" });
  if (!eq(req.headers.get("x-admin-key"), want)) return json(401, { error: "key" });
  const s = store();

  if (req.method === "GET") {
    const { blobs } = await s.list({ prefix: "u/" });
    const users = (await Promise.all(blobs.map(async (b) => {
      const u = await s.get(b.key, { type: "json" });
      if (!u) return null;
      return { id: u.id, created: u.created, ...points(u, await countPosts(s, u.id)) };
    }))).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
    const m = (await s.list({ prefix: "m/" })).blobs.sort((a, b) => (a.key < b.key ? 1 : -1)).slice(0, 50);
    const misses = (await Promise.all(m.map((b) => s.get(b.key, { type: "json" })))).filter(Boolean);
    return json(200, { users, misses });
  }
  if (req.method !== "POST") return json(405, { error: "method" });

  let b;
  try { b = await req.json(); } catch { return json(400, { error: "json" }); }

  if (b.action === "check") return json(200, { ok: true });

  if (b.action === "create") {
    const name = cleanName(b.name), code = cleanCode(b.code), mult = cleanMult(b.mult ?? 1);
    if (!name || !code || mult === null) return json(400, { error: "name, a code of 4+ characters and a multiplier are needed" });
    const id = newId();
    const claim = await s.setJSON(codeKey(code), { id }, { onlyIfNew: true });
    if (claim && claim.modified === false) return json(409, { error: "code already used" });
    await s.setJSON(`u/${id}`, { id, name, mult, created: Date.now(), ck: codeKey(code) });
    return json(201, { id });
  }

  const u = b.id && (await s.get(`u/${b.id}`, { type: "json" }));
  if (!u) return json(404, { error: "no such user" });

  if (b.action === "update") {
    if (b.name != null) { const n = cleanName(b.name); if (!n) return json(400, { error: "name" }); u.name = n; }
    if (b.mult != null) { const m = cleanMult(b.mult); if (m === null) return json(400, { error: "multiplier" }); u.mult = m; }
    if (b.code) {
      const code = cleanCode(b.code);
      if (!code) return json(400, { error: "the code needs 4+ characters" });
      const ck = codeKey(code);
      if (ck !== u.ck) {
        const claim = await s.setJSON(ck, { id: u.id }, { onlyIfNew: true });
        if (claim && claim.modified === false) return json(409, { error: "code already used" });
        if (u.ck) await s.delete(u.ck);
        u.ck = ck;
      }
    }
    await s.setJSON(`u/${u.id}`, u);
    return json(200, { ok: true });
  }

  if (b.action === "delete") {
    if (u.ck) await s.delete(u.ck);
    await s.delete(`u/${u.id}`);
    return json(200, { ok: true });
  }
  return json(400, { error: "action" });
};

export const config = { path: "/api/admin" };
