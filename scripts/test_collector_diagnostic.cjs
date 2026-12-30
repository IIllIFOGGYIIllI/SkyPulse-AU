const assert=require("node:assert/strict"),{verifyCollector,enabled,HOST}=require("../assets/emergency-data.js");
const now=Date.parse("2026-12-30T15:10:00Z"),retrieved_at=new Date(now-60000).toISOString();
const shared={schema:2,pilot:true,retrieved_at},fixtures={
 "rfs-pilot.json":{...shared,source:"https://www.rfs.nsw.gov.au/feeds/majorIncidents.json",features:[],source_record_count:0,omitted_records:0,degraded_geometry_records:0},
 "rfs-alerts-pilot.json":{...shared,source:"https://www.rfs.nsw.gov.au/feeds/IncidentAlerts.xml",alerts:[],cancellations:[],rejected_polygons:0},
 "fdr-pilot.json":{...shared,source:"https://www.rfs.nsw.gov.au/feeds/fdrToban.xml",districts:Array.from({length:21},(_,i)=>({name:"District "+i,rating_today:"High",rating_tomorrow:"High",ban_today:false,ban_tomorrow:null}))}
};
(async()=>{
 let calls=[],fail=false;
 const fetcher=async u=>{calls.push(u);const file=u.split("/").at(-1).split("?")[0];if(fail&&file==="rfs-pilot.json")throw Error("Fixture network failure");const d=file==="rfs.json"?{retrieved_at,features:[]}:fixtures[file];if(!d)throw Error("Unexpected "+u);return new Response(JSON.stringify(d));};
 let r=await verifyCollector({fetcher,now:()=>now});
 assert.equal(enabled,false);assert.equal(calls.length,3);assert.ok(calls.every(u=>u.startsWith(HOST)));assert.ok(r.every(x=>x.ok&&x.delivery==="Cloudflare Collector"));
 calls=[];fail=true;r=await verifyCollector({fetcher,now:()=>now});
 assert.equal(calls.length,4);assert.equal(r[0].ok,false);assert.equal(r[0].delivery,"GitHub Pages Snapshot");assert.ok(r.slice(1).every(x=>x.ok));
 console.log("Collector browser diagnostic fixture: one request per feed, fallback, production switch remains off PASSED.");
})().catch(e=>{console.error(e);process.exitCode=1;});
