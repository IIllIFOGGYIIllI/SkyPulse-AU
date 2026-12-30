/* NSW source adapter. Production routing remains off until live compatibility and resource review. */
(function(root){
"use strict";
const ENABLE_COLLECTOR=false;
const HOST="https://skypulse-au-collector.foggy-streams248.workers.dev",MAX=90*60000;
const defs={
 "rfs.json":["rfs-pilot.json","features","https://www.rfs.nsw.gov.au/feeds/majorIncidents.json"],
 "rfs-alerts.json":["rfs-alerts-pilot.json","alerts","https://www.rfs.nsw.gov.au/feeds/IncidentAlerts.xml"],
 "fdr.json":["fdr-pilot.json","districts","https://www.rfs.nsw.gov.au/feeds/fdrToban.xml"]
};
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
const coord=(p,latFirst=false)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
 (latFirst?p[0]:p[1])>=-45&&(latFirst?p[0]:p[1])<=-8&&(latFirst?p[1]:p[0])>=110&&(latFirst?p[1]:p[0])<=155;
function ring(r,latFirst=false,max=5001){
 if(!Array.isArray(r)||r.length<4||r.length>max||!r.every(p=>coord(p,latFirst)))return false;
 const a=r[0],b=r[r.length-1];return a[0]===b[0]&&a[1]===b[1]&&new Set(r.map(p=>p.join(","))).size>=3;
}
const polygon=p=>Array.isArray(p)&&p.length>=1&&p.length<=12&&p.every(r=>ring(r));
function geometry(g,depth=0){
 if(!obj(g)||depth>4)return false;
 if(g.type==="Point")return coord(g.coordinates);
 if(g.type==="Polygon")return polygon(g.coordinates);
 if(g.type==="MultiPolygon")return Array.isArray(g.coordinates)&&g.coordinates.length>=1&&g.coordinates.length<=35&&g.coordinates.every(polygon);
 if(g.type==="GeometryCollection")return Array.isArray(g.geometries)&&g.geometries.length>=1&&g.geometries.length<=45&&g.geometries.every(p=>geometry(p,depth+1));
 return false;
}
const instant=s=>typeof s==="string"&&/T.*(?:Z|[+-]\d\d:\d\d)$/i.test(s)?Date.parse(s):NaN;
const format=new Intl.DateTimeFormat("en-GB",{timeZone:"Australia/Sydney",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const months=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
function updatedAt(raw,now){
 if(typeof raw!=="string")return null;
 const m=raw.trim().match(/^(\d{1,2})[ /]([A-Za-z]{3,9}|\d{1,2})[ /](\d{4})\s+(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
 if(!m)return null;
 let [,d,mon,y,h,min,ampm]=m;d=+d;y=+y;h=+h;min=+min;mon=/^\d+$/.test(mon)?+mon:months.indexOf(mon.slice(0,3).toLowerCase())+1;
 if(y<2000||y>2100||mon<1||mon>12||d<1||d>31||min>59||h>23||ampm&&(h<1||h>12))return null;
 if(ampm)h=h%12+(ampm.toUpperCase()==="PM"?12:0);
 const nominal=Date.UTC(y,mon-1,d,h,min),valid=[];
 for(const offset of [10,11]){
  const t=nominal-offset*3600000;if(t>now+15*60000)continue;
  const p=Object.fromEntries(format.formatToParts(t).map(v=>[v.type,v.value]));
  if(+p.year===y&&+p.month===mon&&+p.day===d&&+p.hour===h&&+p.minute===min)valid.push(t);
 }
 return valid.length===1?new Date(valid[0]).toISOString():null;
}
function assess(file,d,now=Date.now(),cloud=false){
 const def=defs[file];if(!def||!obj(d)||d.error||!Array.isArray(d[def[1]]))return {ok:false,reason:"Invalid or unavailable feed"};
 const age=now-instant(d.retrieved_at);if(!Number.isFinite(age)||age<0||age>MAX)return {ok:false,reason:"Stale or invalid timestamp"};
 if(file==="fdr.json"&&!d.districts.length)return {ok:false,reason:"No districts"};
 if(!cloud)return {ok:true,age};
 if(d.schema!==2||d.source!==def[2]||d.pilot!==true)return {ok:false,reason:"Unexpected collector schema/source"};
 if(file==="rfs.json"&&(d.omitted_records!==0||d.degraded_geometry_records!==0||d.source_record_count!==d.features.length||
  d.features.length>3000||!d.features.every(f=>obj(f)&&f.type==="Feature"&&geometry(f.geometry)&&obj(f.properties)&&obj(f.properties.details))))
  return {ok:false,reason:"Incomplete incident geometry or details"};
 if(file==="rfs-alerts.json"&&(d.rejected_polygons!==0||!Array.isArray(d.cancellations)||d.alerts.length>3000||
  !d.alerts.every(a=>obj(a)&&a.status==="Actual"&&["Alert","Update"].includes(a.message_type)&&typeof a.id==="string"&&a.id&&
  typeof a.headline==="string"&&a.headline&&Number.isFinite(instant(a.sent))&&(!a.expires||Number.isFinite(instant(a.expires)))&&
  Array.isArray(a.polygons)&&a.polygons.length<=12&&a.polygons.every(p=>ring(p,true,3001))&&!a.geometry_incomplete)||
  !d.cancellations.every(c=>obj(c)&&typeof c.id==="string"&&c.id&&Number.isFinite(instant(c.sent)))))
  return {ok:false,reason:"Incomplete CAP geometry or records"};
 if(file==="fdr.json"&&(d.districts.length!==21||new Set(d.districts.map(x=>x?.name)).size!==21||
  !d.districts.every(x=>obj(x)&&typeof x.name==="string"&&x.name.trim()&&typeof x.rating_today==="string"&&typeof x.rating_tomorrow==="string"&&
  [true,false,null].includes(x.ban_today)&&[true,false,null].includes(x.ban_tomorrow))))
  return {ok:false,reason:"Incomplete fire district coverage"};
 return {ok:true,age};
}
function tag(file,d,via,now,reason=""){
 const out={...d,transport:via,transport_label:via==="collector"?"Cloudflare Collector":"GitHub Pages Snapshot",fallback_reason:reason};
 if(via==="collector"&&file==="rfs.json")out.features=d.features.map(f=>{
  const details={...f.properties.details},t=updatedAt(details.updated,now);if(t)details.updated_at=t;
  return {...f,properties:{...f.properties,details}};
 });
 if(via==="collector"&&file==="rfs-alerts.json")out.alerts=d.alerts.filter(a=>!a.expires||instant(a.expires)>now);
 return out;
}
function createReader({enabled=false,fetcher=(...a)=>fetch(...a),now=Date.now}={}){
 const pending=new Map();
 async function request(url,ms){
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),ms);
  try{const r=await fetcher(url,{signal:c.signal,cache:"no-store",credentials:"omit"});if(!r.ok)throw Error("HTTP "+r.status);return await r.json();}
  finally{clearTimeout(timer);}
 }
 async function run(file){
  const def=defs[file];if(!def)throw Error("Unsupported emergency feed");
  const pages=()=>request("./data/"+file+"?cache="+now(),9000);
  if(!enabled)return tag(file,await pages(),"pages",now());
  let a=null,b=null,x={ok:false,reason:"Collector request failed"},y={ok:false};
  try{a=await request(HOST+"/data/"+def[0],4500);x=assess(file,a,now(),true);}catch{}
  if(x.ok&&x.age<=30*60000)return tag(file,a,"collector",now());
  try{b=await pages();y=assess(file,b,now());}catch{}
  if(x.ok)x=assess(file,a,now(),true);if(y.ok)y=assess(file,b,now());
  if(y.ok&&(!x.ok||y.age<x.age))return tag(file,b,"pages",now(),x.ok?"Collector delayed; newer Pages snapshot":x.reason);
  if(x.ok)return tag(file,a,"collector",now());
  throw Error("Neither verified NSW snapshot is available");
 }
 return {read(file){if(!pending.has(file))pending.set(file,run(file).finally(()=>pending.delete(file)));return pending.get(file);}};
}
async function verifyCollector({fetcher=(...a)=>fetch(...a),now=Date.now}={}){
 // One read per collector feed. The same received response is supplied to the
 // isolated production adapter for its selection test; no duplicate request.
 const names={"rfs.json":"RFS Incidents","rfs-alerts.json":"CAP Warnings","fdr.json":"Fire Danger & Bans"};
 return Promise.all(Object.entries(defs).map(async ([file,def])=>{
  const url=HOST+"/data/"+def[0];
  let response=null,raw=null,check={ok:false,reason:"Collector request unavailable"};
  try{
   const r=await fetcher(url,{signal:AbortSignal.timeout(8000),cache:"no-store",credentials:"omit"});
   if(!r.ok)throw Error("HTTP "+r.status);
   raw=await r.json();check=assess(file,raw,now(),true);
   response=new Response(JSON.stringify(raw),{status:200,headers:{"content-type":"application/json"}});
  }catch(e){check={ok:false,reason:String(e.message||e).slice(0,120)};}
  const reader=createReader({enabled:true,now,fetcher:async(u,options)=>{
   if(u===url){if(response)return response.clone();throw Error("Collector test failed");}
   return fetcher(u,options);
  }});
  let delivery="Unavailable";
  try{delivery=(await reader.read(file)).transport_label;}catch{}
  return {name:names[file],file,ok:check.ok,reason:check.reason||null,records:check.ok?raw[def[1]].length:null,retrieved_at:check.ok?raw.retrieved_at:null,delivery};
 }));
}
const api={enabled:ENABLE_COLLECTOR,read:createReader({enabled:ENABLE_COLLECTOR}).read,createReader,assess,updatedAt,verifyCollector,HOST};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.SkyPulseEmergency=api;
})(typeof window!=="undefined"?window:globalThis);
