"""Backend-only integration check using a prepared, real OSM extract."""
import asyncio
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from fastapi import HTTPException
from . import main
from .preferences import Preferences, get_settings, update_settings
from .osm_data import BUNDLE, cache_path
from .road_graph import RouteError
def find_input(state, course):
    graph = main.get_graph()
    for edge_id in course["segment_ids"]:
        edge = graph.edges[edge_id]
        if 15 <= edge.length <= 90:
            result = main.find_route(main.RouteRequest(points=[graph.nodes[edge.a], graph.nodes[edge.b]], mode="manual"))
            if result["distance_km"] >= 0.003:
                return result
    raise AssertionError("No suitable real road for a short manual selection")
async def check():
    async with main.lifespan(main.app):
        state = main.get_state()
        assert state["network"]["status"] == "ready"
        courses = {c["id"]: c for c in state["courses"]}
        assert list(courses) == ["hangang", "yeouido-park", "saetgang"]
        assert state["stats"]["count"] == 12 and state["stats_are_sample"]
        # Recommendation layers store only visibility; they are not running records.
        assert get_settings()['intermediate'] and get_settings()['suggestions']
        assert get_settings()['advanced']
        settings = update_settings(Preferences(advanced=False))
        assert not settings['advanced'] and all(settings[k] for k in ('intermediate', 'suggestions', 'routes', 'labels'))
        settings = update_settings(Preferences(intermediate=False))
        assert not settings['intermediate'] and settings['suggestions'] and settings['routes']
        assert main.get_state()['stats'] == state['stats']
        for c in courses.values():
            assert c["is_sample"] and c["count"] >= 1
            main.get_graph().validate(c["coords"], c["segment_ids"])
        park = courses["yeouido-park"]
        assert park["coords"][0] == park["coords"][-1]
        route = find_input(state, park)
        start = main.find_route(main.RouteRequest(points=[route["coords"][0]], mode="manual"))
        assert len(start["coords"]) == 1 and start["segment_ids"] == []
        estimate = main.find_route(main.RouteRequest(points=[park["coords"][0]], mode="estimate", distance_km=0.7))
        assert 0.60 <= estimate["distance_km"] <= 0.80
        main.get_graph().validate(estimate["coords"], estimate["segment_ids"])
        gps = main.find_route(main.RouteRequest(points=route["coords"], mode="gps"))
        assert gps["distance_km"] >= 0.003
        # Use an estimate: an out-and-back can repeat road IDs within one run.
        request = main.RunRequest(course_id=None, name="검증 코스", color="#112233", coords=estimate["coords"],
                                  segment_ids=estimate["segment_ids"], method="estimate", distance_km=estimate["distance_km"],
                                  duration_sec=360, request_id="check-first")
        first = main.save_run(request)
        assert first["stats"]["count"] == 1 and not first["stats_are_sample"]
        assert all(s["count"] == 1 for s in first["segments"] if not s["is_sample"])
        second = main.save_run(request)
        assert second["reused"] and second["id"] == first["id"] and second["stats"]["count"] == 1
        request.name = "변경된 코스"
        try:
            main.save_run(request)
        except HTTPException as error:
            assert error.status_code == 409
        else:
            raise AssertionError("Changed body must not reuse its request ID")
        preset = courses["hangang"]
        repeat = main.RunRequest(course_id=preset["id"], name=preset["name"], color=preset["color"], coords=[],
                                 segment_ids=[], method="manual", distance_km=preset["distance_km"], duration_sec=600,
                                 request_id="check-repeat-preset")
        confirmed = main.save_run(repeat)
        assert confirmed["stats"]["count"] == 2 and len(confirmed["records"]) == 14
        repeat.request_id = "check-repeat-preset-again"
        confirmed_again = main.save_run(repeat)
        assert confirmed_again["stats"]["count"] == 3
        assert any(s["course_id"] == preset["id"] and s["count"] == 2 for s in confirmed_again["segments"])
        color = main.change_color(preset["id"], main.ColorRequest(color="#aabbcc"))
        assert color["ok"] and all(s["color"] == "#AABBCC" for s in color["segments"] if s["course_id"] == preset["id"])
        try:
            main.find_route(main.RouteRequest(points=[(0, 0)], mode="manual"))
        except RouteError:
            pass
        else:
            raise AssertionError("Out-of-bounds routes must be rejected")
    async with main.lifespan(main.app):
        restored = main.get_state()
        assert not get_settings()['advanced']
        assert not get_settings()['intermediate'] and get_settings()['suggestions']
        assert restored["stats"]["count"] == 3
        assert next(c for c in restored["courses"] if c["id"] == "hangang")["color"] == "#AABBCC"
if __name__ == "__main__":
    if not any(p.is_file() for p in (cache_path(), BUNDLE)):
        raise SystemExit("Prepare the real OSM extract first: python -m backend.download_network")
    with TemporaryDirectory() as d:
        os.environ["RUN_MAP_DB"] = str(Path(d) / "test.db")
        os.environ["RUN_MAP_OFFLINE"] = "1"
        asyncio.run(check())
    print("Real OSM routing, sample totals, idempotency, colors, and persistence checks passed.")
