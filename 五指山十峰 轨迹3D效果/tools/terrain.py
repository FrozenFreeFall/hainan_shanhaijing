"""Build the Wuzhishan DEM for the offline viewer with Python 3.9+ (stdlib only).

The source is the N18E109 GLO-30 COG. The local copy contains a full tile
for the central region, and four source samples per distant vertex.
No track points are sent to a web service.
"""

import argparse
from hashlib import sha256
import json
from math import floor, isfinite
from pathlib import Path
import struct
from urllib.request import urlopen
import zlib

ASSETS = Path(__file__).resolve().parents[1] / "assets"
RAW = ASSETS / "dem"
NAME = "Copernicus_DSM_COG_10_N18_00_E109_00_DEM"
URL = f"https://copernicus-dem-30m.s3.amazonaws.com/{NAME}/{NAME}.tif"
ORIGINAL_SHA256 = "69e99d54f492780fc8292447a306e5dd5bc5f5441147e175bf69786f1bdf9713"
WEST, EAST, SOUTH, NORTH = 109.610, 109.826, 18.840, 18.971
COLS, ROWS = 779, 473
OUTER = (109.394, 109.990, 18.709, 18.999, 430, 210)
NOTICE = (
    "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus "
    "Defence and Space GmbH 2014-2018 provided under COPERNICUS by the "
    "European Union and ESA; all rights reserved"
)


def check(test, message):
    if not test:
        raise ValueError(message)


def refresh(cog):
    """Accept only the baseline COG. Avoid saving unneeded areas of the tile."""
    check(sha256(cog).hexdigest() == ORIGINAL_SHA256, "Source revision changed")
    header = cog[:4096]
    t = tags(header)
    offset = t[324][2]
    RAW.mkdir(exist_ok=True, parents=True)
    make_outer_cache(cog, t)
    (RAW / "header.bin").write_bytes(header)
    (RAW / "block2.bin").write_bytes(cog[offset:offset + t[325][2]])


def tags(header):
    """Read the numeric tags of the first IFD in the source little-endian TIFF."""
    check(header[:4] == b"II*\0", "Unexpected file type")
    directory = struct.unpack_from("<I", header, 4)[0]
    count = struct.unpack_from("<H", header, directory)[0]
    result = {}
    for index in range(count):
        pos = directory + 2 + index * 12
        tag, kind, n, offset = struct.unpack_from("<HHII", header, pos)
        if kind in (3, 4, 12):
            fmt = "<" + str(n) + {3: "H", 4: "I", 12: "d"}[kind]
            start = offset if struct.calcsize(fmt) > 4 else pos + 8
            result[tag] = struct.unpack_from(fmt, header, start)
    return result


def decode(data, size):
    """Revert TIFF FP prediction (Predictor 3), mono Float32, 1 band."""
    raw = zlib.decompress(data)
    stride = size * 4
    check(len(raw) == size * stride, "Incomplete DEM tile")
    result = []
    for pos in range(0, len(raw), stride):
        row = bytearray(raw[pos:pos + stride])
        for i in range(1, stride):
            row[i] = (row[i] + row[i - 1]) & 255
        # The four planes are most-significant byte first after differencing.
        values = bytearray(stride)
        for plane in range(4):
            values[plane::4] = row[plane * size:(plane + 1) * size]
        result.append(struct.unpack(f">{size}f", values))
    return result


def samples(region):
    west, east, south, north, cols, rows = region
    for j in range(rows):
        v = (19 - (north - (north - south) * j / (rows - 1))) * 3600
        y = floor(v)
        for i in range(cols):
            u = (west + (east - west) * i / (cols - 1) - 109) * 3600
            x = floor(u)
            yield x, y, u - x, v - y


def make_outer_cache(cog, t):
    """Keep the original four unrounded neighbours of each outer vertex."""
    check(len(cog) == 33614548, "Incomplete source")
    pairs = list(samples(OUTER))
    values = bytearray(len(pairs) * 16)
    for n in (1, 2, 3, 5, 6, 7):
        offset = t[324][n]
        block = decode(cog[offset:offset + t[325][n]], 1024)
        for idx, (x, y, _, _) in enumerate(pairs):
            for k in range(4):
                col = x + k % 2
                row = y + k // 2
                if row // 1024 * 4 + col // 1024 == n:
                    struct.pack_into("<f", values, 16 * idx + 4 * k, block[row % 1024][col % 1024])
        del block
    (RAW / "outer.f32.zlib").write_bytes(zlib.compress(values, 9))


def grid(region, get_four, resolution):
    west, east, south, north, cols, rows = region
    heights = []
    for idx, (x, y, fx, fy) in enumerate(samples(region)):
        a, b, c, d = get_four(idx, x, y)
        check(all(isfinite(h) and 0 < h < 2500 for h in (a, b, c, d)), "Missing or invalid altitude")
        elevation = (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy
        heights.append(round(elevation))
    data = dict(west=west, east=east, south=south, north=north,
                cols=cols, rows=rows, source="Copernicus DEM GLO-30",
                resolution=resolution, attribution=NOTICE, heights=heights)
    print(cols, "x", rows, "min", min(heights), "max", max(heights), "metres")
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def build(fetch):
    if fetch:
        with urlopen(URL, timeout=300) as response:
            refresh(response.read(33614549))
    t = tags((RAW / "header.bin").read_bytes())
    check(all(t[key] == (value,) for key, value in {
        256: 3600, 257: 3600, 258: 32, 259: 8, 277: 1, 317: 3,
        322: 1024, 323: 1024, 339: 3,
    }.items()), "Unexpected COG layout")
    size = t[322][0]
    lon0, lat0 = t[33922][3:5]
    dx, dy = t[33550][:2]
    check((lon0, lat0) == (109, 19) and dx == dy == 1 / 3600, "Bad grid")
    check(t[34735][8:12] == (1025, 0, 1, 2), "Expected PixelIsPoint")
    # All central points, including interpolation neighbours, fall in tile (2, 0).
    tile = decode((RAW / "block2.bin").read_bytes(), size)

    def inner_samples(_, x, y):
        x -= 2 * size
        check(0 <= x < size - 1 and 0 <= y < size - 1, "Outside source tile")
        return tile[y][x:x + 2] + tile[y + 1][x:x + 2]

    outer = zlib.decompress((RAW / "outer.f32.zlib").read_bytes())
    check(len(outer) == 16 * OUTER[4] * OUTER[5], "Invalid outer samples")
    region = (WEST, EAST, SOUTH, NORTH, COLS, ROWS)
    js = "window.TERRAIN=" + grid(region, inner_samples, 30) + ";\n"
    js += "window.OUTER=" + grid(OUTER, lambda i, x, y: struct.unpack_from("<4f", outer, i * 16), 150) + ";\n"
    (ASSETS / "terrain.js").write_bytes(js.encode("utf-8"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="Re-download source GeoTIFF from AWS")
    build(parser.parse_args().fetch)
