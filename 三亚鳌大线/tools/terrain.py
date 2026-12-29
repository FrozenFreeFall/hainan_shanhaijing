"""Rebuild the Sanya terrain from the local GLO-30 crop, with Python 3.9+.

Use --source to import a complete N18E109 COG or --fetch to download it.
The only remote request is the public TIFF. No track data is used.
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
# 0.5 arcsec display spacing (approximately). Source resolution is 1 arcsec.
MAIN = (109.117, 109.223, 18.268, 18.350, 765, 593)
OUTER = (109.010, 109.390, 18.140, 18.490, 343, 316)
# The unresampled COG crop has one sample of padding around the outer grid.
X0, Y0, W, H = 35, 1835, 1371, 1263
CACHE = RAW / "nanshan.f32.zlib"
NOTICE = (
    "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus "
    "Defence and Space GmbH 2014-2018 provided under COPERNICUS by the "
    "European Union and ESA; all rights reserved"
)


def check(test, message):
    if not test:
        raise ValueError(message)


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


def extract(cog):
    """Store a cropped row-major grid. Its first sample is at COG (X0,Y0)."""
    check(sha256(cog).hexdigest() == ORIGINAL_SHA256, "Unexpected N18E109 source")
    t = tags(cog[:4096])
    check(all(t[key] == (value,) for key, value in {
        256: 3600, 257: 3600, 258: 32, 259: 8, 277: 1, 317: 3,
        322: 1024, 323: 1024, 339: 3,
    }.items()), "Unexpected COG layout")
    check(t[33922][3:5] == (109, 19) and t[33550][:2] == (1/3600, 1/3600),
          "Bad coordinate origin or resolution")
    check(t[34735][8:12] == (1025, 0, 1, 2), "Expected PixelIsPoint")
    size = t[322][0]
    crop = bytearray(W * H * 4)
    for row in range(Y0 // size, (Y0 + H - 1) // size + 1):
        for col in range(X0 // size, (X0 + W - 1) // size + 1):
            n = row * 4 + col
            offset = t[324][n]
            block = decode(cog[offset:offset + t[325][n]], size)
            left, top = col * size, row * size
            lo, hi = max(X0, left), min(X0 + W, left + size)
            for y in range(max(Y0, top), min(Y0 + H, top + size)):
                src = block[y - top][lo - left:hi - left]
                struct.pack_into(f"<{hi-lo}f", crop, 4*((y - Y0)*W + lo - X0), *src)
            del block
    RAW.mkdir(exist_ok=True, parents=True)
    CACHE.write_bytes(zlib.compress(crop, 9))


def grid(region, data, resolution):
    west, east, south, north, cols, rows = region
    heights = []
    for j in range(rows):
        v = (19 - north + (north - south) * j / (rows - 1)) * 3600 - Y0
        y = floor(v)
        fy = v - y
        for i in range(cols):
            u = (west - 109 + (east - west) * i / (cols - 1)) * 3600 - X0
            x = floor(u)
            fx = u - x
            check(0 <= x < W - 1 and 0 <= y < H - 1, "Outside source grid")
            k = y * W + x
            a, b = struct.unpack_from("<2f", data, k * 4)
            c, d = struct.unpack_from("<2f", data, (k + W) * 4)
            # Sea is 0 in this COG. Keep the coastline flat in the viewer.
            h = (a + (b - a)*fx) * (1 - fy) + (c + (d - c)*fx) * fy
            check(isfinite(h) and -20 < h < 2500, "Invalid height in Nanshan crop")
            heights.append(max(0, round(h)))
    obj = dict(west=west, east=east, south=south, north=north,
               cols=cols, rows=rows, source="Copernicus DEM GLO-30",
               resolution=resolution, attribution=NOTICE, heights=heights)
    print(cols, "x", rows, "min", min(heights), "max", max(heights), "metres")
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def build():
    parser = argparse.ArgumentParser(description=__doc__)
    src = parser.add_mutually_exclusive_group()
    src.add_argument("--source", type=Path, help="Import an existing N18E109 COG")
    src.add_argument("--fetch", action="store_true", help="Download N18E109 from AWS")
    options = parser.parse_args()
    if options.fetch:
        with urlopen(URL, timeout=300) as response:
            extract(response.read(33614549))
    elif options.source:
        extract(options.source.read_bytes())
    data = zlib.decompress(CACHE.read_bytes())
    check(len(data) == W * H * 4, "Invalid crop size")
    js = "window.TERRAIN=" + grid(MAIN, data, 30) + ";\n"
    js += "window.OUTER=" + grid(OUTER, data, 120) + ";\n"
    (ASSETS / "terrain.js").write_bytes(js.encode("utf-8"))


if __name__ == "__main__":
    build()
