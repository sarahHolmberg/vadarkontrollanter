/* Controlante: where sightings, runners and points are stored.
   On Netlify it talks to /api/sightings and /api/admin (netlify/functions, backed by Netlify Blobs).
   Anywhere else (a local file, a preview) it falls back to a stand-in kept in this browser, so every page
   still works end to end. The stand-in's admin password is "admin". */
const API=(()=>{
 const S='/api/sightings',A='/api/admin',K={s:'controlante.mock.sightings',u:'controlante.mock.users',m:'controlante.mock.misses'},MADMIN='admin',DAY=864e5;
 let mode=null,bc=null;const subs=[];
 try{bc=new BroadcastChannel('controlante.mock');bc.onmessage=()=>subs.forEach(f=>f())}catch(e){}
 addEventListener('storage',e=>{if(e.key===K.s)subs.forEach(f=>f())});
 async function detect(){
  if(mode)return mode;
  try{const r=await fetch(S,{headers:{accept:'application/json'},cache:'no-store'});
   mode=r.ok&&(r.headers.get('content-type')||'').includes('json')?'net':'mock'}catch(e){mode='mock'}
  return mode}
 async function call(url,method,head,body){
  const r=await fetch(url,{method,cache:'no-store',headers:{'content-type':'application/json',...head},body:body?JSON.stringify(body):undefined});
  let j=null;try{j=await r.json()}catch(e){}return{status:r.status,body:j}}

 /* ---- the stand-in ---- */
 const get=k=>{try{const d=JSON.parse(localStorage.getItem(K[k]));return Array.isArray(d)?d:[]}catch(e){return[]}};
 const put=(k,l)=>{try{localStorage.setItem(K[k],JSON.stringify(l))}catch(e){}if(k==='s')try{bc&&bc.postMessage(1)}catch(e){}};
 const same=s=>String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const id=()=>Math.random().toString(36).slice(2,10);
 const pts=u=>({name:u.name,posts:u.posts||0,mult:+u.mult||0,total:Math.round((u.posts||0)*(+u.mult||0)*100)/100});
 const byCode=c=>{c=String(c||'').trim();return c.length>=4?get('u').find(u=>u.code===c):null};
 function mPost(code,b){
  const us=get('u'),u=us.find(x=>x.code===String(code||'').trim());if(!u||String(code).trim().length<4)return{status:401};
  if(b.me||b.check)return{status:200,body:pts(u)};
  const raw=String(b.raw||'').trim().slice(0,500);if(!raw)return{status:400};
  if(b.miss){const m=get('m');m.unshift({raw,t:Date.now(),by:u.name});put('m',m.slice(0,50));return{status:200}}
  const t=Date.now(),l=get('s').filter(r=>t-r.postedAt<DAY);
  if(l.some(r=>same(r.raw)===same(raw)))return{status:409};
  const r={id:id(),raw,seenAt:Math.max(t-30*60000,Math.min(t,+b.seenAt||t)),postedAt:t};
  l.push(r);put('s',l);u.posts=(u.posts||0)+1;put('u',us);return{status:201,body:{...r,me:pts(u)}}}
 function mAdmin(key,method,b){
  if(key!==MADMIN)return{status:401};
  const us=get('u');
  if(method==='GET')return{status:200,body:{users:us.map(u=>({id:u.id,created:u.created,...pts(u)})).sort((a,b)=>a.name.localeCompare(b.name)),misses:get('m')}};
  const code=v=>{v=String(v??'').trim();return v.length>=4?v:null},mult=v=>{v=Number(v);return isFinite(v)&&v>=0?Math.round(v*100)/100:null};
  if(b.action==='check')return{status:200};
  if(b.action==='create'){const n=String(b.name||'').trim(),c=code(b.code),m=mult(b.mult??1);
   if(!n||!c||m===null)return{status:400,body:{error:'name, a code of 4+ characters and a multiplier are needed'}};
   if(us.some(u=>u.code===c))return{status:409,body:{error:'code already used'}};
   us.push({id:id(),name:n,code:c,mult:m,posts:0,created:Date.now()});put('u',us);return{status:201}}
  const u=us.find(x=>x.id===b.id);if(!u)return{status:404,body:{error:'no such user'}};
  if(b.action==='update'){
   if(b.name!=null){const n=String(b.name).trim();if(!n)return{status:400,body:{error:'name'}};u.name=n}
   if(b.mult!=null){const m=mult(b.mult);if(m===null)return{status:400,body:{error:'multiplier'}};u.mult=m}
   if(b.code){const c=code(b.code);if(!c)return{status:400,body:{error:'the code needs 4+ characters'}};if(us.some(x=>x!==u&&x.code===c))return{status:409,body:{error:'code already used'}};u.code=c}
   put('u',us);return{status:200}}
  if(b.action==='delete'){put('u',us.filter(x=>x!==u));return{status:200}}
  return{status:400}}

 return{
  /** sightings posted in the last 20 minutes: [{id, raw, seenAt, postedAt}] */
  async list(){
   if(await detect()==='net'){const r=await fetch(S,{cache:'no-store'});if(!r.ok)throw new Error(r.status);return(await r.json()).sightings||[]}
   const t=Date.now();return get('s').filter(r=>t-r.postedAt<20*60000)},
  /** a runner posts, with their code. {status}: 201 posted, 401 unknown code, 409 already posted, 400 bad text */
  async post(code,body){return await detect()==='net'?call(S,'POST',{'x-user-code':code},body):mPost(code,body)},
  /** a runner's points: {status, body:{name, posts, mult, total}} — 401 if the code is unknown */
  async me(code){return this.post(code,{me:true})},
  /** the admin: GET (method 'GET') or an action (POST) */
  async admin(key,body){
   if(await detect()==='net')return call(A,body?'POST':'GET',{'x-admin-key':key},body);
   return mAdmin(key,body?'POST':'GET',body||{})},
  onChange(f){subs.push(f)},
  get mode(){return mode}
 }})();
