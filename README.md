# Last Seen

Where the Catchers were last seen, on the Göteborg tram map. One shared map for everyone.

## Pages

| Path | What |
|---|---|
| `/` | The map. Nothing to type or post here. Asks for your location on open; until then it shows the city centre. |
| `/r8k2xq7m/` | The posting page for runners: paste the group's message exactly, send. Needs the key, which the phone then remembers. |

The posting page:
- **Send** reads the message. If the app can't place it, it isn't taken: tap **i**.
- **i** copies a prompt plus the text, counts down 4 seconds and opens ChatGPT. Paste ChatGPT's one-line answer back and send it.
- The same text (ignoring case, accents and punctuation) is taken only once per 24 hours. Posts can't be deleted.
- Messages the app couldn't place are kept (under `m/` in the store) so the reader can be tuned.

## Files

```
public/index.html          map
public/r8k2xq7m/index.html posting page
public/core.js             tram data (Västtrafik GTFS, 2026-12-14) and the message reader, shared by both pages
public/api.js              talks to /api/sightings; falls back to a stand-in in the browser when there is no backend
netlify/functions/sightings.mjs  the API, stored in Netlify Blobs
tools/fetch-trams.js       browser-console script that rebuilds the line data from Trafiklab GTFS
```

## Deploy on Netlify

1. Push this folder to a Git repo and import it in Netlify. No build command; publish directory `public` (set in `netlify.toml`).
2. Site configuration → Environment variables → add `POST_PASSWORD` with the runners' key. Without it the key is `password`.
   Changing it takes effect at once; phones with the old key are sent back to the key screen.
3. Netlify Blobs needs no setup.

Local: `npm install`, then `npx netlify dev`.

Without the backend (opening the files directly, or a preview), both pages use a stand-in kept in that browser, with key `password`.

## Changing the posting path

Rename the folder `public/r8k2xq7m/` and the `for` path in `netlify.toml`.
