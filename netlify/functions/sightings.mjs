// Last Seen: the shared sightings, stored in Netlify Blobs.
//
// GET  /api/sightings          → { sightings: [{ id, raw, seenAt, postedAt }] } posted in the last 20 minutes
// POST /api/sightings          header x-post-key: <POST_PASSWORD>
//      { check: true }          → 200 if the key is right (the posting page's key screen)
//      { raw, seenAt }          → 201 posted · 409 the same text was posted in the last 24 hours · 400 bad text
//      { raw, miss: true }      → 200 kept for tuning the message reader; never shown on the map
// Any wrong key                 → 401
//
// The key is the POST_PASSWORD environment variable (Netlify: Site configuration → Environment variables).
// Until it is set, the key is "password".
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

const DAY = 864e5, SHOW = 20 * 60e3, MAX = 500;

const json = (status, body) =>
  new Response(JSON.stringify(body ?? {}), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

// the same message twice: compare letters and digits only (å→a, ö→o, case and punctuation ignored)
const same = (s) =>
  String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const keyOk = (got) => {
  const want = (globalThis.Netlify?.env.get("POST_PASSWORD") ?? process.env.POST_PASSWORD) || "password";
  const a = Buffer.from(String(got || "")), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
};

// keys sort by time: s/<postedAt>-<id>
const pad = (t) => String(t).padStart(15, "0");

export default async (req) => {
  const store = getStore({ name: "sightings", consistency: "strong" });
  const t = Date.now();

  if (req.method === "GET") {
    const { blobs } = await store.list({ prefix: "s/" });
    const recent = blobs.filter((b) => t - Number(b.key.slice(2, 17)) < SHOW);
    const rows = await Promise.all(recent.map((b) => store.get(b.key, { type: "json" })));
    return json(200, { sightings: rows.filter(Boolean) });
  }

  if (req.method !== "POST") return json(405, { error: "method" });
  if (!keyOk(req.headers.get("x-post-key"))) return json(401, { error: "key" });

  let body;
  try { body = await req.json(); } catch { return json(400, { error: "json" }); }
  if (body.check) return json(200, { ok: true });

  const raw = String(body.raw ?? "").trim().slice(0, MAX);
  if (!raw) return json(400, { error: "empty" });
  const id = Math.random().toString(36).slice(2, 10);

  if (body.miss) {
    await store.setJSON(`m/${pad(t)}-${id}`, { raw, t });
    return json(200, { ok: true });
  }

  // each text only once in 24 hours: the first post claims its fingerprint
  const fp = "d/" + createHash("sha256").update(same(raw)).digest("hex");
  const prev = await store.get(fp, { type: "json" });
  if (prev && t - prev.t < DAY) return json(409, { error: "duplicate" });
  if (prev) await store.delete(fp);
  const claim = await store.setJSON(fp, { t }, { onlyIfNew: true });
  if (claim && claim.modified === false) return json(409, { error: "duplicate" });

  const seenAt = Math.max(t - 30 * 60e3, Math.min(t, Number(body.seenAt) || t));
  const row = { id, raw, seenAt, postedAt: t };
  await store.setJSON(`s/${pad(t)}-${id}`, row);

  // tidy up now and then: sightings and fingerprints older than a day
  if (Math.random() < 0.1) {
    for (const prefix of ["s/", "m/"]) {
      const { blobs } = await store.list({ prefix });
      await Promise.all(blobs.filter((b) => t - Number(b.key.slice(2, 17)) > (prefix === "m/" ? 30 * DAY : DAY)).map((b) => store.delete(b.key)));
    }
  }
  return json(201, row);
};

export const config = { path: "/api/sightings" };
