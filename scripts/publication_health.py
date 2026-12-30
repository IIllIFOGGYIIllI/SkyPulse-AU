#!/usr/bin/env python3
"""Build a public source-health manifest and check the deployed site/gateway.

No subscriptions, credentials, user coordinates or push delivery requests are used.
A source retrieval date is not an incident issue date or proof of safety.
"""
import argparse
import datetime as dt
import json
import os
from pathlib import Path
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://iillifoggyiilli.github.io/SkyPulse-AU/"
GATEWAY = "https://skypulse-au-alerts.foggy-streams248.workers.dev/health"
FEEDS = {"rfs.json":"features","fdr.json":"districts","rfs-alerts.json":"alerts",
         "bom.json":"warnings","wmo-bom.json":"entries"}
UTC=dt.timezone.utc

def iso(t):
    return t.astimezone(UTC).isoformat(timespec="seconds").replace("+00:00","Z")

def parse(value):
    try:
        t=dt.datetime.fromisoformat(str(value).replace("Z","+00:00"))
        return t.astimezone(UTC) if t.tzinfo else None
    except (ValueError,TypeError):
        return None

def assess(data,field,now):
    if not isinstance(data,dict) or data.get("error") or not isinstance(data.get(field),list):
        return {"state":"unavailable","retrieved_at":None,"age_minutes":None}
    t=parse(data.get("retrieved_at"))
    if not t or t>now:
        return {"state":"unavailable","retrieved_at":None,"age_minutes":None}
    age=(now-t).total_seconds()/60
    return {"state":"stale" if age>90 else "delayed" if age>30 else "recent",
            "retrieved_at":iso(t),"age_minutes":round(age,1)}

def read(path):
    try:return json.loads(path.read_text(encoding="utf-8"))
    except (OSError,ValueError):return None

def build():
    now=dt.datetime.now(UTC)
    release=read(ROOT/"app-version.json") or {}
    rows={name:assess(read(ROOT/"data"/name),field,now) for name,field in FEEDS.items()}
    backup=read(ROOT/"data/weather-cessnock.json") or {}
    report={"schema":1,"generated_at":iso(now),"version":release.get("version"),
            "run_id":os.getenv("GITHUB_RUN_ID",""),"trigger":os.getenv("GITHUB_EVENT_NAME","local"),
            "configured_refresh_minutes":15,"feeds":rows,
            "forecast_reference_retrieved_at":backup.get("retrieved_at"),
            "forecast_reference_attempt_at":backup.get("last_attempt_at"),
            "note":"Scheduled jobs are best effort. Source retrieval is not an all-clear. Snapshot ages must be recalculated at viewing time."}
    (ROOT/"data/publication-health.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print("Publication health:", {k:v["state"] for k,v in rows.items()})
    summary("### Source publication audit\n\n"+ "\n".join("- "+k+": "+v["state"] for k,v in rows.items())+"\n\n")
    return report

def summary(text):
    path=os.getenv("GITHUB_STEP_SUMMARY")
    if path:
        with open(path,"a",encoding="utf-8") as handle:handle.write(text)

def get(url):
    request=urllib.request.Request(url,headers={"Accept":"application/json","User-Agent":"SkyPulseAU-PublicHealth/1.0"})
    with urllib.request.urlopen(request,timeout=8) as response:
        return json.loads(response.read(200_000))

def probe():
    local=read(ROOT/"data/publication-health.json") or {}
    current=None
    for i in range(3):
        try:
            remote=get(SITE+"data/publication-health.json?run="+str(local.get("run_id","")))
            if remote.get("version")==local.get("version") and remote.get("run_id")==local.get("run_id"):
                current=remote;break
        except Exception as exc:
            print("Publication check:",type(exc).__name__,str(exc)[:120])
        if i<2:time.sleep(3)
    try:
        h=get(GATEWAY)
        push="Configured (delivery unverified)" if h.get("ready") is True else "Not ready"
    except Exception as exc:
        print("Worker check:",type(exc).__name__,str(exc)[:120])
        push="Unverified / unavailable"
    try:
        collector=get("https://skypulse-au-collector.foggy-streams248.workers.dev/health")
        print("Independent collector health:",json.dumps({"schema":collector.get("collector_schema",collector.get("schema",1)),
              "production_routing":collector.get("production_routing"),
              "feeds":{k:{"available":v.get("available"),"retrieved_at":v.get("retrieved_at"),"records":v.get("records")}
                       for k,v in (collector.get("feeds") or {}).items() if isinstance(v,dict)}}))
    except Exception as exc:
        print("Independent collector health unverified:",type(exc).__name__,str(exc)[:100])
    publication="Matching release and run observed" if current else "Not independently verified"
    print("Public publication:",publication,"| Push gateway:",push)
    summary("### Public endpoint checks\n\n- Published data manifest: "+publication+
            "\n- Notification gateway: "+push+
            "\n- Real device delivery: NOT tested\n\n")
    # External outages must not roll back an otherwise valid deployment.
    return bool(current)

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--probe",action="store_true")
    args=parser.parse_args()
    if args.probe:probe()
    else:build()
