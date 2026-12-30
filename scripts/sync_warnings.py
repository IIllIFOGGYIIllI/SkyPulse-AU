#!/usr/bin/env python3
"""Publish source-labelled, validated NSW warning snapshots. No HTML scraping."""
from __future__ import annotations
import datetime as dt
import email.utils
import json
import pathlib
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

DATA = pathlib.Path(__file__).resolve().parents[1] / "data"
DATA.mkdir(exist_ok=True)
UA = "SkyPulseAU/1.1 (+https://github.com/IIllIFOGGYIIllI/SkyPulse-AU; non-commercial)"
RFS = "https://www.rfs.nsw.gov.au/feeds/IncidentAlerts.xml"
WMO = "https://severeweather.wmo.int/v2/cap-alerts/au-bom-en/rss.xml"
NSW_WORDS = re.compile(
    r"\b(NSW|ACT|New South Wales|Australian Capital Territory|Hunter|Maitland|Cessnock|Newcastle|"
    r"Illawarra|Sydney|Northern Rivers|Mid North Coast|Central Coast|Southern Tablelands|"
    r"Riverina|Snowy Mountains|North West Slopes|Northern Tablelands|Central Tablelands|"
    r"South Coast|Western Slopes|Upper Western|Lower Western|Far West|North Coast|"
    r"South West Slopes|Canberra|Queanbeyan|Warrego River)\b", re.I
)

def utcnow():
    return dt.datetime.now(dt.timezone.utc)

def iso(d=None):
    return (d or utcnow()).isoformat(timespec="seconds").replace("+00:00", "Z")

def local(tag):
    return tag.split("}")[-1]

def child(element, name):
    return next((x for x in element if local(x.tag) == name), None)

def value(element, name):
    x = child(element, name)
    return (x.text or "").strip() if x is not None else ""

def download(url, max_bytes=2_000_000):
    request = urllib.request.Request(url, headers={
        "User-Agent": UA, "Accept": "application/xml,application/rss+xml,text/xml,*/*"
    })
    with urllib.request.urlopen(request, timeout=16) as res:
        return res.read(max_bytes)

def dump(name, data):
    (DATA / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8")

def parse_iso(value_str):
    try:
        return dt.datetime.fromisoformat(value_str.replace("Z", "+00:00")).astimezone(dt.timezone.utc)
    except Exception:
        return None

def valid_link(url, allowed):
    try:
        u = urllib.parse.urlparse(url)
        if u.scheme == "https" and u.hostname in allowed:
            return url
    except Exception:
        pass
    return None

def polygons_from_info(info):
    """CAP polygons have latitude,longitude pairs separated by spaces."""
    polygons = []
    for area in info:
        if local(area.tag) != "area":
            continue
        for item in area:
            if local(item.tag) != "polygon" or not (item.text or "").strip():
                continue
            points = []
            raw_points = item.text.strip().split()
            if not 3 <= len(raw_points) <= 3000:
                # Never truncate a warning polygon: partial shapes misrepresent its boundary.
                continue
            for pair in raw_points:
                try:
                    lat, lon = [float(v) for v in pair.split(",", 1)]
                    if not (-44 <= lat <= -10 and 110 <= lon <= 155):
                        points = []
                        break
                    points.append([lat, lon])
                except (ValueError, TypeError):
                    points = []
                    break
            if len({tuple(p) for p in points}) >= 3:
                polygons.append(points)
    # Do not silently omit published warning areas when exceeding the supported limit.
    return polygons if len(polygons) <= 12 else []

def alert_level_from_info(info):
    """Use an explicitly published AWS level; CAP severity is not an AWS alert level."""
    words = " ".join((value(info, "event"), value(info, "headline")))
    if re.search(r"\bEmergency Warning\b", words, re.I):
        return "Emergency Warning"
    if re.search(r"\bWatch\s*(?:and|&)\s*Act\b", words, re.I):
        return "Watch and Act"
    if re.search(r"\bAdvice\b", words, re.I):
        return "Advice"
    return "Unspecified"


def area_names_from_info(info):
    areas = []
    for area in info:
        if local(area.tag) == "area":
            area_name = value(area, "areaDesc")[:230]
            if area_name and area_name not in areas:
                areas.append(area_name)
    return areas[:8]


def parse_rfs_document(content):
    """Decode CAP alerts and recognised EDXL distribution envelopes.

    EDXL-DE allows zero content objects. A valid Actual report/update with
    no content objects is an empty distribution, not proof of public safety.
    Never treat an unsupported payload, error or test distribution as empty.
    """
    if not content.strip():
        return []
    if b"<!DOCTYPE" in content.upper() or b"<!ENTITY" in content.upper():
        raise ValueError("DTD/entity declaration not supported")
    root = ET.fromstring(content)
    tag = local(root.tag).lower()
    if tag == "edxldistribution":
        namespace = root.tag.split("}")[0][1:] if root.tag.startswith("{") else ""
        if namespace not in ("", "urn:oasis:names:tc:emergency:EDXL:DE:1.0",
                             "urn:oasis:names:tc:emergency:EDXL:DE:2.0"):
            raise ValueError("Unrecognised EDXL namespace")
        fields = {}
        objects = []
        allowed = {"distributionid", "senderid", "datetimesent", "distributionstatus",
                   "distributiontype", "combinedconfidentiality", "languagemnemonic",
                   "distributionreference", "senderrole", "recipientrole", "keyword",
                   "distributionrestriction", "expirydatetime", "targetarea", "explicitaddress",
                   "distributionkind", "distributiondescriptor", "distributionreference",
                   "recipientaddress", "senderaddress", "distributionlanguage"}
        for node in root:
            name = local(node.tag).lower()
            if name == "contentobject":
                objects.append(node)
            elif name in allowed:
                if name in fields and name in {"distributionid","senderid","datetimesent","distributionstatus","distributiontype"}:
                    raise ValueError("Duplicate EDXL metadata")
                fields[name] = (node.text or "").strip()
            else:
                raise ValueError("Unexpected EDXL child: " + name[:60])
        status = fields.get("distributionstatus","").lower()
        kind = fields.get("distributiontype","").lower()
        print("RFS EDXL envelope: status="+status[:30]+"; type="+kind[:30]+"; content objects="+str(len(objects)))
        if status != "actual" or kind not in ("report","update","cancel"):
            raise ValueError("EDXL distribution is not an Actual report/update/cancel")
        if not fields.get("distributionid") or not fields.get("senderid") or not parse_iso(fields.get("datetimesent","")):
            raise ValueError("Incomplete EDXL metadata")
        if not objects:
            if kind == "cancel":
                raise ValueError("Empty EDXL cancellation cannot identify cancelled warnings")
            return []
        alerts = []
        for obj in objects:
            records = [node for node in obj.iter() if local(node.tag) == "alert"
                       and (not node.tag.startswith("{") or node.tag.split("}")[0][1:] in
                            ("urn:oasis:names:tc:emergency:cap:1.1","urn:oasis:names:tc:emergency:cap:1.2"))]
            if not records:
                raise ValueError("EDXL content object contains no supported CAP alert")
            if kind == "cancel" and any(value(node,"msgType") != "Cancel" for node in records):
                raise ValueError("EDXL cancellation contains a non-cancellation CAP payload")
            if any(not value(node,"identifier") or not value(node,"status") or not value(node,"msgType") for node in records):
                raise ValueError("Incomplete embedded CAP alert")
            alerts.extend(records)
        return alerts
    if tag == "alert":
        return [root]
    if tag in ("alerts", "incidents"):
        if len(root) == 0 and not (root.text or "").strip() and not root.attrib:
            return []
        if len(root) and all(local(node.tag) == "alert" for node in root):
            return list(root)
    children = ",".join(local(node.tag)[:40] for node in list(root)[:8])
    raise ValueError("Unexpected CAP envelope: root=" + tag[:50] + "; children=" + children + "; bytes=" + str(len(content)))


def load_rfs():
    try:
        content = download(RFS)
        records = parse_rfs_document(content)
        if not records:
            dump("rfs-alerts.json", {"source": RFS, "retrieved_at": iso(), "alerts": [], "cancellations": [],
                 "note": "No warning records in the source response; check official NSW RFS for authoritative status.",
                 "attribution": "© State of New South Wales (NSW Rural Fire Service). For current information go to www.rfs.nsw.gov.au."})
            print("RFS CAP warning alerts: 0 (blank or recognised empty envelope; not an all-clear)")
            return
        alerts = []
        cancellations = []
        for alert in records:
            status = value(alert, "status")
            msg_type = value(alert, "msgType")
            if status != "Actual" or msg_type in ("Error", "Ack"):
                continue
            if msg_type == "Cancel":
                infos = [x for x in alert if local(x.tag) == "info"][:1]
                info = infos[0] if infos else None
                if info is not None:
                    link = valid_link(value(info, "web"), {"www.rfs.nsw.gov.au", "rfs.nsw.gov.au"})
                    cancellations.append({
                        "id": value(alert, "identifier")[:250],
                        "sent": value(alert, "sent"),
                        "references": value(alert, "references")[:450],
                        "headline": value(info, "headline")[:450] or value(info, "event")[:150] or "Published RFS CAP Cancellation",
                        "web": link or "https://www.rfs.nsw.gov.au/fire-information/alerts-and-warnings"
                    })
                continue
            for info in [x for x in alert if local(x.tag) == "info"][:3]:
                expiration = parse_iso(value(info, "expires"))
                if expiration and expiration < utcnow():
                    continue
                link = valid_link(value(info, "web"), {"www.rfs.nsw.gov.au", "rfs.nsw.gov.au"})
                item = {
                    "id": value(alert, "identifier")[:250],
                    "incident_id": value(alert, "incidents")[:160],
                    "sent": value(alert, "sent"),
                    "status": status,
                    "message_type": msg_type,
                    "event": value(info, "event")[:150],
                    "headline": value(info, "headline")[:450] or value(info, "event")[:150],
                    "severity": value(info, "severity")[:80],
                    "alert_level": alert_level_from_info(info),
                    "area_names": area_names_from_info(info),
                    "instruction": value(info, "instruction")[:1400],
                    "description": value(info, "description")[:1400],
                    "urgency": value(info, "urgency")[:80],
                    "expires": value(info, "expires"),
                    "web": link or "https://www.rfs.nsw.gov.au/fire-information/alerts-and-warnings",
                    "polygons": polygons_from_info(info),
                }
                if item["headline"]:
                    alerts.append(item)
        dump("rfs-alerts.json", {"source": RFS, "retrieved_at": iso(), "alerts": alerts,
             "cancellations": cancellations[:30],
             "scope": "NSW RFS published warnings; a warning with no polygon cannot be automatically location-matched",
             "attribution": "© State of New South Wales (NSW Rural Fire Service). For current information go to www.rfs.nsw.gov.au."})
        print("RFS CAP warning alerts:", len(alerts), "with polygons:", sum(bool(x["polygons"]) for x in alerts))
    except Exception as e:
        dump("rfs-alerts.json", {"source": RFS, "retrieved_at": None, "alerts": [],
             "error": "Source unavailable; consult NSW RFS."})
        print("RFS CAP warning feed unavailable:", type(e).__name__, str(e)[:150])

def load_wmo():
    """Supplementary WMO CAP listing; not a verified NSW-local active-warning API."""
    try:
        root = ET.fromstring(download(WMO))
        if local(root.tag).lower() != "rss" or root.find("channel") is None:
            raise ValueError("Unexpected WMO RSS document")
        items = root.findall(".//item")
        candidates = []
        now = utcnow()
        seen = set()
        for item in items[:500]:
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            published = (item.findtext("pubDate") or "").strip()
            try:
                published_at = email.utils.parsedate_to_datetime(published).astimezone(dt.timezone.utc)
            except Exception:
                continue
            if (now - published_at).total_seconds() > 8 * 3600 or published_at > now + dt.timedelta(minutes=15):
                continue
            if not NSW_WORDS.search(title):
                continue
            if re.search(r"\b(Cancellation|Cancelled|Test|Exercise)\b", title, re.I):
                continue
            if not valid_link(link, {"severeweather.wmo.int"}):
                continue
            normal = re.sub(r"\s+", " ", title.lower())
            if normal in seen:
                continue
            seen.add(normal)
            candidates.append({"title": title[:300], "link": link,
                               "published": published, "published_utc": iso(published_at)})
            if len(candidates) >= 30:
                break
        dump("wmo-bom.json", {"source": WMO, "retrieved_at": iso(),
             "entries": candidates, "scope": "Recent WMO-indexed BOM-related publications with NSW/ACT-related title terms",
             "warning": "Recent publications are NOT verified active alerts and are NOT location-filtered. Check BOM directly."})
        print("WMO recent NSW-term publications:", len(candidates))
    except Exception as e:
        dump("wmo-bom.json", {"source": WMO, "retrieved_at": None, "entries": [],
             "error": "Supplementary WMO feed unavailable."})
        print("WMO warnings unavailable:", type(e).__name__, str(e)[:150])

if __name__ == "__main__":
    load_rfs()
    load_wmo()
