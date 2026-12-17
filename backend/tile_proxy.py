"""Same-source tile relay for browsers without direct access to tiles.osm.kr.

No user coordinates are retained. A bounded RAM cache keeps recent public tiles.
"""
from functools import lru_cache
from math import atan, sinh, pi, degrees
from urllib.error import URLError
from urllib.request import Request, urlopen
from fastapi import APIRouter, HTTPException, Response

router = APIRouter()


@lru_cache(maxsize=256)
def _png(z, x, y):
    url = f'https://tiles.osm.kr/hot/{z}/{x}/{y}.png'
    req = Request(url, headers={'User-Agent': 'SeoulRunningMap/1.0', 'Accept': 'image/png'})
    with urlopen(req, timeout=9) as tile:
        png = tile.read(1_048_577)
    if len(png) > 1_048_576 or not png.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('Not a map tile')
    return png


@router.get('/api/map-tiles/{z}/{x}/{y}.png', include_in_schema=False)
def map_tile(z: int, x: int, y: int):
    if not 8 <= z <= 19 or not (0 <= x < 2**z and 0 <= y < 2**z):
        raise HTTPException(404)
    n = 2 ** z
    west, east = x / n * 360 - 180, (x + 1) / n * 360 - 180
    north, south = [degrees(atan(sinh(pi * (1 - 2 * k / n)))) for k in (y, y + 1)]
    if east < 126.55 or west > 127.42 or north < 37.22 or south > 37.92:
        raise HTTPException(404)
    try:
        png = _png(z, x, y)
    except (OSError, URLError, ValueError) as err:
        raise HTTPException(503, '지도 타일을 가져올 수 없어요.') from err
    return Response(png, media_type='image/png', headers={'Cache-Control': 'public, max-age=86400'})
