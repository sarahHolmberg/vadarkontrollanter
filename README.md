# Controlante

Where the Catchers were last seen, on the Göteborg tram map. One shared map for everyone.

## Pages

| Path | Who | What |
|---|---|---|
| `/` | Everyone | The map. Nothing to type or post. Asks for your location on open; until then it shows the city centre. |
| `/r8k2xq7m/` | Runners | Paste the group's message exactly and send. The first time, it asks for the runner's code, then remembers it on that phone. The chart icon (top right) shows listings × multiplier = total. |
| `/a3m7vq9x/` | Admin | Create runners (name, code, multiplier), change a runner's code or multiplier, see each runner's listings × multiplier = total, and see messages the app couldn't read. |

The posting page:
- **Send** reads the message. If the app can't place it, it isn't taken: tap **i**.
- **i** copies a prompt plus the text, counts down 4 seconds and opens ChatGPT. Paste ChatGPT's one-line answer back and send it.
- The same text (ignoring case, accents and punctuation) is taken only once per 24 hours. Posts can't be deleted.
- Only accepted posts count toward a runner's listings.

## Files

```
public/index.html            map
public/r8k2xq7m/index.html   posting page (runners)
public/a3m7vq9x/index.html   admin page
public/core.js               tram data (Västtrafik GTFS, 2026-12-14) and the message reader
public/api.js                talks to the API; falls back to a stand-in in the browser when there is no backend
netlify/functions/sightings.mjs   /api/sightings: the map's sightings and runners' posts
netlify/functions/admin.mjs       /api/admin: runners and points
netlify/lib/common.mjs            shared helpers
tools/fetch-trams.js         browser-console script that rebuilds the line data from Trafiklab GTFS
```

Data lives in Netlify Blobs (store `controlante`). Runners' codes are stored only as fingerprints, so the admin can set a new code but not read an old one.

## Deploy on Netlify

1. Import this repo in Netlify. No build command; publish directory `public` (set in `netlify.toml`).
2. Site configuration → Environment variables → add `ADMIN_PASSWORD`. The admin page stays locked until it is set.
3. Open `/a3m7vq9x/`, enter the admin password, and create a runner with a code. Give the runner the posting link and their code.

Local: `npm install`, then `npx netlify dev`.

Without the backend (opening the files directly, or a preview), all pages use a stand-in kept in that browser. Its admin password is `admin`.

## Changing the hidden paths

Rename the folder under `public/` and the matching `for` path in `netlify.toml`.
