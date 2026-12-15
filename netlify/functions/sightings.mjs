// Controlante: the shared sightings, stored in Netlify Blobs.
//
// GET  /api/sightings        → { sightings: [{ id, raw, seenAt, postedAt }] } posted in the last 20 minutes (public)
// POST /api/sightings        header x-user-code: the runner's code, set by the admin
//      { me: true }          → 200 { name, posts, mult, total }  (also how the posting page checks a code)
//      { raw, seenAt }       → 201 posted · 409 same text posted in the last 24 hours · 400 bad text
//      { raw, miss: true }   → 200 kept for tuning the message reader; never shown on the map
// Unknown code               → 401
import { DAY, store, json, sameText, sha, pad, newId, countPosts, points, userByCode } from "../lib/common.mjs";

const SHOW = 20 * 60e3, MAX = 500;

export default async (req) => {
  const s = store();
  const t = Date.now();

  if (req.method === "GET") {
    const { blobs } = await s.list({ prefix: "s/" });
    const recent = blobs.filter((b) => t - Number(b.key.slice(2, 17)) < SHOW);
    const rows = (await Promise.all(recent.map((b) => s.get(b.key, { type: "json" })))).filter(Boolean);
    return json(200, { sightings: rows.map(({ id, raw, seenAt, postedAt }) => ({ id, raw, seenAt, postedAt })) });
  }
  if (req.method !== "POST") return json(405, { error: "method" });

  const user = await userByCode(s, req.headers.get("x-user-code"));
  if (!user) return json(401, { error: "code" });

  let body;
  try { body = await req.json(); } catch { return json(400, { error: "json" }); }
  if (body.me || body.check) return json(200, points(user, await countPosts(s, user.id)));

  const raw = String(body.raw ?? "").trim().slice(0, MAX);
  if (!raw) return json(400, { error: "empty" });
  const id = newId();

  if (body.miss) {
    await s.setJSON(`m/${pad(t)}-${id}`, { raw, t, by: user.name });
    return json(200, { ok: true });
  }

  // each text only once in 24 hours: the first post claims its fingerprint
  const fp = "d/" + sha(sameText(raw));
  const prev = await s.get(fp, { type: "json" });
  if (prev && t - prev.t < DAY) return json(409, { error: "duplicate" });
  if (prev) await s.delete(fp);
  const claim = await s.setJSON(fp, { t }, { onlyIfNew: true });
  if (claim && claim.modified === false) return json(409, { error: "duplicate" });

  const seenAt = Math.max(t - 30 * 60e3, Math.min(t, Number(body.seenAt) || t));
  const row = { id, raw, seenAt, postedAt: t, by: user.id };
  await s.setJSON(`s/${pad(t)}-${id}`, row);
  await s.setJSON(`p/${user.id}/${pad(t)}-${id}`, { sid: id }); // counts toward the runner's points

  // tidy up now and then: sightings older than a day, unread messages older than 30 days
  if (Math.random() < 0.1) {
    for (const [prefix, age] of [["s/", DAY], ["m/", 30 * DAY]]) {
      const { blobs } = await s.list({ prefix });
      await Promise.all(blobs.filter((b) => t - Number(b.key.slice(2, 17)) > age).map((b) => s.delete(b.key)));
    }
  }
  return json(201, { id, raw, seenAt, postedAt: t, me: points(user, await countPosts(s, user.id)) });
};

export const config = { path: "/api/sightings" };
