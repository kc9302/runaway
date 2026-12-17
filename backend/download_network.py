"""Build a portable Yeouido OSM extract for offline routing."""
import argparse
import logging
from pathlib import Path
from .osm_data import ATTRIBUTION, BUNDLE, acquire, import_extract, write_cache
from .road_graph import Graph
from .samples import sample_routes
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=BUNDLE)
    parser.add_argument("--input", type=Path, help="Optional verified local OpenStreetMap XML or Overpass JSON extract")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO)
    data = import_extract(args.input) if args.input is not None else acquire()
    graph = Graph(data)
    samples = list(sample_routes(graph))
    for info, route in samples:
        graph.validate(route.coords, route.segment_ids)
        print(f"{info['name']}: {route.length / 1000:.3f} km ({len(set(route.segment_ids))} unique OSM edges)")
    if len(samples) != 3:
        raise SystemExit("Could not resolve all three distinct sample courses; not replacing the prepared extract.")
    write_cache(data, args.output)
    print(f"Wrote {len(graph.edges)} real edges to {args.output}")
    print(f"Source: {data['source']} | © {ATTRIBUTION['name']} | {ATTRIBUTION['license']} | {ATTRIBUTION['url']}")
if __name__ == "__main__":
    main()
