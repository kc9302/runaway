"""Sample course definitions: search hints, never used directly as route geometry."""
from .road_graph import RouteError
# User-specified names, colors, and areas. Candidate waypoints constrain the
# search to the named area; every resulting coordinate comes from an OSM edge.
EXAMPLES = (
    {"id": "hangang", "name": "한강공원 러닝", "color": "#FF702D", "date": "2026-03-15T07:30:00+09:00", "pace": 365,
     "candidates": (
         ((37.52936, 126.92662), (37.53016, 126.93014), (37.53000, 126.93257), (37.52852, 126.93505), (37.52650, 126.93825)),
         ((37.53120, 126.92480), (37.53025, 126.93008), (37.52910, 126.93407), (37.52618, 126.93815)),
         ((37.53120, 126.92360), (37.53000, 126.92830), (37.52995, 126.93260)),
     )},
    {"id": "yeouido-park", "name": "여의도공원 루프", "color": "#4583F1", "date": "2026-03-12T18:00:00+09:00", "pace": 390,
     "candidates": (
         ((37.52893, 126.92200), (37.52814, 126.92065), (37.52603, 126.92262), (37.52357, 126.92379),
          (37.52395, 126.92550), (37.52622, 126.92452), (37.52893, 126.92200)),
         ((37.52786, 126.92196), (37.52656, 126.92140), (37.52496, 126.92302), (37.52542, 126.92465),
          (37.52685, 126.92354), (37.52786, 126.92196)),
     )},
    {"id": "saetgang", "name": "샛강 산책로", "color": "#22B584", "date": "2026-03-09T08:15:00+09:00", "pace": 425,
     "candidates": (
         ((37.51889, 126.91091), (37.51797, 126.91474), (37.51745, 126.91806),
          (37.51649, 126.92202), (37.51570, 126.92572), (37.51649, 126.92930)),
         ((37.51910, 126.91080), (37.51791, 126.91512), (37.51690, 126.91936), (37.51582, 126.92320)),
         ((37.51816, 126.91410), (37.51696, 126.91853), (37.51627, 126.92161)),
     )},
)
def sample_routes(graph):
    used = set()
    for sample in EXAMPLES:
        closed = sample["id"] == "yeouido-park"
        for hints in sample["candidates"]:
            try:
                route = graph.connect(hints, sample=True, closed=closed)
                if route.length < 250:
                    continue
                if closed:
                    forward = route.segment_ids
                    if not forward or len(set(forward)) < len(forward) * 0.55 or route.coords[0] != route.coords[-1]:
                        continue
                if len(set(route.segment_ids) & used) > 0.25 * len(set(route.segment_ids)):
                    continue
                used.update(route.segment_ids)
                yield sample, route
                break
            except RouteError:
                continue
        else:
            # If a later OSM snapshot invalidates the hints, try a short route
            # based on a single local anchor, still entirely on genuine edges.
            start = sample["candidates"][-1][0]
            try:
                route = graph.estimate(start, 900 if closed else 1500, sample=True, require_loop=closed)
                if len(set(route.segment_ids) & used) <= 0.25 * len(set(route.segment_ids)):
                    used.update(route.segment_ids)
                    yield sample, route
            except RouteError:
                continue
