#!/usr/bin/env python3
"""Offline NSW RFS CAP and GeoJSON geometry regression."""
import pathlib,sys,xml.etree.ElementTree as ET
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
import sync_feeds, sync_warnings
coords=[[151.3,-32.8],[151.4,-32.8],[151.4,-32.7],[151.3,-32.7]]
geometry={"type":"GeometryCollection","geometries":[{"type":"Point","coordinates":[151.33,-32.8]},{"type":"Polygon","coordinates":[coords]}]}
out=sync_feeds.safe_geometry(geometry)
assert out["type"]=="GeometryCollection"
assert out["geometries"][0]["type"]=="Point"
assert out["geometries"][1]["coordinates"][0][-1]==coords[0]
assert sync_feeds.safe_geometry({"type":"Polygon","coordinates":[[[-70,0],[20,10],[40,10]]]}) is None
assert sync_feeds.safe_geometry({"type":"Polygon","coordinates":[coords*1300]}) is None,"Do not clip published fire boundaries"
info=ET.fromstring("<info><event>Watch and Act - Bushfire</event><headline>Watch and Act near Cessnock</headline><area><areaDesc>Cessnock district</areaDesc><polygon>-32.84,151.31 -32.84,151.38 -32.80,151.38 -32.80,151.31</polygon></area></info>")
assert sync_warnings.alert_level_from_info(info)=="Watch and Act"
assert sync_warnings.area_names_from_info(info)==["Cessnock district"]
assert len(sync_warnings.polygons_from_info(info))==1
info.find("area/polygon").text=" ".join(["-32.83,151.33"]*3001)
assert sync_warnings.polygons_from_info(info)==[],"Do not truncate warning boundaries"
assert sync_warnings.alert_level_from_info(ET.fromstring("<info><event>Bush Fire</event></info>"))=="Unspecified"
print("NSW Fire Geometry PASSED: source-supplied shapes, no truncated polygons, proper CAP warnings.")

# Official GeoJSON descriptions contain HTML-separated detail rows. Test strict
# extraction and NSW local-time conversion without rendering arbitrary HTML.
incident_html = (
    "ALERT LEVEL: Advice <br />"
    "LOCATION: MCFARLANE ST, CESSNOCK 2325 <br />"
    "COUNCIL AREA: Cessnock <br />"
    "STATUS: Under control <br />"
    "TYPE: Bush Fire <br />"
    "FIRE: Yes <br />"
    "SIZE: 93 ha <br />"
    "RESPONSIBLE AGENCY: Rural Fire Service <br />"
    "UPDATED: 16 Nov 2026 09:50"
)
fields = sync_feeds.parse_rfs_incident_description(incident_html)
assert fields["alert_level"] == "Advice"
assert fields["location"] == "MCFARLANE ST, CESSNOCK 2325"
assert fields["council_area"] == "Cessnock"
assert fields["status"] == "Under control"
assert fields["incident_type"] == "Bush Fire"
assert fields["fire"] == "Yes"
assert fields["size"] == "93 ha"
assert fields["responsible_agency"] == "Rural Fire Service"
assert fields["updated"] == "16 Nov 2026 09:50"
assert fields["updated_at"].endswith("+11:00")
assert sync_feeds.parse_rfs_incident_description(
    "STATUS: Under control <br />"
    "SIZE: <script>alert('oops')</script> <br />"
    "NOT_A_FIELD: hidden"
).get("not_a_field") is None
assert sync_feeds.parse_rfs_incident_description("") == {}
print("NSW RFS Incident Details PASSED: source HTML labels, published address, status, size, agency and AEDT last-update.")

# Reject the entire damaged ring rather than drawing a different warning boundary.
for polygon in (
    "-32.84,151.31 -32.84,151.38 invalid -32.80,151.38 -32.80,151.31",
    "-32.84,151.31 -32.84,151.38 0,0 -32.80,151.38 -32.80,151.31",
    "-32.84,151.31 -32.84,151.31 -32.84,151.31",
):
    info.find("area/polygon").text=polygon
    assert sync_warnings.polygons_from_info(info)==[], "Invalid CAP geometry must not become a partial warning ring"
print("CAP invalid vertex and degenerate polygon checks PASSED.")

# RFS documents blank responses when no warnings are published. A strict empty
# envelope is allowed; unrelated markup or a malformed feed remains unavailable.
for raw in (b"", b"  ", b"<?xml version='1.0'?><alerts/>", b"<incidents/>"):
    assert sync_warnings.parse_rfs_document(raw) == []
assert len(sync_warnings.parse_rfs_document(b"<alerts><alert><identifier>fixture</identifier></alert></alerts>")) == 1
for raw in (b"<html><body>Access denied</body></html>", b"<error/>", b"<alerts><error>Unavailable</error></alerts>", b"<alerts>Unavailable</alerts>", b"<alerts status='error'/>"):
    try:
        sync_warnings.parse_rfs_document(raw)
    except ValueError:
        pass
    else:
        raise AssertionError("Unexpected CAP envelope must not become a verified empty feed")
print("CAP blank, empty envelope and unexpected-document regression checks PASSED.")

# EDXL-DE permits an Actual distribution to carry zero content objects.
# Use synthetic envelopes, not fabricated live warning records.
def edxl(payload="", status="Actual", kind="Report"):
    return (f'<EDXLDistribution xmlns="urn:oasis:names:tc:emergency:EDXL:DE:1.0">'
            f'<distributionID>fixture</distributionID><senderID>fixture</senderID>'
            f'<dateTimeSent>2026-12-30T12:00:00Z</dateTimeSent>'
            f'<distributionStatus>{status}</distributionStatus><distributionType>{kind}</distributionType>'
            f'<combinedConfidentiality>UNCLASSIFIED</combinedConfidentiality>{payload}</EDXLDistribution>').encode()
assert sync_warnings.parse_rfs_document(edxl()) == []
assert sync_warnings.parse_rfs_document(edxl(kind="Update")) == []
cap = '<contentObject><xmlContent><embeddedXMLContent><alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>fixture</identifier><status>Actual</status><msgType>Alert</msgType></alert></embeddedXMLContent></xmlContent></contentObject>'
assert len(sync_warnings.parse_rfs_document(edxl(cap))) == 1
for raw in (edxl(status="Test"), edxl(kind="Error"), edxl(kind="Cancel"),
            edxl("<contentObject/>"), edxl(cap+"<contentObject/>"),
            edxl("<error>Unavailable</error>"), edxl(cap,kind="Cancel"),
            b"<!DOCTYPE x [<!ENTITY y 'bad'>]><alerts/>"):
    try:
        sync_warnings.parse_rfs_document(raw)
    except ValueError:
        pass
    else:
        raise AssertionError("Invalid or unsupported distribution must not be treated as a verified feed")
print("EDXL empty distribution, embedded CAP and fail-closed tests PASSED.")
