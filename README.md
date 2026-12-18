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
- Hidden quick form: type **aaa** in the box. Type the line, tap the direction, tap **ON IT** or **AT A STOP**, send. It posts a normal message such as `på 6:an mot Aprilgatan kl 14:32`. ✕ goes back to the text box.

## Lines

- Trams 1–12 and 43 city bus lines (17–99, X5, 114, 199, 753–758): those whose stops all lie on the map and that run 20+ daytime trips each way.
- The message reader knows Swedish and English words for at (på, vid), heading (mot, till, åt …-hållet), next (nästa), from (från) and on foot (står, väntar).
- **3 st** (also 3st, tre stycken, 3 pers): how many Catchers, never a line number.
- **mot stan** (also centrum, innerstan, city): the direction toward the city centre (Brunnsparken). A line that never comes within 2 km of the centre counts its end nearer town.

## Files

```
public/index.html            map
public/r8k2xq7m/index.html   posting page (runners)
public/a3m7vq9x/index.html   admin page
public/core.js               tram and city bus data (Västtrafik GTFS) and the message reader
public/sw.js                 keeps the app on the phone so it opens at once and offline
public/api.js                talks to the API; falls back to a stand-in in the browser when there is no backend
netlify/functions/sightings.mjs   /api/sightings: the map's sightings and runners' posts
netlify/functions/admin.mjs       /api/admin: runners and points
netlify/lib/common.mjs            shared helpers
tools/fetch-trams.js         browser-console script that rebuilds the tram data from Trafiklab GTFS (needs a key)
tools/build-buses.py         rebuilds the bus data from the public copy of the feed (no key); steps at its top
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
