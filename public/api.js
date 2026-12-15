/* Last Seen: where sightings are stored.
   On Netlify it talks to /api/sightings (netlify/functions/sightings.mjs, backed by Netlify Blobs).
   Anywhere else (a local file, a preview) it falls back to a stand-in kept in this browser,
   so both pages still work end to end. The stand-in's password is "password". */
const API=(()=>{
 const URL='/api/sightings',MKEY='lastseen.mock.v1',MPASS='password',DAY=864e5;
 let mode=null,bc=null;const subs=[];
 try{bc=new BroadcastChannel('lastseen.mock');bc.onmessage=()=>subs.forEach(f=>f())}catch(e){}
 addEventListener('storage',e=>{if(e.key===MKEY)subs.forEach(f=>f())});
 async function detect(){
  if(mode)return mode;
  try{const r=await fetch(URL,{headers:{accept:'application/json'},cache:'no-store'});
   mode=r.ok&&(r.headers.get('content-type')||'').includes('json')?'net':'mock'}catch(e){mode='mock'}
  return mode}
 // the stand-in
 const mget=()=>{try{const d=JSON.parse(localStorage.getItem(MKEY));return Array.isArray(d)?d:[]}catch(e){return[]}};
 const mset=l=>{try{localStorage.setItem(MKEY,JSON.stringify(l))}catch(e){}try{bc&&bc.postMessage(1)}catch(e){}};
 const k=s=>String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 function mpost(key,b){
  if(key!==MPASS)return{status:401};if(b.check)return{status:200};
  const t=Date.now(),l=mget().filter(r=>t-r.postedAt<DAY);
  if(b.miss){return{status:200}}
  if(l.some(r=>k(r.raw)===k(b.raw)))return{status:409};
  const r={id:Math.random().toString(36).slice(2,10),raw:String(b.raw).slice(0,500),seenAt:Math.max(t-30*60000,Math.min(t,+b.seenAt||t)),postedAt:t};
  l.push(r);mset(l);return{status:201,body:r}}
 return{
  /** sightings posted in the last 20 minutes: [{id, raw, seenAt, postedAt}] */
  async list(){
   if(await detect()==='net'){const r=await fetch(URL,{cache:'no-store'});if(!r.ok)throw new Error(r.status);return(await r.json()).sightings||[]}
   const t=Date.now();return mget().filter(r=>t-r.postedAt<20*60000)},
  /** post a message. Answers {status}: 201 posted, 401 wrong key, 409 already posted, 400 bad text */
  async post(key,body){
   if(await detect()==='net'){
    const r=await fetch(URL,{method:'POST',headers:{'content-type':'application/json','x-post-key':key},body:JSON.stringify(body)});
    let j=null;try{j=await r.json()}catch(e){}return{status:r.status,body:j}}
   return mpost(key,body)},
  /** is this key right? */
  async check(key){return(await this.post(key,{check:true})).status===200},
  onChange(f){subs.push(f)},
  get mode(){return mode}
 }})();
