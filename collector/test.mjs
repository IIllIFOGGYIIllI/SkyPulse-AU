import assert from "node:assert/strict";
import worker,{collect,normalise,readSnapshot,SOURCE} from "./worker.mjs";
const now=Date.parse("2026-12-30T12:00:00Z");
const fixture={type:"FeatureCollection",features:[
 {id:"fixture",geometry:{type:"Point",coordinates:[151.3,-32.8]},properties:{title:"Synthetic fixture",description:"<script>ignored</script>"}},
 {id:"unmapped",geometry:{type:"Polygon",coordinates:[]},properties:{}}
]};
const result=normalise(fixture,now);
assert.equal(result.features.length,1);
assert.equal(result.omitted_records,1);
assert.equal(result.features[0].properties.description,undefined);
assert.throws(()=>normalise({features:[]},now));
assert.throws(()=>normalise({type:"FeatureCollection",features:Array(3001).fill({})},now));
let saved=null,writes=0;
const env={SNAPSHOTS:{put:async(_key,v)=>{saved=JSON.parse(v);writes++;},get:async()=>saved}};
await collect(env,async url=>{assert.equal(url,SOURCE);return new Response(JSON.stringify(fixture));},()=>now);
assert.equal(writes,1);
assert.equal((await readSnapshot(env,now+60000)).features.length,1);
assert.equal((await readSnapshot(env,now+91*60000)).features.length,0);
assert.ok((await readSnapshot(env,now-1)).error);
await collect(env,async()=>new Response("blocked",{status:403}),()=>now+60000);
assert.equal(writes,2);
assert.equal(saved.retrieved_at,null);
assert.ok((await readSnapshot(env,now+60000)).error);
const req=path=>new Request("https://pilot.example"+path);
let r=await worker.fetch(req("/health"),env);
assert.equal((await r.json()).available,false);
assert.equal((await worker.fetch(req("/data/rfs-pilot.json"),env)).status,503);
assert.equal((await worker.fetch(req("/proxy?url=https://example.com"),env)).status,404);
assert.equal((await worker.fetch(new Request("https://pilot.example/health",{method:"POST"}),env)).status,405);
console.log("Independent RFS collector pilot: strict source, bounded snapshot, expiry, no personal data or push, and failure checks PASSED.");
