"""Build the read-only beginner map catalog; never opens the application DB.

python -m backend.tools.build_suggestions path/to/seoul_municipalities_geo_simple.json
Boundary source: South Korea Maps, KOSTAT 2013 Seoul municipalities (WGS84).
Paths: the bundled OSM/BBBike Seoul pedestrian network, © OpenStreetMap contributors.
"""
from collections import Counter
from functools import lru_cache
import json
from pathlib import Path
import sys

from backend.city_router import for_points
from backend.road_graph import Graph, RouteError, dist
from .suggestion_seeds import DISTRICTS, MINUTES_PER_KM, TARGETS_M

ROOT = Path(__file__).resolve().parents[2]
WALK = {'footway', 'pedestrian', 'path', 'living_street', 'track', 'residential', 'service'}


def inside(point, ring):
    lat, lon = point
    result = False
    for (x, y), (u, v) in zip(ring, ring[1:]):
        if (y > lat) != (v > lat) and lon < x + (u-x) * (lat-y) / (v-y):
            result = not result
    return result


def make_guide(seed, target, boundary, used):
    raw = for_points([seed], 3)

    @lru_cache(maxsize=None)
    def allow(n):
        p = raw.nodes[n]
        return dist(seed, p) <= 1450 and inside(p, boundary)

    graph = Graph({
        'nodes': [[n, *p] for n, p in raw.nodes.items() if allow(n)],
        'edges': [[e.a, e.b, e.kind] for e in raw.edges.values()
                  if e.kind in WALK and e.id not in used and allow(e.a) and allow(e.b)]
    })
    starts = graph.nearby(seed, 600, 100, sample=True)
    for snap in starts[::3]:
        for length in [target, 850, 650]:
            try:
                route = graph.estimate(snap.point, length, sample=True)
                checked = raw.validate(route.coords, route.segment_ids)
                if 600 <= checked.length <= 2000:
                    return checked
            except RouteError:
                continue
    raise RuntimeError(f'No suitable walking route near {seed}')


def main(source):
    data = json.loads(Path(source).read_text())
    bounds = {f['properties']['name']: f['geometry']['coordinates'][0] for f in data['features']}
    courses = []
    used = set()
    for district, key, seeds in DISTRICTS:
        for idx, (name, lat, lon) in enumerate(seeds):
            route = make_guide((lat, lon), TARGETS_M[idx], bounds[district], used)
            used.update(route.segment_ids)
            coords = [[round(a, 7), round(b, 7)] for a, b in route.coords]
            assert all(inside(p, bounds[district]) for p in coords)
            km = round(route.length / 1000, 3)
            label = name.replace(' 생활권', '').replace(' 주변', '')
            courses.append({'id': f'guide-{key}-{idx+1}', 'district': district,
                            'name': label + ' 러닝길', 'distance_km': km,
                            'minutes': round(km * MINUTES_PER_KM), 'coords': coords})
        print(district, len(courses), flush=True)
    assert len(courses) == len({c['id'] for c in courses}) == 100
    assert set(Counter(c['district'] for c in courses).values()) == {4}
    output = ROOT / 'src/data/beginnerCourses.json'
    output.write_text('[\n' + ',\n'.join(json.dumps(c, ensure_ascii=False, separators=(',', ':'))
                                         for c in courses) + '\n]\n')
    distances = [c['distance_km'] for c in courses]
    print(f'Validated 100 unique routes, {min(distances):.3f}–{max(distances):.3f} km.')


if __name__ == '__main__':
    main(sys.argv[1])
