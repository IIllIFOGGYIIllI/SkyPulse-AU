import datetime as dt
from publication_health import assess
now=dt.datetime(2026,12,30,12,tzinfo=dt.timezone.utc)
def report(minutes,**extra):
    return assess({"retrieved_at":(now-dt.timedelta(minutes=minutes)).isoformat(),"features":[],**extra},"features",now)
assert report(15)["state"]=="recent"
assert report(45)["state"]=="delayed"
assert report(91)["state"]=="stale"
assert report(-1)["state"]=="unavailable"
assert report(5,error="provider failed")["state"]=="unavailable"
assert assess({"features":[]},"features",now)["state"]=="unavailable"
assert assess({"retrieved_at":now.isoformat(),"features":{}},"features",now)["state"]=="unavailable"
print("Publication health age, shape and unavailable-state checks PASSED.")
