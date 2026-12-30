// Live Chromium CORS and adapter verification at the actual production origin.
import {chromium} from "playwright";
import {readFileSync,appendFileSync} from "node:fs";
const origin="https://iillifoggyiilli.github.io",url=origin+"/SkyPulse-AU/__collector-browser-test";
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({serviceWorkers:"block"});
 // Use an isolated harness with the real site's origin. Only harness navigation
 // is intercepted; live collector requests use the real browser network and CORS.
 await page.route(url,r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>Read-only collector browser test</title>"}));
 await page.goto(url);
 await page.addScriptTag({content:readFileSync("assets/emergency-data.js","utf8")});
 const state=await page.evaluate(async()=>({origin:location.origin,enabled:window.SkyPulseEmergency.enabled,results:await window.SkyPulseEmergency.verifyCollector()}));
 console.log("Live collector browser verification:",JSON.stringify(state));
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,"\n### Live browser collector test (production routing unchanged)\n\n"+state.results.map(r=>"- "+r.name+": "+(r.ok?"Verified ("+r.records+" records)":r.reason)+"; delivery "+r.delivery).join("\n")+"\n");
 if(state.origin!==origin||state.enabled!==false||!state.results.every(r=>r.ok&&r.delivery==="Cloudflare Collector"))throw Error("Live browser collector checks incomplete; do not promote production routing");
}finally{await browser?.close();}
