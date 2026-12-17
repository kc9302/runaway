"""Acquire a bounded Yeouido pedestrian network from OpenStreetMap.
Run `python -m backend.download_network` to prepare an offline runtime cache.
OSM data © OpenStreetMap contributors, ODbL: https://www.openstreetmap.org/copyright
"""
import concurrent.futures
import gzip
import json
import logging
import os
from pathlib import Path
import tempfile
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET
BOUNDS = (37.511, 126.897, 37.547, 126.957)  # S, W, N, E; WGS84
VERSION = 1
ATTRIBUTION = {"name": "OpenStreetMap contributors", "url": "https://www.openstreetmap.org/copyright", "license": "ODbL 1.0"}
BUNDLE = Path(__file__).resolve().with_name("yeouido_osm.json.gz")
DEFAULT_CACHE = Path(__file__).resolve().parents[1] / "data" / "yeouido_osm.json.gz"
OVERPASS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)
HIGHWAYS = {
    "path", "footway", "pedestrian", "steps", "track", "living_street", "residential",
    "service", "unclassified", "tertiary", "secondary", "primary", "road", "cycleway",
    "corridor", "bridleway", "trunk", "primary_link", "secondary_link", "tertiary_link",
}
FOOT_ALLOWED = {"yes", "designated", "permissive", "official"}
FOOT_FORBIDDEN = {"no", "private", "use_sidepath", "customers", "permit", "destination"}
USER_AGENT = "SeoulRunningMap/1.0 (Yeouido pedestrian network; OpenStreetMap ODbL)"
LOG = logging.getLogger(__name__)
def walkable(tags):
    kind = tags.get("highway")
    foot = tags.get("foot")
    if kind not in HIGHWAYS or tags.get("area") == "yes" or tags.get("indoor") in {"yes", "room", "corridor"}:
        return False
    if foot in FOOT_FORBIDDEN or tags.get("construction") or tags.get("disused") == "yes":
        return False
    if tags.get("access") in {"no", "private", "permit", "customers", "destination", "military"} and foot not in FOOT_ALLOWED:
        return False
    if tags.get("service") in {"drive-through", "emergency_access"} or tags.get("motorroad") == "yes":
        return False
    if kind in {"cycleway", "bridleway", "corridor", "trunk", "primary", "primary_link", "secondary", "secondary_link"}:
        return foot in FOOT_ALLOWED or tags.get("sidewalk") in {"yes", "both", "left", "right"}
    return True
def _request(url, timeout, limit):
    req = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json, application/xml"})
    with urlopen(req, timeout=timeout) as response:
        payload = response.read(limit + 1)
    if len(payload) > limit:
        raise ValueError("OSM response exceeded configured size")
    return payload
def _overpass(url):
    bbox = ",".join(map(str, BOUNDS))
    highway_filter = "|".join(sorted(HIGHWAYS))
    query = f'[out:json][timeout:15];way["highway"~"^({highway_filter})$"]({bbox});out body;>;out body qt;'
    result = json.loads(_request(f"{url}?{urlencode({'data': query})}", 18, 23_000_000))
    if result.get("remark") or not result.get("elements"):
        raise ValueError("Incomplete Overpass response")
    return result["elements"], url, result.get("osm3s", {}).get("timestamp_osm_base")
def _osm_cell(bbox):
    query = urlencode({"bbox": ",".join(f"{v:.8f}" for v in bbox)})
    root = ET.fromstring(_request(f"https://api.openstreetmap.org/api/0.6/map?{query}", 15, 16_000_000))
    return _osm_xml(root)


def _osm_xml(root):
    if root.tag != "osm":
        raise ValueError("Unexpected OSM API response")
    elements = []
    for row in root:
        if row.tag == "node":
            tags = {tag.attrib["k"]: tag.attrib["v"] for tag in row.findall("tag")}
            elements.append({"type": "node", "id": int(row.attrib["id"]), "lat": float(row.attrib["lat"]), "lon": float(row.attrib["lon"]), "tags": tags})
        elif row.tag == "way":
            tags = {tag.attrib["k"]: tag.attrib["v"] for tag in row.findall("tag")}
            if walkable(tags):
                elements.append({"type": "way", "id": int(row.attrib["id"]), "tags": tags, "nodes": [int(nd.attrib["ref"]) for nd in row.findall("nd")]})
    return elements
def _osm_map():
    # Small requests respect the main API's map area and maximum node count.
    south, west, north, east = BOUNDS
    cells = []
    for y in range(2):
        for x in range(3):
            cells.append((west + (east - west) * x / 3, south + (north - south) * y / 2,
                          west + (east - west) * (x + 1) / 3, south + (north - south) * (y + 1) / 2))
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        elements = [element for group in pool.map(_osm_cell, cells) for element in group]
    return elements, "https://api.openstreetmap.org/api/0.6/map", None
def _normalize(elements, source, timestamp):
    south, west, north, east = BOUNDS
    points = {
        item["id"]: (round(item["lat"], 7), round(item["lon"], 7))
        for item in elements
        if item["type"] == "node" and south <= item["lat"] <= north and west <= item["lon"] <= east
        and _walkable_node(item.get("tags", {}))
    }
    edges = {}
    preference = {"footway": 0, "path": 1, "pedestrian": 2, "steps": 3, "track": 4}
    for way in sorted((row for row in elements if row["type"] == "way"), key=lambda row: row["id"]):
        tags = way.get("tags", {})
        if not walkable(tags):
            continue
        kind = tags["highway"]
        refs = way.get("nodes", [])
        for a, b in zip(refs, refs[1:]):
            if a == b or a not in points or b not in points:
                continue
            key = tuple(sorted((a, b)))
            if key not in edges or preference.get(kind, 5) < preference.get(edges[key], 5):
                edges[key] = kind
    if len(edges) < 150:
        raise ValueError("Extract does not contain sufficient mapped foot-accessible edges")
    used = {node for pair in edges for node in pair}
    return {"version": VERSION, "bounds": BOUNDS, "source": source, "osm_timestamp": timestamp,
            "attribution": ATTRIBUTION, "nodes": [[node, *points[node]] for node in sorted(used)],
            "edges": [[a, b, kind] for (a, b), kind in sorted(edges.items())]}
def _walkable_node(tags):
    foot = tags.get("foot")
    if foot in FOOT_ALLOWED:
        return True
    if foot in FOOT_FORBIDDEN:
        return False
    if tags.get("barrier"):
        return tags.get("access") not in FOOT_FORBIDDEN and tags.get("barrier") not in {"wall", "fence", "block", "retaining_wall"}
    return True
def acquire():
    # Try one public extract endpoint at a time to avoid redundant traffic.
    last_error = None
    for fetch in (*(lambda url=url: _overpass(url) for url in OVERPASS), _osm_map):
        try:
            return _normalize(*fetch())
        except (OSError, ValueError, RuntimeError, ET.ParseError, KeyError) as error:
            last_error = error
            LOG.warning("OSM pedestrian extract attempt failed: %s", error)
    raise RuntimeError("No Yeouido OpenStreetMap extract is available") from last_error
def cache_path():
    return Path(os.environ.get("RUN_MAP_OSM_CACHE", DEFAULT_CACHE))
def load_local(path):
    with gzip.open(path, "rt", encoding="utf-8") as source:
        data = json.load(source)
    if data.get("version") != VERSION or tuple(data.get("bounds", [])) != BOUNDS or not data.get("edges"):
        raise ValueError("Unexpected location or version for OSM extract")
    return data


def import_extract(path):
    """Normalize a genuine Overpass JSON or OpenStreetMap XML snapshot."""
    path = Path(path)
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rb") as stream:
        payload = stream.read(60_000_001)
    if len(payload) > 60_000_000:
        raise ValueError("OSM input file exceeds 60 MB uncompressed")
    if payload.lstrip().startswith(b"<"):
        elements = _osm_xml(ET.fromstring(payload))
        timestamp = None
    else:
        osm = json.loads(payload)
        if osm.get("remark") or not isinstance(osm.get("elements"), list):
            raise ValueError("Incomplete or invalid Overpass JSON extract")
        elements = osm["elements"]
        timestamp = osm.get("osm3s", {}).get("timestamp_osm_base")
    return _normalize(elements, "https://www.openstreetmap.org/", timestamp)
def write_cache(data, path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        name = temp.name
    try:
        with gzip.open(name, "wt", encoding="utf-8", compresslevel=6) as output:
            json.dump(data, output, ensure_ascii=False, separators=(",", ":"))
        os.replace(name, path)
    finally:
        Path(name).unlink(missing_ok=True)
