/* Keeps the app on the phone so it opens at once, even on weak data.
   The app's own files come from the phone first; fresh copies are fetched a few seconds later,
   all together, and are used from the next opening. Sightings (/api) always come from the network. */
const SHELL=['/','/core.js','/api.js','/r8k2xq7m/'],C='controlante-shell',F='controlante-fonts';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
let pending=null;
function refresh(){ // all files in one go, so a page never mixes old and new files
 if(pending)return pending;
 pending=new Promise(r=>setTimeout(r,8000)).then(()=>Promise.all(SHELL.map(u=>fetch(u,{cache:'no-cache'}).then(r=>{if(!r.ok)throw 0;return[u,r]}))))
  .then(rs=>caches.open(C).then(c=>Promise.all(rs.map(([u,r])=>c.put(u,r))))).catch(()=>{}).finally(()=>{pending=null});
 return pending}
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
 if(u.origin===location.origin){
  const key=r.mode==='navigate'&&u.pathname==='/index.html'?'/':u.pathname;
  if(!SHELL.includes(key))return; // /api and the admin page: straight to the network
  e.respondWith(caches.match(key,{cacheName:C}).then(hit=>hit||fetch(r)));
  if(r.mode==='navigate')e.waitUntil(refresh());return}
 if(u.host==='fonts.googleapis.com'||u.host==='fonts.gstatic.com')
  e.respondWith(caches.open(F).then(c=>c.match(r).then(hit=>hit||fetch(r).then(res=>{c.put(r,res.clone());return res}))));
});
