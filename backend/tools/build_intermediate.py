"""Build 100 read-only distance-based intermediate guides from bundled OSM walking edges.
Usage: python -m backend.tools.build_intermediate path/to/seoul_municipalities_geo_simple.json
The boundary file is the same South Korea Maps / KOSTAT 2013 source used for beginner guides.
No database or external routing service is accessed.
"""
from collections import Counter
from functools import lru_cache
import gzip
import json
from math import floor
from pathlib import Path
import sys
from backend.city_router import CITY
from backend.road_graph import Graph, Route, dist, interpolate
from .build_suggestions import ROOT, WALK, inside
from .suggestion_seeds import DISTRICTS, MINUTES_PER_KM
TARGETS = (3000, 3500, 2800, 4000)
@lru_cache(24)
def cell(y, x):
    with gzip.open(CITY / f'{y}_{x}.json.gz', 'rt') as handle:
        return json.load(handle)
def neighborhood(seed, boundary, used):
    lat, lon = seed
    nodes, edges = {}, {}
    for y in range(floor((lat-.021)*50), floor((lat+.021)*50)+1):
        for x in range(floor((lon-.026)*50), floor((lon+.026)*50)+1):
            data = cell(y, x)
            for n, a, b in data['nodes']:
                if dist(seed, (a,b)) < 2200:
                    nodes[n] = (a,b)
            for a, b, kind in data['edges']:
                if kind in WALK:
                    edges[tuple(sorted((a,b)))] = kind
    nodes = {n: p for n, p in nodes.items() if inside(p, boundary)}
    links = [(a,b,k) for (a,b),k in edges.items() if a in nodes and b in nodes and (a,b) not in used]
    return Graph({'nodes': [(n,*p) for n,p in nodes.items()], 'edges': links})
def make_course(graph, seed, target):
    # One outward path with a different return if the neighborhood has a loop.
    # Otherwise return along the outward path once, never repeat a small lap.
    starts = sorted(graph.adj, key=lambda n: (dist(seed, graph.nodes[n]), n))
    isolated = set()
    for start in starts[::3]:
        if start in isolated:
            continue
        costs, prev = graph.search([(start, 0)], target*.68)
        ends = sorted((abs(cost-target*.45), n) for n,cost in costs.items() if cost >= target*.40)
        if not ends:
            # Nothing reached the target radius: skip this disconnected pocket.
            isolated.update(costs)
            continue
        def trace(a, b, parents):
            chain = []
            while b != a:
                p, edge = parents[b]
                chain.append((edge.id, graph.nodes[b]))
                b = p
            route = Route([graph.nodes[a]], [])
            for eid, coord in reversed(chain):
                route.append(eid, coord)
            return route
        for _,end in ends[:5]:
            out = trace(start, end, prev)
            used = set(out.segment_ids)
            back, previous = graph.search([(end, 0)], target*1.5, {start}, discouraged=used)
            if start not in back:
                continue
            ret = trace(end, start, previous)
            overlap = sum(graph.edges[e].length for e in used.intersection(ret.segment_ids))
            if overlap > target*.15 or not max(2500,target*.88) <= out.length+ret.length <= min(4500,target*1.12):
                continue
            out.extend(ret)
            return graph.validate(out.coords, out.segment_ids)
        candidates = [(length,n) for n,length in costs.items() if length >= target*.5]
        if candidates:
            _, end = min(candidates)
            out = trace(start, end, prev)
            remaining = target*.5 - (out.length - dist(out.coords[-2],out.coords[-1]))
            out.coords[-1] = interpolate(out.coords[-2], out.coords[-1], remaining / dist(out.coords[-2],out.coords[-1]))
            checked = graph.validate(out.coords, out.segment_ids)
            checked.extend(checked.reverse())
            return graph.validate(checked.coords, checked.segment_ids)
    raise RuntimeError(f'Cannot build a connected route near {seed}')
def main(boundaries):
    features = json.loads(Path(boundaries).read_text())['features']
    rings = {f['properties']['name']: f['geometry']['coordinates'][0] for f in features}
    courses, used = [], set()
    for district, key, seeds in DISTRICTS:
        for i,(name,lat,lon) in enumerate(seeds):
            graph = neighborhood((lat,lon),rings[district],used)
            route = make_course(graph, (lat,lon), TARGETS[i])
            coords = [[round(a,7),round(b,7)] for a,b in route.coords]
            route = graph.validate(coords, route.segment_ids)
            assert all(inside(p, rings[district]) for p in coords)
            km = round(route.length/1000, 3)
            assert 2.5 <= km <= 4.5
            used.update(graph.edges[e].nodes for e in route.segment_ids)
            label = name.replace(' 생활권','').replace(' 주변','')
            courses.append({'id':f'intermediate-{key}-{i+1}', 'district':district, 'name':label+' 페이스 코스',
                            'distance_km':km, 'minutes':round(km*MINUTES_PER_KM), 'coords':coords})
        print(district,len(courses), flush=True)
    assert len(courses) == len({c['id'] for c in courses}) == 100
    assert Counter(c['district'] for c in courses) == {district:4 for district,_,_ in DISTRICTS}
    out = ROOT / 'src/data/intermediateCourses.json'
    out.write_text('[\n'+',\n'.join(json.dumps(c,ensure_ascii=False,separators=(',',':')) for c in courses)+'\n]\n')
    kms = [c['distance_km'] for c in courses]
    print(f'Validated {len(kms)} guides: {min(kms)}–{max(kms)} km')
if __name__ == '__main__':
    main(sys.argv[1])
