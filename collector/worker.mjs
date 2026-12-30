/** Independent NSW RFS collector — shadow mode, no production or push routing. */
import {incidents} from "./incident.mjs";
import {fireDanger,warnings} from "./xml.mjs";
export const SOURCE="https://www.rfs.nsw.gov.au/feeds/majorIncidents.json";
const CAP="https://www.rfs.nsw.gov.au/feeds/IncidentAlerts.xml",FDR="https://www.rfs.nsw.gov.au/feeds/fdrToban.xml";
const MAX_AGE=90*60000, ORIGIN="https://iillifoggyiilli.github.io",SCHEMA=2;
const feeds={
 incidents:{source:SOURCE,key:"rfs-incident-pilot-v1",field:"features",limit:1000000,parse:(s)=>incidents(JSON.parse(s)),accept:"application/json"},
 warnings:{source:CAP,key:"rfs-cap-pilot-v2",field:"alerts",limit:1000000,parse:warnings,accept:"application/xml,text/xml"},
 danger:{source:FDR,key:"rfs-fdr-pilot-v2",field:"districts",limit:200000,parse:fireDanger,accept:"application/xml,text/xml"}
};
const paths={"/data/rfs-pilot.json":"incidents","/data/rfs-alerts-pilot.json":"warnings","/data/fdr-pilot.json":"danger"};
const schedules={"*/15 * * * *":"incidents","5,20,35,50 * * * *":"danger","10,25,40,55 * * * *":"warnings"};
const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{
 "content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":ORIGIN,"x-content-type-options":"nosniff"}});
const iso=t=>new Date(t).toISOString();
const base=(feed)=>({schema:SCHEMA,pilot:true,source:feed.source,
 attribution:"© State of New South Wales (NSW Rural Fire Service). For current information go to www.rfs.nsw.gov.au.",
 warning:"Public source snapshot, not an all-clear. Check official NSW RFS."});
export function normalise(doc,now){
 return {...base(feeds.incidents),retrieved_at:iso(now),attempted_at:iso(now),...incidents(doc)};
}
async function bodyBounded(res,limit){
 const n=Number(res.headers.get("content-length")||0);if(n>limit)throw Error("Source exceeds size limit");
 if(!res.body)throw Error("Missing response body");
 const reader=res.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let total=0,text="";
 try{
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;
   if(total>limit){await reader.cancel();throw Error("Source exceeds size limit");}
   text+=decoder.decode(value,{stream:true});}
  text+=decoder.decode();
 }finally{reader.releaseLock();}
 return {text,bytes:total};
}
export async function collectFeed(kind,env,fetcher=fetch,now=Date.now){
 const feed=feeds[kind];if(!feed)throw Error("Unknown feed");
 const attempted=now();let result;
 try{
  const r=await fetcher(feed.source,{headers:{accept:feed.accept},redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error("Source HTTP "+r.status);
  const body=await bodyBounded(r,feed.limit),retrieved=now(),parsed=feed.parse(body.text,retrieved);
  result={...base(feed),...parsed,retrieved_at:iso(retrieved),attempted_at:iso(attempted),source_bytes:body.bytes};
 }catch(e){
  console.warn("RFS "+kind+" unavailable:",String(e).slice(0,150));
  result={...base(feed),retrieved_at:null,attempted_at:iso(attempted),[feed.field]:[],error:"Source unavailable; check official NSW RFS."};
 }
 let payload=JSON.stringify(result);
 if(payload.length>2000000){
  result={...base(feed),retrieved_at:null,attempted_at:iso(attempted),[feed.field]:[],error:"Snapshot exceeds storage guard; check official NSW RFS."};
  payload=JSON.stringify(result);
 }
 // One write per invocation; no cross-feed clearing and no stale timestamp renewal.
 await env.SNAPSHOTS.put(feed.key,payload,{expirationTtl:86400});
 console.log("RFS collector",kind,result.error?"unavailable":"retrieved",result.error?null:result[feed.field].length,"source bytes",result.source_bytes??null);
 return result;
}
export const collect=(env,fetcher=fetch,now=Date.now)=>collectFeed("incidents",env,fetcher,now);
export async function readFeed(kind,env,now=Date.now()){
 const feed=feeds[kind];let saved=null,readError=false;
 try{saved=await env.SNAPSHOTS.get(feed.key,{type:"json"});}catch{readError=true;}
 const t=Date.parse(saved?.retrieved_at),age=now-t;
 if(!saved||saved.error||saved.source!==feed.source||!Array.isArray(saved[feed.field])||!Number.isFinite(t)||age<0||age>MAX_AGE)
  return {...base(feed),retrieved_at:null,attempted_at:saved?.attempted_at||null,last_retrieved_at:Number.isFinite(t)?saved.retrieved_at:null,
   [feed.field]:[],error:readError?"KV read unavailable":saved?.error||"No verified fresh pilot snapshot; consult NSW RFS."};
 // A previous point-only snapshot stays identifiable as schema 1 during rollout.
 return {...saved,schema:saved.schema??1};
}
export const readSnapshot=(env,now=Date.now())=>readFeed("incidents",env,now);
function state(kind,d){
 const field=feeds[kind].field;
 return {schema:d.schema,source:d.source,available:!d.error,retrieved_at:d.retrieved_at,attempted_at:d.attempted_at,
  records:d.error?null:d[field].length,source_bytes:d.source_bytes??null,source_record_count:d.source_record_count??null,
  omitted_records:d.omitted_records??null,degraded_geometry_records:d.degraded_geometry_records??null,area_records:d.area_records??null,
  detailed_records:d.detailed_records??null,rejected_polygons:d.rejected_polygons??null,error:d.error??null};
}
export default {
 async scheduled(event,env,ctx){
  const kind=schedules[event.cron];if(!kind)throw Error("Unknown collector trigger");
  ctx.waitUntil(collectFeed(kind,env));
 },
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(request.method!=="GET")return respond({error:"Method not allowed"},405);
  if(path==="/health"){
   const pairs=await Promise.all(Object.keys(feeds).map(async k=>[k,state(k,await readFeed(k,env))]));
   const status=Object.fromEntries(pairs);
   return respond({pilot:true,collector_schema:SCHEMA,...status.incidents,feeds:status,production_routing:false,guaranteed_delivery:false});
  }
  const kind=paths[path];if(!kind)return respond({error:"Not found"},404);
  const data=await readFeed(kind,env);return respond(data,data.error?503:200);
 }
};
