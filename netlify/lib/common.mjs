// Controlante: helpers shared by the API functions.
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

export const DAY = 864e5;
export const store = () => getStore({ name: "controlante", consistency: "strong" });

export const json = (status, body) =>
  new Response(JSON.stringify(body ?? {}), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const env = (k) => globalThis.Netlify?.env.get(k) ?? process.env[k];

export const sameText = (s) =>
  String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export const sha = (s) => createHash("sha256").update(String(s)).digest("hex");
// a user's code is never stored, only its fingerprint
export const codeKey = (code) => "c/" + sha("controlante-code:" + String(code).trim());

export const eq = (a, b) => {
  const x = Buffer.from(String(a ?? "")), y = Buffer.from(String(b ?? ""));
  return x.length === y.length && timingSafeEqual(x, y);
};

export const pad = (t) => String(t).padStart(15, "0");
export const newId = () => Math.random().toString(36).slice(2, 10);

// how many sightings a user has posted: one small record per post under p/<user id>/
export const countPosts = async (s, id) => (await s.list({ prefix: `p/${id}/` })).blobs.length;

export const points = (u, posts) => {
  const mult = Number(u.mult) || 0;
  return { name: u.name, posts, mult, total: Math.round(posts * mult * 100) / 100 };
};

// the user a code belongs to, or null
export async function userByCode(s, code) {
  if (!code || String(code).trim().length < 4) return null;
  const ix = await s.get(codeKey(code), { type: "json" });
  if (!ix) return null;
  return await s.get(`u/${ix.id}`, { type: "json" });
}
