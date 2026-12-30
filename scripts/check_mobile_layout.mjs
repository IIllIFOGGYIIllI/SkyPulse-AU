#!/usr/bin/env node
/** Real-browser checks for every SkyPulse route across phone/tablet/desktop. */
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
const cases=[
  ["index.html","overview"],
  ["forecast.html","forecast"],
  ["radar.html","map-section"],
  ["hazards.html","hazards"],
  ["news.html","news"],
  ["settings.html","alerts"]
];
const widths=[320,360,390,430,768,1024];
const server=spawn("python",["-m","http.server","8765","--bind","127.0.0.1"],{stdio:"ignore",cwd:process.cwd()});
let browser;
try {
  await delay(1000);
  browser=await chromium.launch({headless:true});
  for(const width of widths){
    const context=await browser.newContext({viewport:{width,height:800},isMobile:width<=768,hasTouch:width<=768});
    await context.addInitScript(()=>{
      // Tests don't require network, geolocation, or user notification permission.
      localStorage.setItem("skypulse.preferences",JSON.stringify({
        location:{name:"Cessnock",region:"New South Wales",lat:-32.8321,lon:151.3497},
        theme:"dark",radius:50,notify:false
      }));
    });
    for(const [file,pageId] of cases){
      const page=await context.newPage();
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",route=>{
        const url=new URL(route.request().url());
        if(url.hostname==="127.0.0.1")return route.continue();
        return route.abort();
      });
      const response=await page.goto("http://127.0.0.1:8765/"+file,{waitUntil:"domcontentloaded",timeout:30000});
      if(!response?.ok())throw Error(file+" HTTP status "+response?.status());
      if(file==="index.html"){for(const id of ["today-hour-preview","today-daily-preview","today-outlook","today-sunrise"])if(await page.locator("#"+id).count()!==1)throw Error("Missing mobile overview "+id);}
      if(file==="forecast.html"){
        if(await page.locator("#forecast-daily-graph").count()!==1)throw Error("Missing daily forecast chart");
        await page.locator("#hourly-list").evaluate(el=>{
          el.innerHTML=Array.from({length:12},(_,i)=>
            '<div class="hour-cell"><small>'+i+':00</small><span>☁</span><strong>22°</strong></div>').join("");
        });
        await page.locator("#daily-list").evaluate(el=>{
          el.innerHTML=Array.from({length:7},(_,i)=>
            '<div class="day"><small>Day '+i+'</small><strong>27°</strong></div>').join("");
        });
      }
      if(file==="index.html"&&width<=430){
        await page.waitForFunction(()=>{
          const pill=document.querySelector("#forecast-health-pill")?.textContent;
          return pill&&pill!=="CHECKING";
        },null,{timeout:6000}).catch(()=>{});
      }
      await page.waitForTimeout(180);
      const m=await page.evaluate(()=>{
        const rect=el=>{const x=el.getBoundingClientRect();return {left:x.left,right:x.right,width:x.width};};
        const nav=document.querySelector(".mobile-tabs");
        return {
          innerWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,
          page:document.body.dataset.page,tabs:getComputedStyle(nav).display!=="none",
          nav:rect(nav),items:[...nav.querySelectorAll("a")].map(rect),
          actions:rect(document.querySelector(".top-actions")),
          active:nav.querySelector("a[aria-current=page]")?.dataset.tab,
          focused:document.activeElement?.tagName
        };
      });
      if(m.page!==pageId)throw Error(file+" wrong page ID");
      if(file==="index.html"&&width<=430){
        const first=await page.locator("#current-temp").boundingBox();
        const heading=await page.locator("#today-source-details summary").count();
        if(heading!==1)throw Error("Missing weather freshness disclosure");
        if(!first||first.y+first.height>360)throw Error("Current temperature below first-screen target at "+width+"px: "+JSON.stringify(first));
        const hero=await page.locator(".hero-card").boundingBox();
        if(!hero||hero.y>145)throw Error("Weather hero starts too far down at "+width+"px: "+JSON.stringify(hero));
      }
      if(width<=430){
        const primary={ "radar.html":"#weather-map","hazards.html":"#fire-area-map","forecast.html":"#daily-graph-card","news.html":".news-grid","settings.html":".settings-grid" }[file];
        if(primary){
          const rect=await page.locator(primary).boundingBox();
          const target=file==="hazards.html"?460:file==="radar.html"?290:file==="forecast.html"?340:240;
          if(!rect||rect.y>target)throw Error(file+" primary content starts too low at "+width+"px: "+JSON.stringify(rect));
        }
      }
      if(m.documentWidth>width+2||m.bodyWidth>width+2)
        throw Error(file+" overflows "+width+"px: "+JSON.stringify(m));
      if(width<=768){
        if(!m.tabs||m.items.length!==6||m.active!==pageId)
          throw Error(file+" incorrect mobile tabs "+width+"px: "+JSON.stringify(m));
        if(m.nav.left < -2||m.nav.right>width+2||m.items.some(x=>x.width<30||x.left< -2||x.right>width+2))
          throw Error(file+" mobile tab outside viewport "+width+"px: "+JSON.stringify(m));
        if(m.actions.left< -2||m.actions.right>width+2)
          throw Error(file+" action toolbar outside viewport "+width+"px");
      }
      if(errors.length)throw Error(file+" JS errors at "+width+"px: "+errors.slice(0,4).join(" | "));
      if(width===390&&pageId==="overview"){
        await page.locator('.mobile-tab[data-tab="alerts"]').click();
        if(!page.url().endsWith("/settings.html"))throw Error("Settings navigation did not open separate page");
      }
      if(width===390&&pageId==="settings"){
        const found=await page.evaluate(()=>JSON.parse(localStorage.getItem("skypulse.preferences")).location.name);
        if(found!=="Cessnock")throw Error("Saved settings were lost between pages");
      }
      await page.close();
    }
    await context.close();
    console.log("All six SkyPulse pages passed at "+width+"px.");
  }
  const extraContext=await browser.newContext({viewport:{width:390,height:800},isMobile:true,hasTouch:true});
  for(const file of ["tools.html","intelligence.html","weather-maps.html","air-quality.html","marine.html","history.html","activities.html","locations.html","status.html"]){
    const page=await extraContext.newPage();
    await page.route("**/*",route=>new URL(route.request().url()).hostname==="127.0.0.1"?route.continue():route.abort());
    const response=await page.goto("http://127.0.0.1:8765/"+file,{waitUntil:"domcontentloaded"});
    if(!response?.ok())throw Error(file+" failed to load");
    const rect=await page.locator(file==="tools.html"?".tool-grid":".tool-panel").boundingBox();
    if(!rect||rect.y>280)throw Error(file+" tool starts too far down: "+JSON.stringify(rect));
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))throw Error(file+" mobile overflow");
    await page.close();
  }
  await extraContext.close();
  for(const width of [1280,1440,1920]){
    const desktop=await browser.newContext({viewport:{width,height:900}});
    const page=await desktop.newPage();
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*",route=>new URL(route.request().url()).hostname==="127.0.0.1"?route.continue():route.abort());
    await page.goto("http://127.0.0.1:8765/index.html",{waitUntil:"domcontentloaded"});
    await page.waitForTimeout(180);
    const hero=await page.locator(".hero-card").boundingBox(),hazards=await page.locator("#overview-hazard-snapshot").boundingBox(),hourly=await page.locator("#today-hourly").boundingBox(),detail=await page.locator("#today-detail-section").boundingBox(),daily=await page.locator("#today-daily").boundingBox();
    if(!hero||!hazards||Math.abs(hero.y-hazards.y)>2||hazards.x<hero.x+hero.width-2)throw Error("Desktop weather/hazards are not side by side at "+width);
    if(hero.y>220||hero.height>580)throw Error("Desktop weather hero is too tall or too low at "+width+": "+JSON.stringify(hero));
    if(!hourly||!detail||!daily||Math.abs(detail.y-daily.y)>2||daily.x<detail.x+detail.width-2)throw Error("Desktop optional cards do not form the intended grid at "+width);
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))throw Error("Desktop overflow at "+width);
    if(width===1280){
      await page.locator("#dashboard-edit").click();
      await page.locator("#dashboard-options input").nth(1).uncheck();
      if(await page.locator("#today-detail-section").isVisible())throw Error("Desktop dashboard visibility setting ignored");
      await page.reload({waitUntil:"domcontentloaded"});
      if(await page.locator("#today-detail-section").isVisible())throw Error("Desktop dashboard visibility did not persist");
      await page.locator("#dashboard-edit").click();await page.locator("#dashboard-reset").click();
      if(!(await page.locator("#today-detail-section").isVisible()))throw Error("Desktop dashboard reset failed");
      await page.setViewportSize({width:390,height:800});
      await page.waitForFunction(()=>document.querySelector("#overview-hazard-home")?.nextElementSibling?.id==="overview-hazard-snapshot");
    }
    if(errors.length)throw Error("Desktop JS errors: "+errors.join(" | "));
    await desktop.close();console.log("Desktop overview grid and preference checks passed at "+width+"px.");
  }
  console.log("SkyPulse core and extended page responsive checks PASSED.");
} finally {
  if(browser)await browser.close();
  server.kill("SIGTERM");
}
