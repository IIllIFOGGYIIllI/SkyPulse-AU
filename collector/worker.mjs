/**
 * SkyPulse independent RFS incident collection PILOT.
 * Intentionally separate from the alert Worker; no subscriptions, personal data,
 * arbitrary URL proxy, notification calls, or production app routing.
 */
export const SOURCE="https://www.rfs.nsw.gov.au/feeds/majorIncidents.json";
const KEY="rfs-incident-pilot-v1", MAX_BYTES=1000000, MAX_AGE=90*60000;
const ORIGIN="https://iillifoggyiilli.github.io";
const base={source:SOURCE,scope:"NSW RFS published incident locations; not warning polygons or an all-clear.",
 attribution:"© State of New South Wales (NSW Rural Fire Service). For current information go to www.rfs.nsw.gov.au."};
const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{
 "content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":ORIGIN,
 "x-content-type-options":"nosniff"}});
const point=p=>Array.isArray(p)&&p.length>=2&&typeof p[0]==="number"&&typeof p[1]==="number"&&
 Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=110&&p[0]<=155&&p[1]>=-45&&p[1]<=-8?[p[0],p[1]]:null;
function pointOf(g){
 if(g?.type==="Point")return point(g.coordinates);
 if(g?.type==="GeometryCollection"&&Array.isArray(g.geometries)){
  const p=g.geometries.find(x=>x?.type==="Point");return p?point(p.coordinates):null;
 }
 return null;
}
export function normalise(doc,now){
 if(doc?.type!=="FeatureCollection"||!Array.isArray(doc.features)||doc.features.length>3000)
  throw Error("Unexpected GeoJSON document");
 const features=[];let omitted=0;
 for(const f of doc.features){
  const p=pointOf(f?.geometry);
  if(!p){omitted++;continue;}
  const props=f.properties||{},id=String(f.id||props.guid||props.id||props.link||"").slice(0,200);
  if(!id){omitted++;continue;}
  const properties={};
  for(const k of ["title","name","incidentName","eventName","category","status","guid","id","location","updated","pubDate","date","type"]){
   if(typeof props[k]==="string")properties[k]=props[k].slice(0,400);
  }
  features.push({type:"Feature",id,geometry:{type:"Point",coordinates:p},properties});
 }
 return {...base,retrieved_at:new Date(now).toISOString(),attempted_at:new Date(now).toISOString(),
  features,source_record_count:doc.features.length,omitted_records:omitted,geometry_scope:"Point coordinates only; published area geometry and incident description details are not included.",
  pilot:true};
}
async function bodyBounded(res){
 const n=Number(res.headers.get("content-length")||0);if(n>MAX_BYTES)throw Error("Source size exceeds pilot limit");
 if(!res.body)throw Error("Empty body");
 const reader=res.body.getReader(),chunks=[];let total=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;
   if(total>MAX_BYTES){await reader.cancel();throw Error("Source size exceeds pilot limit");}chunks.push(value);}
 }finally{reader.releaseLock();}
 const all=new Uint8Array(total);let at=0;for(const c of chunks){all.set(c,at);at+=c.length;}
 return JSON.parse(new TextDecoder().decode(all));
}
export async function collect(env,fetcher=fetch,now=Date.now){
 const attempted=now();
 let result;
 try{
  const r=await fetcher(SOURCE,{headers:{accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error("Source HTTP "+r.status);
  result=normalise(await bodyBounded(r),now());
 }catch(e){
  console.warn("RFS collector unavailable:",String(e).slice(0,150));
  result={...base,pilot:true,retrieved_at:null,attempted_at:new Date(attempted).toISOString(),features:[],
   error:"Source unavailable; check official NSW RFS."};
 }
 // One bounded write per cron invocation, including failures. Never freshen old data.
 await env.SNAPSHOTS.put(KEY,JSON.stringify(result),{expirationTtl:86400});
 return result;
}
export async function readSnapshot(env,now=Date.now()){
 let saved=null;
 try{saved=await env.SNAPSHOTS.get(KEY,{type:"json"});}catch{}
 const t=Date.parse(saved?.retrieved_at),age=now-t;
 if(!saved||saved.error||!Array.isArray(saved.features)||!Number.isFinite(t)||age<0||age>MAX_AGE)
  return {...base,pilot:true,retrieved_at:null,attempted_at:saved?.attempted_at||null,
   last_retrieved_at:Number.isFinite(t)?saved.retrieved_at:null,features:[],error:"No verified fresh pilot snapshot; consult NSW RFS."};
 return saved;
}
export default {
 async scheduled(_event,env,ctx){ctx.waitUntil(collect(env));},
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(request.method!=="GET")return respond({error:"Method not allowed"},405);
  if(path!=="/health"&&path!=="/data/rfs-pilot.json")return respond({error:"Not found"},404);
  const data=await readSnapshot(env);
  if(path==="/health")return respond({pilot:true,source:SOURCE,available:!data.error,retrieved_at:data.retrieved_at,
   attempted_at:data.attempted_at,records:data.error?null:data.features.length,
   omitted_records:data.omitted_records??null,production_routing:false,guaranteed_delivery:false});
  return respond(data,data.error?503:200);
 }
};
