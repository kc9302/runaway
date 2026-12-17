"""Load only the part of Seoul used by this run (local, ODbL pedestrian graph)."""
from functools import lru_cache
import gzip
import json
from math import floor
from pathlib import Path
from .osm_data import BOUNDS
from .road_graph import Graph, RouteError
CITY = Path(__file__).with_name('city_network')
SEOUL = (37.41, 126.75, 37.715, 127.19)
SOURCE = 'https://download.bbbike.org/osm/bbbike/Seoul/Seoul.osm.pbf'


def in_yeouido(points):
    south, west, north, east = BOUNDS
    return all(south <= lat <= north and west <= lon <= east for lat, lon in points)


@lru_cache(maxsize=2)
def read_cells(y0, x0, y1, x1):
    nodes = {}
    edges = {}
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            path = CITY / f'{y}_{x}.json.gz'
            if not path.is_file():
                continue
            with gzip.open(path, 'rt') as file:
                cell = json.load(file)
            for row in cell['nodes']:
                nodes[row[0]] = row
            for row in cell['edges']:
                edges[tuple(row[:2])] = row
    if not edges:
        raise RouteError('이 위치에서는 보행로를 찾지 못했어요. 서울의 도로 위에서 다시 골라 주세요.')
    return Graph({'nodes': nodes.values(), 'edges': edges.values(), 'source': SOURCE})


def for_points(points, distance_km=0):
    if not points:
        raise RouteError('지도에서 출발점을 선택해 주세요.')
    margin = max(.005, min(.028, (distance_km or 0) * .0027))
    south = max(SEOUL[0], min(p[0] for p in points) - margin)
    west = max(SEOUL[1], min(p[1] for p in points) - margin * 1.25)
    north = min(SEOUL[2], max(p[0] for p in points) + margin)
    east = min(SEOUL[3], max(p[1] for p in points) + margin * 1.25)
    return read_cells(floor(south*50), floor(west*50), floor(north*50), floor(east*50))
