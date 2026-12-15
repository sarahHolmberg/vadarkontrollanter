// Controlante: pull every Göteborg tram line (and optionally city buses) out of the Västtrafik GTFS feed.
// Run in the DevTools console on a tab open at https://opendata.samtrafiken.se/
// Uses ONE of your monthly downloads. Paste your key below; never share it.
(async () => {
  const KEY = 'PASTE_YOUR_KEY_HERE';
  const BUSES = false;    // true = also Göteborg city buses (bigger file)
  const DAY_FROM = 6 * 3600, DAY_TO = 20 * 3600; // typical times: trips starting 06:00–20:00
  const inCity = s => s && s.la > 57.60 && s.la < 57.83 && s.lo > 11.75 && s.lo < 12.16;

  console.log('Downloading vt.zip …');
  const res = await fetch(`/gtfs/vt/vt.zip?key=${KEY}`);
  if (!res.ok) throw new Error('Download failed: HTTP ' + res.status);
  const buf = new Uint8Array(await res.arrayBuffer());
  const dv = new DataView(buf.buffer);

  // ZIP central directory
  let e = buf.length - 22;
  while (dv.getUint32(e, true) !== 0x06054b50) e--;
  const count = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const files = {};
  for (let i = 0; i < count; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    files[new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl))] = { method, csize, off };
    p += 46 + nl + xl + cl;
  }

  const split = l => {
    if (!l.includes('"')) return l.split(',');
    const out = []; let cur = '', q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (c === ',' && !q) { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur); return out;
  };

  // Stream one file, row by row: onRow(columns, headerIndex, rawLine)
  async function table(name, onRow) {
    const f = files[name]; if (!f) throw new Error('Missing ' + name);
    const start = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true);
    let s = new Blob([buf.subarray(start, start + f.csize)]).stream();
    if (f.method === 8) s = s.pipeThrough(new DecompressionStream('deflate-raw'));
    const r = s.pipeThrough(new TextDecoderStream()).getReader();
    let rest = '', H = null;
    const line = l => {
      l = l.replace(/\r$/, ''); if (!l) return;
      if (!H) { H = Object.fromEntries(split(l.replace(/^\uFEFF/, '')).map((h, i) => [h, i])); return; }
      onRow(l, H);
    };
    for (;;) {
      const { value, done } = await r.read(); if (done) break;
      const parts = (rest + value).split('\n'); rest = parts.pop();
      for (const l of parts) line(l);
    }
    line(rest);
  }
  const secs = t => { const [h, m, s] = t.split(':').map(Number); return h * 3600 + m * 60 + s; };

  console.log('Reading routes, trips, stops …');
  const routes = new Map();
  await table('routes.txt', (l, H) => { const c = split(l); const ty = c[H.route_type], tram = ty === '900' || ty === '0', bus = ty === '3' || ty === '700';
    if (tram || (BUSES && bus)) routes.set(c[H.route_id], { ref: c[H.route_short_name], type: tram ? 'Tram' : 'Bus' }); });
  const trips = new Map();
  await table('trips.txt', (l, H) => { const c = split(l); const r = routes.get(c[H.route_id]); if (r) trips.set(c[H.trip_id], { r: r.ref, type: r.type, d: c[H.direction_id], st: [] }); });
  const stops = new Map();
  await table('stops.txt', (l, H) => { const c = split(l); stops.set(c[H.stop_id], { n: c[H.stop_name], la: +c[H.stop_lat], lo: +c[H.stop_lon] }); });
  console.log(`${routes.size} routes, ${trips.size} trips. Reading stop_times (the big one) …`);

  await table('stop_times.txt', (l, H) => {
    const k = l.indexOf(','), t = trips.get(H.trip_id === 0 ? l.slice(0, k) : split(l)[H.trip_id]);
    if (!t) return;
    const c = split(l);
    t.st.push([+c[H.stop_sequence], c[H.stop_id], secs(c[H.arrival_time] || c[H.departure_time])]);
  });

  // Group trips by line + direction + stop pattern
  const groups = new Map();
  for (const t of trips.values()) {
    if (t.st.length < 2) continue;
    t.st.sort((a, b) => a[0] - b[0]);
    if (!t.st.every(([, id]) => inCity(stops.get(id)))) continue; // only lines that stay in Göteborg
    const names = []; const times = []; const ids = [];
    for (const [, id, s] of t.st) {
      const n = stops.get(id)?.n || id;
      if (names[names.length - 1] === n) continue; // same stop twice in a row (terminus platforms)
      names.push(n); times.push(s); ids.push(id);
    }
    const key = t.type + '|' + t.r + '|' + t.d, pat = names.join('>');
    if (!groups.has(key)) groups.set(key, new Map());
    const g = groups.get(key);
    if (!g.has(pat)) g.set(pat, { names, ids, runs: [] });
    g.get(pat).runs.push(times);
  }

  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
  const out = { feed: '', stops: {}, lines: {} }, pos = {};
  await table('feed_info.txt', (l, H) => { out.feed = split(l)[H.feed_version]; });

  for (const [key, g] of groups) {
    const [type, ref] = key.split('|');
    const pats = [...g.values()], most = Math.max(...pats.map(p => p.runs.length));
    // the main pattern: the longest one that runs at least 30% as often as the most common one
    const main = pats.filter(p => p.runs.length >= most * 0.3).sort((a, b) => b.names.length - a.names.length || b.runs.length - a.runs.length)[0];
    let runs = main.runs.filter(r => r[0] >= DAY_FROM && r[0] < DAY_TO);
    if (!runs.length) runs = main.runs;
    const gaps = main.names.slice(1).map((_, i) => median(runs.map(r => r[i + 1] - r[i])));
    main.ids.forEach((id, i) => { const s = stops.get(id); if (s) (pos[main.names[i]] ||= []).push([s.la, s.lo]); });
    (out.lines[type === 'Tram' ? ref : 'bus ' + ref] ||= []).push({ type, to: main.names[main.names.length - 1], s: main.names, g: gaps, trips: runs.length });
  }
  for (const [n, ps] of Object.entries(pos))
    out.stops[n] = [+(ps.reduce((a, p) => a + p[0], 0) / ps.length).toFixed(5), +(ps.reduce((a, p) => a + p[1], 0) / ps.length).toFixed(5)];

  const json = JSON.stringify(out);
  console.table(Object.entries(out.lines).map(([ref, ds]) => ({ line: ref, directions: ds.map(d => `→ ${d.to} (${d.s.length} stops, ${Math.round(d.g.reduce((a, b) => a + b, 0) / 60)} min)`).join('   ') })));
  console.log(`Done: ${Object.keys(out.lines).length} lines, ${Object.keys(out.stops).length} stops, ${(json.length / 1024).toFixed(0)} KB.`);

  // Hand it over: a file download, plus the clipboard when the console allows it
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = `lastseen-trams-${out.feed || 'vt'}.json`; a.click();
  try { copy(json); console.log('Also copied to the clipboard.'); } catch (_) {}
})();
