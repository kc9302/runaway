"""Pedestrian route snapping and routing over real OSM node-to-node edges."""
from collections import defaultdict
from dataclasses import dataclass
from heapq import heappop, heappush
from math import cos, floor, hypot, isfinite, radians
from .osm_data import BOUNDS
Point = tuple[float, float]
MIN_ROUTE_M = 3
MAX_ROUTE_M = 50_000
LAT0, LON0 = 37.529, 126.927
LAT_METERS = 111_195.08
LON_METERS = LAT_METERS * cos(radians(LAT0))
CELL = 65
EDGE_MATCH_M = 0.9
WALKWAYS = {"footway", "path", "pedestrian", "steps", "track"}
class RouteError(ValueError):
    pass
def bounds_check(point):
    lat, lon = point
    south, west, north, east = 37.41, 126.75, 37.715, 127.19
    if not isfinite(lat) or not isfinite(lon) or not south <= lat <= north or not west <= lon <= east:
        raise RouteError("서울 지도 안의 보행로에서 지점을 골라 주세요.")
def xy(point):
    return (point[1] - LON0) * LON_METERS, (point[0] - LAT0) * LAT_METERS
def dist(a, b):
    return hypot((a[0] - b[0]) * LAT_METERS, (a[1] - b[1]) * LON_METERS)
def interpolate(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
@dataclass(frozen=True)
class Edge:
    id: str
    a: int
    b: int
    length: float
    kind: str
    @property
    def nodes(self):
        return self.a, self.b
@dataclass(frozen=True)
class Snap:
    edge: Edge
    t: float
    point: Point
@dataclass
class Route:
    coords: list[Point]
    segment_ids: list[str]
    length: float = 0
    def append(self, edge_id, end):
        meters = dist(self.coords[-1], end)
        if meters < 0.001:
            return
        self.coords.append(end)
        self.segment_ids.append(edge_id)
        self.length += meters
    def extend(self, route):
        for edge_id, endpoint in zip(route.segment_ids, route.coords[1:]):
            self.append(edge_id, endpoint)
    def reverse(self):
        return Route(self.coords[::-1], self.segment_ids[::-1], self.length)
    def payload(self):
        return {"coords": self.coords, "segment_ids": self.segment_ids, "distance_km": round(self.length / 1000, 4)}
class Graph:
    def __init__(self, data):
        self.source = data.get("source")
        self.osm_timestamp = data.get("osm_timestamp")
        self.nodes = {n: (lat, lon) for n, lat, lon in data["nodes"]}
        self.edges = {}
        self.adj = defaultdict(list)
        self.grid = defaultdict(list)
        for a, b, kind in data["edges"]:
            a, b = sorted((a, b))
            if a not in self.nodes or b not in self.nodes:
                continue
            length = dist(self.nodes[a], self.nodes[b])
            if length < 0.001:
                # Do not expose zero-length edges as selectable segments.
                continue
            edge = Edge(f"osm:{a}:{b}", a, b, length, kind)
            self.edges[edge.id] = edge
            self.adj[a].append((b, edge))
            self.adj[b].append((a, edge))
            x1, y1 = xy(self.nodes[a])
            x2, y2 = xy(self.nodes[b])
            for gx in range(floor(min(x1, x2) / CELL), floor(max(x1, x2) / CELL) + 1):
                for gy in range(floor(min(y1, y2) / CELL), floor(max(y1, y2) / CELL) + 1):
                    self.grid[(gx, gy)].append(edge)
    def projected(self, point, edge):
        a, b = self.nodes[edge.a], self.nodes[edge.b]
        ax, ay = xy(a)
        bx, by = xy(b)
        px, py = xy(point)
        t = max(0., min(1., ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / edge.length ** 2))
        return Snap(edge, t, interpolate(a, b, t))
    def nearby(self, point, max_offset, count=5, sample=False):
        x, y = xy(point)
        seen = set()
        candidates = []
        for i in range(floor((x - max_offset) / CELL), floor((x + max_offset) / CELL) + 1):
            for j in range(floor((y - max_offset) / CELL), floor((y + max_offset) / CELL) + 1):
                for edge in self.grid.get((i, j), ()):
                    if edge.id in seen:
                        continue
                    seen.add(edge.id)
                    snap = self.projected(point, edge)
                    offset = dist(point, snap.point)
                    if offset <= max_offset:
                        score = offset + (35 if sample and edge.kind not in WALKWAYS else 0)
                        candidates.append((score, edge.id, snap))
        candidates.sort(key=lambda row: row[:2])
        return [row[2] for row in candidates[:count]]
    @staticmethod
    def ends(snap):
        return ((snap.edge.a, snap.t * snap.edge.length), (snap.edge.b, (1 - snap.t) * snap.edge.length))
    def search(self, starts, max_cost, targets=None, sample=False, discouraged=None):
        """Bounded Dijkstra with partial-edge origin costs and deterministic ordering."""
        best, previous, heap = {}, {}, []
        for node, cost in starts:
            best[node] = cost
            heappush(heap, (cost, node))
        remaining = set(targets) if targets is not None else None
        while heap:
            cost, node = heappop(heap)
            if cost != best[node] or cost > max_cost:
                continue
            if remaining is not None:
                remaining.discard(node)
                if not remaining:
                    break
            for neighbor, edge in self.adj[node]:
                factor = 1.0
                if edge.kind in {"primary", "primary_link", "secondary", "secondary_link", "trunk"}:
                    factor += 0.16
                if sample and edge.kind not in WALKWAYS:
                    factor += 0.65
                if discouraged and edge.id in discouraged:
                    factor += 3.0
                nc = cost + edge.length * factor
                if nc < best.get(neighbor, float("inf")) and nc <= max_cost:
                    best[neighbor] = nc
                    previous[neighbor] = (node, edge)
                    heappush(heap, (nc, neighbor))
        return best, previous
    def trace(self, origin, destination_node, previous):
        steps = []
        cursor = destination_node
        while cursor in previous:
            prev, edge = previous[cursor]
            steps.append((edge.id, self.nodes[cursor]))
            cursor = prev
        route = Route([origin.point], [])
        route.append(origin.edge.id, self.nodes[cursor])
        for edge_id, end in reversed(steps):
            route.append(edge_id, end)
        return route
    def to_snap(self, origin, dest, costs, previous):
        possibilities = [(costs[n] + extra, n) for n, extra in self.ends(dest) if n in costs]
        if origin.edge.id == dest.edge.id:
            same = dist(origin.point, dest.point)
            if not possibilities or same <= min(possibilities)[0]:
                route = Route([origin.point], [])
                route.append(origin.edge.id, dest.point)
                return route
        if not possibilities:
            return None
        _, node = min(possibilities)
        route = self.trace(origin, node, previous)
        route.append(dest.edge.id, dest.point)
        return route
    def connect(self, points, *, mode="manual", sample=False, closed=False):
        limit = 145 if sample else (70 if mode == "gps" else 42)
        for point in points:
            bounds_check(point)
        matched = [(p, self.nearby(p, limit, 8 if sample else 5, sample)) for p in points]
        if mode == "gps":
            on_road = [item for item in matched if item[1]]
            if len(on_road) >= 2 and len(on_road) >= 0.75 * len(matched):
                matched = on_road
        if not matched or any(not options for _, options in matched):
            raise RouteError("보행로와 너무 먼 지점이 있어요. 지도에서 길에 더 가까운 곳을 골라 주세요.")
        if len(matched) == 1:
            if mode == "gps":
                raise RouteError("기록된 위치가 부족해요. 이동한 뒤 다시 시도해 주세요.")
            return Route([matched[0][1][0].point], [])
        def penalty(point, snap):
            return dist(point, snap.point) * (3 if sample else 4) + (140 if sample and snap.edge.kind not in WALKWAYS else 0)
        # Keep a small set of alternative snaps at junctions or parallel roads.
        # Each transition remains wholly on the underlying road graph.
        first_point, first = matched[0]
        if closed:
            # Keep the same projected point at both ends of a sample loop.
            first = first[:1]
            matched[-1] = matched[-1][0], first
        states = [(penalty(first_point, snap), snap, None) for snap in first[:4]]
        for (prev_point, _), (point, options) in zip(matched, matched[1:]):
            gap = dist(prev_point, point)
            max_leg = min(17_000, max(130 if mode == "gps" else 205, gap * (2.8 if mode == "gps" else 3.4) + 95))
            targets = {node for snap in options for node in snap.edge.nodes}
            best = {}
            for score, snap, history in states:
                costs, previous = self.search(self.ends(snap), max_leg, targets, sample=sample)
                for index, target in enumerate(options):
                    piece = self.to_snap(snap, target, costs, previous)
                    if piece is None or piece.length > max_leg:
                        continue
                    # Avoid traces that jump onto and immediately off a parallel road.
                    piece_cost = piece.length
                    if sample:
                        piece_cost += sum(dist(a, b) for a, b, eid in zip(piece.coords, piece.coords[1:], piece.segment_ids)
                                          if self.edges[eid].kind not in WALKWAYS) * 0.65
                    total = score + piece_cost + penalty(point, target)
                    if index not in best or total < best[index][0]:
                        best[index] = (total, target, (history, piece))
            if not best:
                raise RouteError("선택한 지점을 잇는 보행로를 찾지 못했어요. 길을 따라 지점을 더 가까이 골라 주세요.")
            states = sorted(best.values(), key=lambda v: v[0])[:3]
        _, end, history = min(states, key=lambda v: v[0])
        pieces = []
        while history is not None:
            history, piece = history
            pieces.append(piece)
        route = Route([pieces[-1].coords[0] if pieces else end.point], [])
        for piece in reversed(pieces):
            route.extend(piece)
        if route.length > MAX_ROUTE_M:
            raise RouteError("한 번에 최대 50 km까지 기록할 수 있어요.")
        return route
    def estimate(self, point, target_m, *, sample=False, require_loop=False):
        bounds_check(point)
        options = self.nearby(point, 110 if sample else 65, 4, sample)
        if not options:
            raise RouteError("출발점을 보행로 가까이에서 골라 주세요.")
        if target_m > 12_000:
            laps = int(target_m / 6000 + 0.5)
        else:
            laps = 1
        goal = target_m / laps
        result = None
        for origin in options[:3]:
            costs, previous = self.search(self.ends(origin), min(13_000, goal * 0.8 + 150), sample=sample)
            ordered = sorted((abs(cost - goal * 0.45), node) for node, cost in costs.items() if cost > goal * 0.16)
            # Try a return leg that avoids the route taken out, yielding real loops where possible.
            for _, node in ordered[:10]:
                outward = self.trace(origin, node, previous)
                used = set(outward.segment_ids)
                returns, back_prev = self.search(((node, 0),), goal * 1.75 + 250, origin.edge.nodes, sample=sample, discouraged=used)
                ends = [(returns[n] + offset, n) for n, offset in self.ends(origin) if n in returns]
                if not ends:
                    continue
                _, end_node = min(ends)
                step_list = []
                cursor = end_node
                while cursor in back_prev:
                    prev, edge = back_prev[cursor]
                    step_list.append((edge.id, self.nodes[cursor]))
                    cursor = prev
                candidate = Route(outward.coords[:], outward.segment_ids[:], outward.length)
                for eid, endpoint in reversed(step_list):
                    candidate.append(eid, endpoint)
                candidate.append(origin.edge.id, origin.point)
                overlap = sum(self.edges[eid].length for eid in set(candidate.segment_ids[len(outward.segment_ids):]) & used)
                error = abs(candidate.length - goal)
                if error <= goal * 0.14 and overlap <= goal * 0.2:
                    score = error + overlap * 0.7
                    if result is None or score < result[0]:
                        result = score, candidate
            if result is not None:
                break
            if require_loop:
                continue
            long_enough = sorted((cost, node) for node, cost in costs.items() if cost >= goal / 2)
            for _, node in long_enough[:20]:
                outward = self.trace(origin, node, previous)
                if outward.length < goal / 2:
                    continue
                clipped = Route([origin.point], [])
                for eid, endpoint in zip(outward.segment_ids, outward.coords[1:]):
                    left = goal / 2 - clipped.length
                    step = dist(clipped.coords[-1], endpoint)
                    if step >= left:
                        clipped.append(eid, interpolate(clipped.coords[-1], endpoint, left / step))
                        break
                    clipped.append(eid, endpoint)
                clipped.extend(clipped.reverse())
                if clipped.length >= MIN_ROUTE_M:
                    result = goal * 0.2, clipped
                    break
            if result is not None:
                break
        if result is None:
            raise RouteError("이 출발점에서 입력한 거리에 맞는 보행 경로를 찾지 못했어요.")
        _, one_lap = result
        route = Route([one_lap.coords[0]], [])
        for _ in range(laps):
            route.extend(one_lap)
        if route.length > MAX_ROUTE_M:
            raise RouteError("한 번에 최대 50 km까지 기록할 수 있어요.")
        return route
    def validate(self, coords, segment_ids):
        if len(coords) < 2 or len(segment_ids) != len(coords) - 1 or len(segment_ids) > 16_000:
            raise RouteError("먼저 두 지점 이상을 연결한 보행 경로를 확인해 주세요.")
        for point in coords:
            bounds_check(point)
        result = Route([coords[0]], [])
        previous = None
        for a, b, key in zip(coords, coords[1:], segment_ids):
            edge = self.edges.get(key)
            if edge is None:
                raise RouteError("도로 정보가 바뀌었어요. 경로를 다시 확인해 주세요.")
            on_a, on_b = self.projected(a, edge), self.projected(b, edge)
            if max(dist(a, on_a.point), dist(b, on_b.point)) > EDGE_MATCH_M or dist(a, b) < 0.001:
                raise RouteError("확인한 경로가 보행로와 일치하지 않아요. 경로를 다시 선택해 주세요.")
            if previous is not None and previous != edge:
                common = set(previous.nodes).intersection(edge.nodes)
                if not any(dist(a, self.nodes[n]) <= EDGE_MATCH_M for n in common):
                    raise RouteError("서로 연결되지 않은 보행로 구간이 있어요.")
            result.append(edge.id, b)
            previous = edge
        if not MIN_ROUTE_M <= result.length <= MAX_ROUTE_M:
            raise RouteError("인증할 수 있는 거리는 3 m부터 50 km까지예요.")
        return result
