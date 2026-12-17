"""Build 100 distance-based advanced guides on bundled OSM walking paths.
Run: python -m backend.tools.build_advanced /path/to/seoul_municipalities_geo_simple.json
Boundaries: KOSTAT 2013 via South Korea Maps (same input as the other guide catalogs).
No runtime routing request, user location, or database access is involved.
"""
from collections import Counter
from math import floor
from pathlib import Path
import json
import sys
from backend.city_router import CITY
from backend.road_graph import Graph, Route, dist
from .build_intermediate import cell
from .build_suggestions import ROOT, WALK, inside
from .suggestion_seeds import DISTRICTS, MINUTES_PER_KM
TARGETS = (10400, 11500, 12600, 13800)
def district_graph(ring):
    west, south = map(min, zip(*ring))
    east, north = map(max, zip(*ring))
    nodes, edges = {}, {}
    for y in range(floor(south * 50), floor(north * 50) + 1):
        for x in range(floor(west * 50), floor(east * 50) + 1):
            if not (CITY / f'{y}_{x}.json.gz').is_file():
                continue
            data = cell(y, x)
            for n, lat, lng in data['nodes']:
                if south <= lat <= north and west <= lng <= east:
                    nodes[n] = (lat, lng)
            for a, b, kind in data['edges']:
                if kind in WALK or kind == 'unclassified':
                    edges[a, b] = kind
    nodes = {n: p for n, p in nodes.items() if inside(p, ring)}
    return Graph({'nodes': [(n, *p) for n, p in nodes.items()],
                  'edges': [(a, b, k) for (a, b), k in edges.items() if a in nodes and b in nodes]})
def chain(graph, a, b, parents):
    steps = []
    while b != a:
        prev, edge = parents[b]
        steps.append((edge.id, graph.nodes[b]))
        b = prev
    route = Route([graph.nodes[a]], [])
    for edge_id, coord in reversed(steps):
        route.append(edge_id, coord)
    return route
def via_route(graph, start, costs, prev, target):
    """A bend via a second neighborhood can fit a long outward leg in a small district."""
    turns = []
    for via in sorted(costs, key=lambda n: (abs(costs[n] - target * .25), n)):
        if costs[via] < 1000 or any(dist(graph.nodes[via], graph.nodes[t]) < 260 for t in turns):
            continue
        turns.append(via)
        first = chain(graph, start, via, prev)
        used = set(first.segment_ids)
        more, previous = graph.search([(via, 0)], target * .52, discouraged=used)
        for end in sorted(more, key=lambda n: (abs(first.length + more[n] - target * .5), n))[:500]:
            second = chain(graph, via, end, previous)
            if used.intersection(second.segment_ids) or set(first.coords[:-1]).intersection(second.coords):
                continue
            if not 5025 <= first.length + second.length <= 7900:
                continue
            first.extend(second)
            first.extend(first.reverse())
            return first
        if len(turns) == 14:
            break
    return None

def build_route(graph, seed, target, earlier):
    seen = set()
    starts = sorted(graph.adj, key=lambda n: (dist(graph.nodes[n], seed), n))
    for start in starts:
        if start in seen:
            continue
        costs, prev = graph.search([(start, 0)], target * .72)
        seen.update(costs)
        # Choose several separated turn points, then compare closed walks by
        # distance and road reuse. Never multiply an existing short lap.
        ranked = sorted((abs(d - target * .47), n) for n, d in costs.items() if d >= 3600)
        turns, candidates = [], []
        for _, end in ranked:
            if any(dist(graph.nodes[end], graph.nodes[t]) < 450 for t in turns):
                continue
            turns.append(end)
            outward = chain(graph, start, end, prev)
            real_edges = set(outward.segment_ids)
            back_costs, back_prev = graph.search([(end, 0)], target * 2, {start}, discouraged=real_edges | earlier)
            if start in back_costs:
                back = chain(graph, end, start, back_prev)
                full = Route(list(outward.coords), list(outward.segment_ids), outward.length)
                full.extend(back)
                if 10050 <= full.length <= 16200:
                    overlap = sum(graph.edges[e].length for e in real_edges.intersection(back.segment_ids))
                    used = sum(graph.edges[e].length for e in set(full.segment_ids).intersection(earlier))
                    candidates.append((abs(full.length - target) + overlap * .8 + used * 1.5, full))
            if len(turns) >= 9:
                break
        # A single 5+ km outward leg and its exact return is also a valid guide.
        near_half = sorted((abs(d * 2 - target), n) for n, d in costs.items() if 5025 <= d <= 7900)
        if near_half:
            out = chain(graph, start, near_half[0][1], prev)
            used = sum(graph.edges[e].length for e in set(out.segment_ids).intersection(earlier))
            penalty = out.length * .8 + used * 1.5
            out.extend(out.reverse())
            candidates.append((abs(out.length - target) + penalty, out))
        if candidates:
            return min(candidates, key=lambda pair: pair[0])[1]
        if len(costs) > 700:
            route = via_route(graph, start, costs, prev, target)
            if route:
                return route
    raise ValueError(f'No 10km+ connected route near {seed}')
def main(boundaries):
    features = json.loads(Path(boundaries).read_text())['features']
    rings = {f['properties']['name']: f['geometry']['coordinates'][0] for f in features}
    courses, signatures = [], set()
    for district, key, seeds in DISTRICTS:
        graph = district_graph(rings[district])
        earlier = set()
        for i, (label, lat, lng) in enumerate(seeds):
            route = build_route(graph, (lat, lng), TARGETS[i], earlier)
            # No edge can be traversed more than once in each direction.
            assert max(Counter(route.segment_ids).values()) <= 2
            graph.validate(route.coords, route.segment_ids)
            assert route.coords[0] == route.coords[-1] and all(inside(p, rings[district]) for p in route.coords)
            signature = frozenset(route.segment_ids)
            assert signature not in signatures
            signatures.add(signature)
            earlier.update(signature)
            km = round(route.length / 1000, 3)
            assert km >= 10
            name = label.replace(' 생활권', '').replace(' 주변', '') + ' 장거리 코스'
            if dist((lat, lng), route.coords[0]) > 1000:
                name = f'{district} 장거리 코스 {i + 1}'
            courses.append({'id': f'advanced-{key}-{i + 1}', 'district': district, 'name': name,
                            'distance_km': km, 'minutes': round(km * MINUTES_PER_KM), 'coords': route.coords})
        print(district, [c['distance_km'] for c in courses[-4:]], flush=True)
        del graph
    assert len(courses) == len({c['id'] for c in courses}) == 100
    assert Counter(c['district'] for c in courses) == {d:4 for d, _, _ in DISTRICTS}
    rows = [json.dumps(c, ensure_ascii=False, separators=(',', ':')) for c in courses]
    (ROOT / 'src/data/advancedCourses.json').write_text('[\n' + ',\n'.join(rows) + '\n]\n')
if __name__ == '__main__':
    main(sys.argv[1])
