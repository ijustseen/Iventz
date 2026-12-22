"""Convert a Stadt Linz public export to an Iventz catalog. Does not fetch submitted links."""
import argparse
import html
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid5, NAMESPACE_URL
from zoneinfo import ZoneInfo
from xml.etree import ElementTree

VIENNA = ZoneInfo("Europe/Vienna")
LIMIT = 12 * 1024 * 1024

def clean(text):
    return " ".join(re.sub(r"<[^>]*>", " ", html.unescape(text or "")).split())

def instant(raw):
    if not raw or ' ' not in raw and 'T' not in raw:
        return None
    stamp = datetime.fromisoformat(raw)
    if not stamp.tzinfo:
        stamp = stamp.replace(tzinfo=VIENNA)
        if stamp.utcoffset() != stamp.replace(fold=1).utcoffset():
            return None  # ambiguous or nonexistent clock time
    return stamp.astimezone(timezone.utc).isoformat()

def convert(raw, imported):
    if len(raw)>LIMIT:
        raise ValueError("Use a smaller date range")
    text = raw.decode("utf-8-sig")
    if "<!DOCTYPE" in text.upper() or "<!ENTITY" in text.upper():
        raise ValueError("DTD and entities are forbidden")
    root = ElementTree.fromstring(text)
    if root.tag not in {"events", "eventExport"}:
        raise ValueError("Unknown feed")
    records = {}
    for row in root.findall("event"):
        key = row.attrib["id"]
        title, venue = clean(row.findtext("title")), clean(row.findtext("location"))
        if not key.isdecimal() or not title or not venue:
            continue
        source = "https://www.linztermine.at/event/"+key
        eid = str(uuid5(NAMESPACE_URL,source))
        tags = " ".join(clean(el.text) for el in row.findall("tags/tag")).lower()
        topic, kind, cover = "Culture","Event",2
        for expr, category, label, art in [
            ("musik|konzert","Music","Concert",2), ("sport","Sports","Event",1),
            ("ausstellung","Culture","Exhibition",4), ("workshop","Learning","Workshop",0),
            ("wissen|kurse","Learning","Event",0), ("führungen","Culture","Tour",1),
            ("märkte","Culture","Market",1), ("filme|kino","Culture","Film",3),
            ("vortrag","Learning","Talk",3), ("theater","Culture","Theatre",1)
        ]:
            if re.search(expr, tags):
                topic, kind, cover = category, label, art
                break
        desc = clean(row.findtext("description"))
        if len(desc)>230:
            desc = desc[:230].rsplit(" ",1)[0]+"…"
        entry=records.setdefault(eid,dict(id=eid,title=title,summary=desc,venue=venue,city="Linz",
            type=kind,topic=topic,price=0 if row.get("freeofcharge")=="1" else None,
            source=source,author="Stadt Linz",organizer=clean(row.findtext("organizer")),
            published=imported,origin="linz",note="",cover=cover,slots={}))
        for date in row.findall("date"):
            start = instant(date.get("dFrom"))
            if not start:
                continue
            end = instant(date.get("dTo"))
            entry["slots"][start]=dict(id=str(uuid5(NAMESPACE_URL,source+"#"+start)),start=start,
                end=end if end and end>start else None, due=None, kind=None,status="scheduled")
    result=[]
    for item in records.values():
        if item["slots"]:
            item["slots"]=[v for _,v in sorted(item["slots"].items())]
            result.append(item)
    if not result:
        raise ValueError("No usable events")
    return sorted(result,key=lambda v:v["slots"][0]["start"])

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("file",type=Path)
    args=parser.parse_args()
    with args.file.open("rb") as src:
        data=convert(src.read(LIMIT+1),datetime.now(timezone.utc).isoformat())
    folder=Path(".local")
    folder.mkdir(exist_ok=True)
    tmp=folder/"catalog.tmp"
    tmp.write_text(json.dumps(data,ensure_ascii=False),encoding="utf-8")
    tmp.replace(folder/"catalog.json")
    print(len(data),"programs,",sum(len(i["slots"]) for i in data),"sessions",file=sys.stderr)
