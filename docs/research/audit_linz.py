"""Read a Linz-Termine events XML export from stdin. Print counts, never descriptions."""

import argparse
from collections import defaultdict
from datetime import datetime
import hashlib
import json
import sys
import xml.etree.ElementTree as ET


def audit(raw, terms, full_text=False):
    # The December 2026 export declares Latin-1 but contains valid UTF-8.
    if len(raw) > 12 * 1024 * 1024:
        raise ValueError("Export exceeds 12 MiB. Request a shorter interval.")
    text = raw.decode("utf-8-sig")
    if "<!DOCTYPE" in text.upper() or "<!ENTITY" in text.upper():
        raise ValueError("DTD and entity declarations are not allowed")
    root = ET.fromstring(text)
    rows = root.findall("event")
    if root.tag not in {"events", "eventExport"} or not rows:
        raise ValueError("Expected a non-empty Linz-Termine export")

    by_id = defaultdict(set)
    date_nodes = 0
    locations, organizers = set(), set()
    matches = {term: [] for term in terms}
    free = no_location = 0
    for row in rows:
        event_id = row.attrib["id"]
        title = (row.findtext("title") or "").strip()
        location = row.find("location")
        if location is not None and location.get("id"):
            locations.add(location.get("id"))
        else:
            no_location += 1
        for org in row.findall("organizer"):
            if org.get("id"):
                organizers.add(org.get("id"))
        free += row.get("freeofcharge") == "1"
        dates = [datetime.fromisoformat(d.attrib["dFrom"]) for d in row.findall("date")]
        by_id[event_id].update(dates)
        date_nodes += len(dates)
        search_text = " ".join(row.itertext()) if full_text else title
        for term in terms:
            if term.casefold() in search_text.casefold():
                matches[term].append([event_id, title, [str(d) for d in dates]])

    times = [d for distinct_starts in by_id.values() for d in distinct_starts]
    return {
        "sha256": hashlib.sha256(raw).hexdigest(),
        "bytes": len(raw),
        "rows": len(rows),
        "event_ids": len(by_id),
        "date_nodes": date_nodes,
        "distinct_event_start_pairs": len(times),
        "ids_with_multiple_dates": sum(len(starts) > 1 for starts in by_id.values()),
        "ids_without_dates": sum(not starts for starts in by_id.values()),
        "location_ids": len(locations),
        "rows_without_location_id": no_location,
        "organizer_ids": len(organizers),
        "rows_marked_free": free,
        "first_start": str(min(times)) if times else None,
        "last_start": str(max(times)) if times else None,
        "matches_in_text" if full_text else "matches_in_titles": matches,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--full-text", action="store_true", help="Search all XML text nodes")
    parser.add_argument("terms", nargs="*", help="Optional case-insensitive title fragments")
    options = parser.parse_args()
    print(json.dumps(audit(sys.stdin.buffer.read(12 * 1024 * 1024 + 1), options.terms,
                           options.full_text),
                     ensure_ascii=False, indent=2))
