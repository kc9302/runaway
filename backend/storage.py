"""SQLite storage, idempotency and segment-level aggregation."""
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta
from itertools import groupby
import json
import os
from pathlib import Path
import sqlite3
from uuid import uuid4
from .road_graph import RouteError
from .samples import EXAMPLES, sample_routes
DEFAULT_DB = Path(__file__).resolve().parents[1] / "data" / "app.db"
SCHEMA = """
CREATE TABLE IF NOT EXISTS running_courses (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    preset INTEGER NOT NULL DEFAULT 0 CHECK (preset IN (0,1))
);
CREATE TABLE IF NOT EXISTS running_runs (
    id TEXT PRIMARY KEY,
    request_id TEXT UNIQUE,
    request_hash TEXT,
    course_id TEXT NOT NULL REFERENCES running_courses(id),
    created_at TEXT NOT NULL,
    distance_km REAL NOT NULL CHECK (distance_km > 0),
    duration_sec INTEGER NOT NULL CHECK (duration_sec >= 0),
    method TEXT NOT NULL CHECK (method IN ('manual','estimate','gps')),
    is_sample INTEGER NOT NULL CHECK (is_sample IN (0,1)),
    coords TEXT NOT NULL,
    segment_ids TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS running_runs_course_time ON running_runs (course_id, created_at DESC);
CREATE TABLE IF NOT EXISTS running_run_segments (
    run_id TEXT NOT NULL REFERENCES running_runs(id),
    segment_id TEXT NOT NULL,
    intervals TEXT NOT NULL,
    PRIMARY KEY (run_id, segment_id)
);
CREATE INDEX IF NOT EXISTS running_segment_lookup ON running_run_segments (segment_id);
"""
@contextmanager
def connection():
    path = Path(os.environ.get("RUN_MAP_DB", DEFAULT_DB))
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    try:
        with db:
            yield db
    finally:
        db.close()
def initialize():
    with connection() as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript(SCHEMA)
        db.executemany("INSERT OR IGNORE INTO running_courses(id,name,color,preset) VALUES(?,?,?,1)",
                       [(s["id"], s["name"], s["color"]) for s in EXAMPLES])
def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
def merge(intervals):
    result = []
    for start, end, a, b in sorted(intervals, key=lambda interval: (interval[0], interval[1])):
        if result and start <= result[-1][1] + 1e-8:
            if end > result[-1][1]:
                result[-1][1] = end
                result[-1][3] = b
        else:
            result.append([start, end, a, b])
    return result
def segment_intervals(graph, route):
    by_edge = {}
    for a, b, key in zip(route.coords, route.coords[1:], route.segment_ids):
        edge = graph.edges[key]
        p, q = sorted((graph.projected(a, edge), graph.projected(b, edge)), key=lambda snap: snap.t)
        by_edge.setdefault(key, []).append([p.t, q.t, p.point, q.point])
    return {edge: merge(intervals) for edge, intervals in by_edge.items()}
def insert_run(db, *, graph, route, run_id, course_id, timestamp, duration, method, is_sample, request_id=None, request_hash=None):
    db.execute("""INSERT INTO running_runs (id, request_id, request_hash, course_id, created_at, distance_km,
                    duration_sec, method, is_sample, coords, segment_ids) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
               (run_id, request_id, request_hash, course_id, timestamp, round(route.length / 1000, 4), duration, method,
                is_sample, encode(route.coords), encode(route.segment_ids)))
    db.executemany("INSERT INTO running_run_segments (run_id, segment_id, intervals) VALUES (?, ?, ?)",
                   [(run_id, eid, encode(intervals)) for eid, intervals in segment_intervals(graph, route).items()])
def seed_examples(graph):
    with connection() as db:
        seeded = {row[0] for row in db.execute("SELECT course_id FROM running_runs WHERE is_sample=1")}
    if all(item["id"] in seeded for item in EXAMPLES):
        seed_sample_history()
        return
    entries = []
    for sample, route in sample_routes(graph):
        if sample["id"] in seeded:
            continue
        try:
            checked = graph.validate(route.coords, route.segment_ids)
        except RouteError:
            continue
        entries.append((sample, checked))
    with connection() as db:
        db.execute("BEGIN IMMEDIATE")
        for sample, route in entries:
            seed_id = "sample-" + sample["id"]
            if db.execute("SELECT 1 FROM running_runs WHERE id=?", (seed_id,)).fetchone():
                continue
            insert_run(db, graph=graph, route=route, run_id=seed_id, course_id=sample["id"], timestamp=sample["date"],
                       duration=max(1, round(route.length / 1000 * sample["pace"])), method="manual", is_sample=1)
    seed_sample_history()

def seed_sample_history():
    # Clearly marked examples of repeated runs; never included in personal totals.
    with connection() as db:
        for cid, repeats in [('hangang', 5), ('yeouido-park', 4), ('saetgang', 3)]:
            first = db.execute('SELECT * FROM running_runs WHERE id=?', ('sample-' + cid,)).fetchone()
            if not first:
                continue
            for i in range(1, repeats):
                rid = f'sample-{cid}-lap-{i}'
                if db.execute('SELECT 1 FROM running_runs WHERE id=?', (rid,)).fetchone():
                    continue
                at = (datetime.fromisoformat(first['created_at']) - timedelta(days=i*4)).isoformat()
                db.execute("""INSERT INTO running_runs (id,course_id,created_at,distance_km,duration_sec,method,is_sample,coords,segment_ids)
                            VALUES(?,?,?,?,?,?,1,?,?)""",
                           (rid,cid,at,first['distance_km'],round(first['duration_sec']*(1+.015*i)),
                            first['method'],first['coords'],first['segment_ids']))
                db.execute("""INSERT INTO running_run_segments(run_id,segment_id,intervals)
                            SELECT ?,segment_id,intervals FROM running_run_segments WHERE run_id=?""",
                           (rid, first['id']))

def from_run(row):
    return {"id": row["id"], "course_id": row["course_id"], "created_at": row["created_at"],
            "distance_km": row["distance_km"], "duration_sec": row["duration_sec"], "method": row["method"],
            "is_sample": bool(row["is_sample"])}
def receipt(db, request_id):
    return db.execute("SELECT * FROM running_runs WHERE request_id=?", (request_id,)).fetchone()
def get_course(db, course_id):
    return db.execute("SELECT * FROM running_courses WHERE id=?", (course_id,)).fetchone()
def latest_run(db, course_id):
    return db.execute("""SELECT coords, segment_ids FROM running_runs WHERE course_id=?
                         ORDER BY is_sample ASC, created_at DESC, id DESC LIMIT 1""", (course_id,)).fetchone()
def make_id():
    return uuid4().hex
def utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")
def get_state():
    with connection() as db:
        db.execute("BEGIN")
        all_courses = list(db.execute("SELECT * FROM running_courses ORDER BY rowid"))
        records = list(db.execute("""SELECT id,course_id,created_at,distance_km,duration_sec,method,is_sample
                                     FROM running_runs ORDER BY is_sample ASC, created_at DESC, id DESC"""))
        latest = {row["course_id"]: row for row in db.execute("""
            SELECT course_id, coords, segment_ids
            FROM (SELECT course_id, coords, segment_ids, ROW_NUMBER() OVER (
              PARTITION BY course_id ORDER BY is_sample ASC, created_at DESC, id DESC) AS rank
              FROM running_runs) WHERE rank=1
        """)}
        segment_rows = list(db.execute("""
            SELECT s.segment_id, s.intervals, r.course_id, r.is_sample, c.color
            FROM running_run_segments s JOIN running_runs r ON r.id=s.run_id
            JOIN running_courses c ON c.id=r.course_id
            ORDER BY s.segment_id, r.is_sample ASC, r.created_at DESC, r.id DESC
        """))
    samples_only = not any(not row["is_sample"] for row in records)
    counted = [r for r in records if samples_only == bool(r["is_sample"])]
    stats = {"distance_km": round(sum(r["distance_km"] for r in counted), 4),
             "duration_sec": sum(r["duration_sec"] for r in counted), "count": len(counted)}
    by_course = {}
    for record in records:
        by_course.setdefault(record["course_id"], []).append(record)
    courses = []
    for entry in all_courses:
        course_id = entry["id"]
        course_records = by_course.get(course_id, [])
        is_sample = bool(course_records[0]["is_sample"] if course_records else entry["preset"])
        active = [r for r in course_records if bool(r["is_sample"]) == is_sample]
        top = latest.get(course_id)
        courses.append({"id": course_id, "name": entry["name"], "color": entry["color"],
                        "coords": json.loads(top["coords"]) if top else [],
                        "segment_ids": json.loads(top["segment_ids"]) if top else [],
                        "count": len(active), "distance_km": active[0]["distance_km"] if active else 0,
                        "duration_sec": active[0]["duration_sec"] if active else 0,
                        "last_run": active[0]["created_at"] if active else None, "is_sample": is_sample})
    # Most recent personal runs first, then the demo ordering.
    personal = sorted((row for row in courses if not row["is_sample"]), key=lambda row: row["last_run"] or "", reverse=True)
    courses = personal + [row for row in courses if row["is_sample"]]
    segments = []
    for edge, group in groupby(segment_rows, key=lambda row: row["segment_id"]):
        group = list(group)
        newest = group[0]
        considered = [row for row in group if row["is_sample"] == newest["is_sample"]]
        # Each road edge increments once per run even with overlapping laps.
        # When several courses share it, show the latest matching course color.
        for _, _, a, b in merge(interval for row in considered for interval in json.loads(row["intervals"])):
            segments.append({"id": edge, "coords": [a, b], "color": newest["color"], "count": len(considered),
                             "course_id": newest["course_id"], "is_sample": bool(newest["is_sample"])})
    return {"courses": courses, "stats": stats, "records": [from_run(r) for r in records],
            "segments": segments, "stats_are_sample": samples_only and bool(counted)}
