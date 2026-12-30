import assert from "node:assert/strict";
import worker,{collect,collectFeed,normalise,readSnapshot,readFeed,SOURCE} from "./worker.mjs";
import {geometry,detailsFromDescription} from "./incident.mjs";
import {warnings,fireDanger} from "./xml.mjs";
const now=Date.parse("2026-12-30T12:00:00Z");
const p=[[151.3,-32.8],[151.4,-32.8],[151.4,-32.7],[151.3,-32.7]];
const fixture={type:"FeatureCollection",features:[
 {type:"Feature",id:"fixture",geometry:{type:"GeometryCollection",geometries:[{type:"Point",coordinates:[151.3,-32.8]},{type:"Polygon",coordinates:[p]}]},properties:{title:"Synthetic fixture",description:"STATUS: Under control<br/>SIZE: 93 ha<br/>LOCATION: A &amp; B<br/>UPDATED: 30 Dec 2026 09:00<script>ignored</script>"}},
 {id:"unmapped",geometry:{type:"Polygon",coordinates:[]},properties:{}},
 {id:"degraded",geometry:{type:"GeometryCollection",geometries:[{type:"Point",coordinates:[151.2,-32.9]},{type:"Polygon",coordinates:[[[151,-32],[0,0],[152,-32]]]}]},properties:{}}
]};
const result=normalise(fixture,now);
assert.equal(result.features.length,2);assert.equal(result.omitted_records,1);assert.equal(result.degraded_geometry_records,1);
assert.equal(result.area_records,1);assert.equal(result.detailed_records,1);assert.equal(result.schema,2);
assert.deepEqual(result.features[0].geometry.geometries[1].coordinates[0],[...p,p[0]]);
assert.equal(result.features[0].properties.details.location,"A & B");assert.equal(result.features[0].properties.details.size,"93 ha");
assert.equal(result.features[0].properties.description,undefined);
assert.equal(geometry({type:"Polygon",coordinates:[p,[[151,-32],[0,0],[152,-32]]]}),null);
assert.equal(geometry({type:"Polygon",coordinates:[[[151,-32],[152,-32],[153,-32]]]}),null);
assert.deepEqual(detailsFromDescription("<script>STATUS: false</script>"),{});
assert.throws(()=>normalise({features:[]},now));
assert.throws(()=>normalise({type:"FeatureCollection",features:Array(3001).fill({})},now));
const edxl=(payload="",status="Actual",kind="Report")=>'<EDXLDistribution xmlns="urn:oasis:names:tc:emergency:EDXL:DE:1.0"><distributionID>fixture</distributionID><senderID>fixture</senderID><dateTimeSent>2026-12-30T11:00:00Z</dateTimeSent><distributionStatus>'+status+'</distributionStatus><distributionType>'+kind+'</distributionType><combinedConfidentiality>UNCLASSIFIED</combinedConfidentiality>'+payload+'</EDXLDistribution>';
const cap=(polygon="-32.8,151.3 -32.8,151.4 -32.7,151.4",kind="Alert",expiry="2026-12-31T12:00:00Z")=>'<contentObject><xmlContent><embeddedXMLContent><alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>fixture</identifier><status>Actual</status><msgType>'+kind+'</msgType><sent>2026-12-30T11:00:00Z</sent><info><event>Watch and Act - Bush Fire</event><headline>Synthetic warning</headline><expires>'+expiry+'</expires><area><areaDesc>Fixture district</areaDesc><polygon>'+polygon+'</polygon></area></info></alert></embeddedXMLContent></xmlContent></contentObject>';
assert.equal(warnings(edxl(),now).alerts.length,0);assert.equal(warnings("",now).alerts.length,0);
assert.equal(warnings(edxl(cap()),now).alerts[0].polygons[0].length,4);
assert.equal(warnings(edxl(cap()),now).alerts[0].alert_level,"Watch and Act");
assert.equal(warnings(edxl(cap("-32.8,151.3 invalid -32.7,151.4")),now).alerts[0].polygons.length,0);
assert.equal(warnings(edxl(cap("-32.8,151.3 invalid -32.7,151.4")),now).rejected_polygons,1);
assert.equal(warnings(edxl(cap(undefined,"Cancel"),"Actual","Cancel"),now).cancellations.length,1);
assert.equal(warnings(edxl(cap(undefined,"Alert","2026-12-30T10:00:00Z")),now).alerts.length,0);
for(const xml of [edxl("","Test"),edxl("","Actual","Cancel"),edxl("<contentObject/>"),edxl(cap()+"<contentObject/>"),"<html/>","<!DOCTYPE a><alerts/>","<alerts><alert/></alerts>","<alerts>error</alerts>"]){
 assert.throws(()=>warnings(xml,now));
}
const fdr='<FireDangerMap><District><Name>Greater Hunter</Name><DangerLevelToday>High</DangerLevelToday><DangerLevelTomorrow>Extreme</DangerLevelTomorrow><FireBanToday>No</FireBanToday><FireBanTomorrow>Yes</FireBanTomorrow></District></FireDangerMap>';
assert.equal(fireDanger(fdr).districts[0].ban_today,false);assert.equal(fireDanger(fdr).districts[0].ban_tomorrow,true);
assert.throws(()=>fireDanger("<FireDangerMap/>"));assert.throws(()=>fireDanger("<html/>"));
const store=new Map();let writes=0;
const env={SNAPSHOTS:{put:async(k,v)=>{store.set(k,JSON.parse(v));writes++;},get:async k=>store.get(k)||null}};
await collect(env,async url=>{assert.equal(url,SOURCE);return new Response(JSON.stringify(fixture));},()=>now);
await collectFeed("warnings",env,async()=>new Response(edxl()),()=>now);
await collectFeed("danger",env,async()=>new Response(fdr),()=>now);
assert.equal(writes,3);
assert.equal((await readSnapshot(env,now+60000)).features.length,2);
assert.equal((await readFeed("warnings",env,now)).alerts.length,0);
assert.equal((await readFeed("danger",env,now)).districts[0].name,"Greater Hunter");
assert.ok((await readSnapshot(env,now+91*60000)).error);assert.ok((await readSnapshot(env,now-1)).error);
await collect(env,async()=>new Response("blocked",{status:403}),()=>now+60000);
assert.equal(writes,4);assert.equal((await readSnapshot(env,now+60000)).retrieved_at,null);
assert.equal((await readFeed("danger",env,now+60000)).districts.length,1);
const req=path=>new Request("https://pilot.example"+path);
const empty={SNAPSHOTS:{get:async()=>null}};
let r=await worker.fetch(req("/health"),empty),h=await r.json();
assert.equal(h.available,false);assert.equal(h.production_routing,false);assert.equal(h.collector_schema,2);
assert.deepEqual(Object.keys(h.feeds),["incidents","warnings","danger"]);
assert.equal((await worker.fetch(req("/data/rfs-pilot.json"),empty)).status,503);
assert.equal((await worker.fetch(req("/data/fdr-pilot.json"),empty)).status,503);
assert.equal((await worker.fetch(req("/data/rfs-alerts-pilot.json"),empty)).status,503);
assert.equal((await worker.fetch(req("/proxy?url=https://example.com"),empty)).status,404);
assert.equal((await worker.fetch(new Request("https://pilot.example/health",{method:"POST"}),empty)).status,405);
console.log("Independent RFS collector v2: incident geometry, structured details, EDXL/CAP, district bans, independent failure/expiry and read-only routes PASSED.");
