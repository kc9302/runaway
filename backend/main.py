from contextlib import asynccontextmanager
from hashlib import sha256
import json
import logging
from math import isfinite
import os
from pathlib import Path
import re
import sys
import threading
import time
from typing import Literal, Optional
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
# Support `uvicorn main:app --app-dir backend` in addition to `backend.main:app`.
if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    __package__ = "backend"
from .osm_data import ATTRIBUTION, BOUNDS, BUNDLE, acquire, cache_path, load_local, write_cache
from .road_graph import Graph, Point, RouteError, bounds_check
from . import storage, city_router
from .preferences import router as preference_routes
from .tile_proxy import router as tile_routes
Method = Literal["manual", "estimate", "gps"]
logger = logging.getLogger(__name__)
HEX_COLOR = re.compile(r"#[0-9a-fA-F]{6}\Z")
_graph = None
_status = "loading"
_failed_at = 0.0
_lock = threading.RLock()
def prepare_network(allow_download=True):
    global _graph, _status, _failed_at
    try:
        graph = None
        for path in dict.fromkeys((cache_path(), BUNDLE)):
            if path.is_file():
                try:
                    local_graph = Graph(load_local(path))
                    if not local_graph.edges:
                        raise ValueError("Empty OSM graph")
                    graph = local_graph
                    break
                except (OSError, ValueError, KeyError, TypeError) as error:
                    logger.warning("Cannot use local OSM pedestrian extract: %s", error)
        if graph is None and allow_download and os.getenv("RUN_MAP_OFFLINE") != "1":
            data = acquire()
            graph = Graph(data)
            try:
                write_cache(data, cache_path())
            except OSError:
                logger.warning("Cannot persist the OSM pedestrian extract", exc_info=True)
        if graph is None:
            raise RuntimeError("No local OSM pedestrian network found")
        storage.seed_examples(graph)
        with _lock:
            _graph = graph
            _status = "ready"
    except Exception:
        logger.exception("Yeouido pedestrian network is unavailable")
        with _lock:
            _status = "unavailable"
            _failed_at = time.monotonic()
def schedule_network_retry():
    global _status
    with _lock:
        if _status != "unavailable" or time.monotonic() - _failed_at < 60:
            return
        _status = "loading"
        threading.Thread(target=prepare_network, name="osm-network", daemon=True).start()
def get_graph(points=None, distance_km=0):
    if points and not city_router.in_yeouido(points):
        return city_router.for_points(points, distance_km)
    schedule_network_retry()
    with _lock:
        if _graph is not None:
            return _graph
        detail = ("여의도 보행로 지도를 불러오는 중이에요. 잠시 후 다시 시도해 주세요." if _status == "loading"
                  else "여의도 보행로 데이터를 가져올 수 없어요. 기존 기록은 계속 볼 수 있어요.")
    raise HTTPException(503, detail, headers={"Retry-After": "15"})
def state_payload():
    schedule_network_retry()
    payload = storage.get_state()
    with _lock:
        payload["network"] = {"status": _status, "bounds": [[city_router.SEOUL[0], city_router.SEOUL[1]], [city_router.SEOUL[2], city_router.SEOUL[3]]],
                              "attribution": ATTRIBUTION, "source": _graph.source if _graph else None,
                              "osm_timestamp": _graph.osm_timestamp if _graph else None}
    return payload
@asynccontextmanager
async def lifespan(app):
    global _graph, _status
    storage.initialize()
    with _lock:
        _graph = None
        _status = "loading"
        # Local extract boot is synchronous, so bundled data makes the first state
        # request deterministic. An Internet request must never delay startup.
        if cache_path().is_file() or BUNDLE.is_file():
            prepare_network(allow_download=False)
        if _status != "ready":
            _status = "loading"
            threading.Thread(target=prepare_network, name="osm-network", daemon=True).start()
    yield
class RouteRequest(BaseModel):
    points: list[Point]
    mode: Method
    distance_km: Optional[float] = None
class ColorRequest(BaseModel):
    color: str
class RunRequest(BaseModel):
    course_id: Optional[str] = None
    name: str = ""
    color: str
    coords: list[Point]
    segment_ids: list[str]
    method: Method
    distance_km: float
    duration_sec: int
    request_id: str
app = FastAPI(title="서울시 달리기 지도 API", lifespan=lifespan)
app.include_router(preference_routes)
app.include_router(tile_routes)
@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, error: RequestValidationError):
    return JSONResponse({"detail": "입력값의 형식을 확인해 주세요."}, status_code=422)
@app.exception_handler(RouteError)
async def route_error(request: Request, error: RouteError):
    return JSONResponse({"detail": str(error)}, status_code=422)
@app.get("/api/health")
def health():
    return {"ok": True}
@app.get("/api/state")
def get_state():
    return state_payload()
def validate_color(value):
    if not HEX_COLOR.fullmatch(value):
        raise HTTPException(422, "색상은 # 뒤에 여섯 자리로 입력해 주세요.")
    return value.upper()
@app.patch("/api/courses/{course_id}/color")
def change_color(course_id: str, body: ColorRequest):
    color = validate_color(body.color)
    with storage.connection() as db:
        cursor = db.execute("UPDATE running_courses SET color=? WHERE id=?", (color, course_id))
        if not cursor.rowcount:
            raise HTTPException(404, "코스를 찾을 수 없어요.")
    return {**state_payload(), "ok": True, "success": True, "course_id": course_id, "color": color}
def condensed(points, mode):
    unique = [points[0]]
    for point in points[1:]:
        if point != unique[-1]:
            unique.append(point)
    # GPS can record densely for long activities; bound the matching workload.
    if mode == "gps" and len(unique) > 640:
        last = len(unique) - 1
        unique = [unique[round(last * i / 639)] for i in range(640)]
    return unique
@app.post("/api/route")
def find_route(body: RouteRequest):
    if not 1 <= len(body.points) <= (12_000 if body.mode == "gps" else 1_000):
        raise HTTPException(422, "경로 지점 수를 확인해 주세요.")
    for point in body.points:
        bounds_check(point)
    if body.distance_km is not None and not (isfinite(body.distance_km) and 0 < body.distance_km <= 50):
        raise HTTPException(422, "거리는 0 km 초과, 50 km 이하로 입력해 주세요.")
    if body.mode == "estimate":
        if body.distance_km is None or not 0.1 <= body.distance_km <= 42.2:
            raise HTTPException(422, "추천 거리는 0.1 km에서 42.2 km 사이로 입력해 주세요.")
        return get_graph(body.points, body.distance_km).estimate(body.points[0], body.distance_km * 1000).payload()
    return get_graph(body.points).connect(condensed(body.points, body.mode), mode=body.mode).payload()
def result_for(row, reused):
    return {**state_payload(), "ok": True, "success": True, "run": storage.from_run(row),
            "id": row["id"], "course_id": row["course_id"], "reused": reused}
def check_receipt(row, checksum):
    if row is not None and row["request_hash"] != checksum:
        raise HTTPException(409, "이미 다른 인증에 사용한 요청이에요. 경로를 확인한 뒤 다시 인증해 주세요.")
    return row
@app.post("/api/runs")
def save_run(body: RunRequest):
    color = validate_color(body.color)
    name = body.name.strip()
    request_id = body.request_id.strip()
    if not 1 <= len(request_id) <= 128 or any(ord(c) < 32 for c in request_id):
        raise HTTPException(422, "유효한 인증 요청 번호가 필요해요.")
    if (not body.course_id and not name) or len(name) > 60 or any(ord(c) < 32 for c in name):
        raise HTTPException(422, "코스 이름은 1자 이상, 60자 이하로 입력해 주세요.")
    if body.course_id is not None and not 1 <= len(body.course_id) <= 64:
        raise HTTPException(422, "코스 번호를 확인해 주세요.")
    if not isfinite(body.distance_km) or not 0 < body.distance_km <= 50 or not 1 <= body.duration_sec <= 86_400:
        raise HTTPException(422, "기록 거리와 시간을 확인해 주세요.")
    if len(body.coords) > 16_001 or len(body.segment_ids) > 16_000 or any(len(eid) > 64 for eid in body.segment_ids):
        raise HTTPException(422, "경로가 너무 길어요. 나누어 인증해 주세요.")
    for point in body.coords:
        bounds_check(point)
    checksum = sha256(storage.encode([body.course_id, name, color, body.coords, body.segment_ids, body.method,
                                       body.distance_km, body.duration_sec]).encode("utf-8")).hexdigest()
    with storage.connection() as db:
        prior = check_receipt(storage.receipt(db, request_id), checksum)
    if prior is not None:
        return result_for(prior, True)
    coords, ids = body.coords, body.segment_ids
    if body.course_id:
        with storage.connection() as db:
            if storage.get_course(db, body.course_id) is None:
                raise HTTPException(404, "코스를 찾을 수 없어요.")
            # Existing routes can be repeated without copying every edge ID into
            # a new request. They still go through the same geometry checks.
            saved = storage.latest_run(db, body.course_id) if not ids else None
        if saved is not None:
            saved_coords = [tuple(p) for p in json.loads(saved["coords"])]
            if not coords or coords == saved_coords:
                coords, ids = saved_coords, json.loads(saved["segment_ids"])
    graph = get_graph(coords)
    route = graph.validate(coords, ids)
    with storage.connection() as db:
        db.execute("BEGIN IMMEDIATE")
        prior = check_receipt(storage.receipt(db, request_id), checksum)
        if prior is None:
            course_id = body.course_id or storage.make_id()
            if not body.course_id:
                db.execute("INSERT INTO running_courses(id,name,color) VALUES(?,?,?)", (course_id, name, color))
            if body.course_id:
                db.execute("UPDATE running_courses SET color=? WHERE id=?", (color, course_id))
            storage.insert_run(db, graph=graph, route=route, run_id=storage.make_id(), course_id=course_id,
                               timestamp=storage.utc_now(), duration=body.duration_sec, method=body.method,
                               is_sample=0, request_id=request_id, request_hash=checksum)
        row = prior if prior is not None else storage.receipt(db, request_id)
    return result_for(row, prior is not None)
