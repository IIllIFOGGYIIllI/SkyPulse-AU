import {SaxesParser} from "saxes";
import {ring} from "./incident.mjs";
const EDXL=new Set(["","urn:oasis:names:tc:emergency:EDXL:DE:1.0","urn:oasis:names:tc:emergency:EDXL:DE:2.0"]);
const CAP=new Set(["","urn:oasis:names:tc:emergency:cap:1.1","urn:oasis:names:tc:emergency:cap:1.2"]);
function tree(xml){
 if(typeof xml!=="string"||!xml.trim()||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error("Missing or unsupported XML");
 const p=new SaxesParser({xmlns:true}),stack=[];let root=null,nodes=0;
 p.on("doctype",()=>{throw Error("DTD not permitted");});
 p.on("error",e=>{throw e;});
 p.on("opentag",t=>{
  if(++nodes>16000||stack.length>=32)throw Error("XML exceeds structural limit");
  const n={name:t.local,ns:t.uri||"",text:"",children:[],attrs:Object.keys(t.attributes).filter(k=>k!=="xmlns"&&!k.startsWith("xmlns:")).length};
  if(stack.length)stack[stack.length-1].children.push(n);else{if(root)throw Error("Multiple roots");root=n;}
  stack.push(n);
 });
 const add=s=>{if(stack.length)stack[stack.length-1].text+=s;};
 p.on("text",add);p.on("cdata",add);p.on("closetag",()=>stack.pop());p.write(xml).close();
 if(!root||stack.length)throw Error("Invalid XML");return root;
}
const children=(n,k)=>n.children.filter(c=>c.name===k);
const val=(n,k)=>(children(n,k)[0]?.text||"").trim();
const str=(n,k,max)=>val(n,k).slice(0,max);
function walk(n,test,out=[]){if(test(n))out.push(n);for(const c of n.children)walk(c,test,out);return out;}
const date=v=>/T.*(?:Z|[+-]\d\d:\d\d)$/i.test(v)&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
const RFS_LINK="https://www.rfs.nsw.gov.au/fire-information/alerts-and-warnings";
function safeLink(v){try{const u=new URL(v);if(u.protocol==="https:"&&["rfs.nsw.gov.au","www.rfs.nsw.gov.au"].includes(u.hostname)&&!u.username&&!u.password)return u.href;}catch{}return RFS_LINK;}
export function fireDanger(xml){
 const root=tree(xml);if(root.name!=="FireDangerMap")throw Error("Unexpected fire danger root");
 const districts=[],names=new Set();
 for(const d of walk(root,x=>x.name==="District")){
  const name=str(d,"Name",100);if(!name||names.has(name))throw Error("Missing or repeated fire district");
  names.add(name);
  const ban=k=>{const x=val(d,k).toLowerCase();return x==="yes"?true:x==="no"?false:null;};
  districts.push({name,rating_today:str(d,"DangerLevelToday",60),rating_tomorrow:str(d,"DangerLevelTomorrow",60),ban_today:ban("FireBanToday"),ban_tomorrow:ban("FireBanTomorrow")});
 }
 if(!districts.length||districts.length>100)throw Error("Missing or excessive fire districts");
 return {districts,scope:"NSW RFS fire weather districts",warning:"Verify fire danger and total fire ban instructions directly with NSW RFS."};
}
function records(xml){
 if(typeof xml==="string"&&!xml.trim())return [];
 const root=tree(xml);
 if(root.name.toLowerCase()==="edxldistribution"){
  if(!EDXL.has(root.ns))throw Error("Unsupported EDXL namespace");
  const required=["distributionID","senderID","dateTimeSent","distributionStatus","distributionType"];
  if(required.some(k=>children(root,k).length!==1||!val(root,k)))throw Error("Incomplete EDXL metadata");
  const kind=val(root,"distributionType").toLowerCase();
  if(val(root,"distributionStatus").toLowerCase()!=="actual"||!["report","update","cancel"].includes(kind)||date(val(root,"dateTimeSent"))===null)throw Error("Unsupported EDXL distribution");
  const allow=new Set([...required,"combinedConfidentiality","languageMnemonic","distributionReference","senderRole","recipientRole","keyword","distributionRestriction","expiryDateTime","targetArea","explicitAddress","distributionKind","distributionDescriptor","recipientAddress","senderAddress","distributionLanguage","contentObject"]);
  if(root.children.some(x=>!allow.has(x.name)))throw Error("Unexpected EDXL metadata");
  const objects=children(root,"contentObject");if(!objects.length&&kind==="cancel")throw Error("Empty cancellation");
  const out=[];
  for(const obj of objects){
   const alerts=walk(obj,x=>x.name==="alert"&&CAP.has(x.ns));
   if(!alerts.length||kind==="cancel"&&alerts.some(a=>val(a,"msgType")!=="Cancel"))throw Error("Unsupported embedded CAP");
   out.push(...alerts);
  }
  return out;
 }
 if(root.name==="alert"&&CAP.has(root.ns))return [root];
 if(["alerts","incidents"].includes(root.name)&&!root.text.trim()&&!root.attrs&&root.children.every(c=>c.name==="alert"&&CAP.has(c.ns)))return root.children;
 throw Error("Unexpected CAP envelope");
}
function boundaries(info){
 const polygons=[];let rejected=0;
 for(const area of children(info,"area"))for(const n of children(area,"polygon")){
  const pairs=n.text.trim().split(/\s+/);
  if(!n.text.trim()||pairs.length>3000){rejected++;continue;}
  const shape=ring(pairs,p=>{
   const pieces=p.split(",");if(pieces.length!==2||pieces.some(x=>!x.trim()))return null;
   const [lat,lon]=pieces.map(Number);
   return Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=-44&&lat<=-10&&lon>=110&&lon<=155?[lat,lon]:null;
  });
  if(shape)polygons.push(shape);else rejected++;
 }
 // A partial set of official warning areas must not masquerade as complete.
 if(polygons.length>12||rejected)return {polygons:[],rejected:rejected+(polygons.length>12?polygons.length:0)};
 return {polygons,rejected:0};
}
export function warnings(xml,now){
 const alerts=[],cancellations=[];let rejected=0,expired=0,skipped=0;
 const items=records(xml);if(items.length>300)throw Error("CAP exceeds record limit");
 for(const a of items){
  const id=str(a,"identifier",250),status=val(a,"status"),kind=val(a,"msgType"),sent=val(a,"sent");
  if(!id||!status||!kind||date(sent)===null)throw Error("Incomplete CAP record");
  if(status!=="Actual"){skipped++;continue;}
  if(!["Alert","Update","Cancel"].includes(kind))throw Error("Unsupported Actual CAP message");
  const infos=children(a,"info");if(infos.length>10)throw Error("Too many CAP info elements");
  if(kind==="Cancel"){
   const info=infos[0];
   cancellations.push({id,sent,references:str(a,"references",450),headline:info?(str(info,"headline",450)||str(info,"event",150)||"Published RFS CAP Cancellation"):"Published RFS CAP Cancellation",web:info?safeLink(val(info,"web")):RFS_LINK});
   continue;
  }
  if(!infos.length)throw Error("Actual CAP lacks information");
  for(const info of infos){
   const expiry=val(info,"expires"),expires=date(expiry);
   if(expiry&&expires===null)throw Error("Invalid CAP expiry");
   if(expires!==null&&expires<=now){expired++;continue;}
   const event=str(info,"event",150),headline=str(info,"headline",450)||event;
   if(!headline)throw Error("CAP missing event");
   const words=event+" "+headline,level=/\bEmergency Warning\b/i.test(words)?"Emergency Warning":/\bWatch\s*(?:and|&)\s*Act\b/i.test(words)?"Watch and Act":/\bAdvice\b/i.test(words)?"Advice":"Unspecified";
   const b=boundaries(info);rejected+=b.rejected;
   alerts.push({id,incident_id:str(a,"incidents",160),sent,status,message_type:kind,event,headline,severity:str(info,"severity",80),alert_level:level,
    area_names:[...new Set(children(info,"area").map(x=>str(x,"areaDesc",230)).filter(Boolean))].slice(0,8),
    instruction:str(info,"instruction",1400),description:str(info,"description",1400),urgency:str(info,"urgency",80),expires:expiry,web:safeLink(val(info,"web")),polygons:b.polygons,
    geometry_incomplete:b.rejected>0});
  }
 }
 return {alerts,cancellations,source_record_count:items.length,rejected_polygons:rejected,expired_records:expired,non_actual_records:skipped,
  scope:"Official published NSW RFS CAP warning records. Unmapped or invalid geometry cannot be location-matched. No all-clear is implied."};
}
