// Non-blocking shadow audit against fresh Pages files. Never changes production routing.
const fs=require("node:fs"),{assess,HOST}=require("../assets/emergency-data.js");
const feeds=[["rfs.json","rfs-pilot.json","features"],["rfs-alerts.json","rfs-alerts-pilot.json","alerts"],["fdr.json","fdr-pilot.json","districts"]];
(async()=>{
 const results=await Promise.all(feeds.map(async ([file,path,field])=>{
  try{
   const r=await fetch(HOST+"/data/"+path,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error("HTTP "+r.status);
   const remote=await r.json(),local=JSON.parse(fs.readFileSync("data/"+file,"utf8")),now=Date.now();
   const a=assess(file,remote,now,true),b=assess(file,local,now);
   const out={feed:file,collector_qualified:a.ok,collector_reason:a.reason||null,pages_qualified:b.ok,collector_records:remote[field]?.length??null,pages_records:local[field]?.length??null,collector_retrieved_at:remote.retrieved_at,pages_retrieved_at:local.retrieved_at};
   if(file==="fdr.json"&&a.ok&&b.ok){
    const index=new Map(local.districts.map(d=>[d.name.toLowerCase(),d]));
    out.district_names_match=remote.districts.every(d=>index.has(d.name.toLowerCase()))&&index.size===remote.districts.length;
    out.district_value_differences=remote.districts.filter(d=>{const x=index.get(d.name.toLowerCase());return !x||["rating_today","rating_tomorrow","ban_today","ban_tomorrow"].some(k=>d[k]!==x[k]);}).length;
   }
   return out;
  }catch(e){return {feed:file,collector_qualified:false,collector_reason:String(e).slice(0,160)};}
 }));
 console.log("Collector shadow compatibility:",JSON.stringify(results));
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,"\n### Collector shadow compatibility (not production routing)\n\n"+results.map(r=>"- "+r.feed+": "+(r.collector_qualified?"Qualified":"Unverified / rejected")+"; "+(r.collector_reason||"counts "+r.collector_records+" vs Pages "+r.pages_records)).join("\n")+"\n");
})().catch(e=>{console.error(e);process.exitCode=1;});
