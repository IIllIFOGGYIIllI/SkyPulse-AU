// Preserve official GeoJSON vertices; never reconstruct or simplify a fire boundary.
export const point=p=>Array.isArray(p)&&p.length>=2&&typeof p[0]==="number"&&typeof p[1]==="number"&&
 Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=110&&p[0]<=155&&p[1]>=-45&&p[1]<=-8?[p[0],p[1]]:null;
export function ring(raw,convert=point){
 if(!Array.isArray(raw)||raw.length<3||raw.length>5000)return null;
 const points=raw.map(convert);if(points.some(p=>p===null))return null;
 const first=points[0],last=points[points.length-1];
 if(first[0]!==last[0]||first[1]!==last[1])points.push(first.slice());
 let area=0;for(let i=1;i<points.length;i++)area+=(points[i-1][0]-first[0])*(points[i][1]-first[1])-(points[i][0]-first[0])*(points[i-1][1]-first[1]);
 return Math.abs(area)>1e-14?points:null;
}
function polygon(raw){
 if(!Array.isArray(raw)||raw.length<1||raw.length>12)return null;
 const rings=raw.map(r=>ring(r));return rings.every(Boolean)?rings:null;
}
export function geometry(g,depth=0){
 if(!g||depth>4)return null;
 if(g.type==="Point"){const p=point(g.coordinates);return p?{type:g.type,coordinates:p}:null;}
 if(g.type==="Polygon"){const p=polygon(g.coordinates);return p?{type:g.type,coordinates:p}:null;}
 if(g.type==="MultiPolygon"){
  if(!Array.isArray(g.coordinates)||g.coordinates.length<1||g.coordinates.length>35)return null;
  const p=g.coordinates.map(polygon);return p.every(Boolean)?{type:g.type,coordinates:p}:null;
 }
 if(g.type==="GeometryCollection"){
  if(!Array.isArray(g.geometries)||g.geometries.length<1||g.geometries.length>45)return null;
  const p=g.geometries.map(x=>geometry(x,depth+1));return p.every(Boolean)?{type:g.type,geometries:p}:null;
 }
 return null;
}
function pointOf(g,depth=0){
 if(!g||depth>4)return null;
 if(g.type==="Point")return point(g.coordinates);
 if(g.type==="GeometryCollection"&&Array.isArray(g.geometries)&&g.geometries.length<=45){
  for(const child of g.geometries){const p=pointOf(child,depth+1);if(p)return p;}
 }
 return null;
}
export function hasArea(g){return g?.type==="Polygon"||g?.type==="MultiPolygon"||g?.type==="GeometryCollection"&&g.geometries.some(hasArea);}
const labels={"ALERT LEVEL":"alert_level","LOCATION":"location","COUNCIL AREA":"council_area","STATUS":"status","TYPE":"incident_type","FIRE":"fire","SIZE":"size","RESPONSIBLE AGENCY":"responsible_agency","UPDATED":"updated"};
function decode(s){
 return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_m,k)=>{
  if(k[0]==="#"){const n=k[1].toLowerCase()==="x"?parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):" ";}
  return {amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "}[k.toLowerCase()]||" ";
 });
}
export function detailsFromDescription(raw){
 if(typeof raw!=="string")return {};
 // Parse only labelled text from the publisher's known description layout.
 // Never include source HTML, scripts or executable links in the result.
 const text=raw.slice(0,10000).replace(/<!--[\s\S]*?-->/g,"").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"")
 .replace(/<\/?(?:br|p|div|li|hr)\b[^>]*>/gi,"\n").replace(/<[^>]*>/g,"");
 const out={};
 for(const line of text.split(/\r?\n/).slice(0,60)){
  const decoded=decode(line).replace(/\s+/g," ").trim(),i=decoded.indexOf(":");
  if(i<0)continue;const k=labels[decoded.slice(0,i).trim().toUpperCase()];
  const v=decoded.slice(i+1).trim().slice(0,250);
  if(k&&v&&!/^(unknown|n\/a|none|null)$/i.test(v))out[k]=v;
 }
 return out;
}
const fields=["title","name","incidentName","eventName","alertLevel","alert-level","alert","status","link","url","guid","id","type","fire","location","updated","pubDate","date","category","size","responsibleAgency","statusDescription"];
export function incidents(doc){
 if(doc?.type!=="FeatureCollection"||!Array.isArray(doc.features)||doc.features.length>3000)throw Error("Unexpected GeoJSON document");
 const features=[];let omitted=0,degraded=0,areas=0,detailed=0;
 for(const f of doc.features){
  if(f?.type!==undefined&&f.type!=="Feature"){omitted++;continue;}
  let shape=geometry(f?.geometry);
  if(!shape){const p=pointOf(f?.geometry);if(!p){omitted++;continue;}shape={type:"Point",coordinates:p};degraded++;}
  const props=f?.properties&&typeof f.properties==="object"&&!Array.isArray(f.properties)?f.properties:{};
  const id=String(f.id??props.guid??props.id??props.link??"").slice(0,200);
  // Match the production feed: a missing ID does not erase a published location.
  const properties={};
  for(const k of fields)if(typeof props[k]==="string"||typeof props[k]==="number"||typeof props[k]==="boolean")properties[k]=String(props[k]).slice(0,800);
  properties.details=detailsFromDescription(props.description);
  const category=["category","alertLevel","alert-level","alert"].map(k=>properties[k]?.trim()).find(Boolean);
  if(category){properties.category=category;if(!properties.details.alert_level)properties.details.alert_level=category;}
  if(Object.keys(properties.details).length)detailed++;
  if(hasArea(shape))areas++;
  features.push({type:"Feature",id,geometry:shape,properties});
 }
 return {features,source_record_count:doc.features.length,omitted_records:omitted,degraded_geometry_records:degraded,
  area_records:areas,detailed_records:detailed,geometry_scope:"Published points and validated incident boundaries; invalid boundaries may be omitted with an explicit count. These are not CAP warning polygons.",
  detail_time_scope:"Publisher's raw NSW local update text is retained. Converted updated_at timestamps are not yet supplied."};
}
