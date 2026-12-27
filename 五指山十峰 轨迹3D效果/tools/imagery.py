"""Extract a WGS84 texture from the 2026-01-11 Sentinel-2C true-colour COG.

Run offline with Python 3.10+ to repack the local JPEG. With --fetch,
install numpy, pillow, pyproj. Only the six required compressed blocks
of the public TCI are requested, never GPS track data.
"""
import argparse
import base64
import io
import json
import time
import urllib.request
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUTPUT = Path(__file__).resolve().parents[1] / "assets"
WEST, EAST, SOUTH, NORTH = 109.610, 109.826, 18.840, 18.971
WIDTH, HEIGHT = 2280, 1450
PRODUCT = "S2C_49QCA_20260111_0_L2A"
URL = ("https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
       f"sentinel-s2-l2a-cogs/49/Q/CA/2026/1/{PRODUCT}/TCI.tif")
SOURCE = "Contains modified Copernicus Sentinel data 2026"


def read_range(offset, length, cache):
    """Check the range. A transparent proxy may return an entire TIFF."""
    if cache and cache.exists() and cache.stat().st_size == length:
        return cache.read_bytes()
    end = offset + length - 1
    req = urllib.request.Request(URL, headers={"Range": f"bytes={offset}-{end}"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=120) as response:
                span = response.headers.get("Content-Range", "")
                if not span.startswith(f"bytes {offset}-{end}/"):
                    raise OSError(f"Incorrect range for {offset}: {span}")
                block = response.read(length)
                if len(block) != length:
                    raise OSError(f"Incomplete range at {offset}")
            if cache:
                cache.write_bytes(block)
            return block
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def scene(cache):
    import numpy as np
    from PIL import TiffImagePlugin

    # The selected product uses 1024x1024 RGB blocks with horizontal
    # differencing and Deflate. Only columns 5–7 of rows 0–1 intersect us.
    header = io.BytesIO(read_range(0, 32768, cache and cache / "wzs_im_header"))
    tags = TiffImagePlugin.ImageFileDirectory_v2(header.read(8))
    header.seek(8)
    tags.load(header)
    expected = {
        256: 10980, 257: 10980, 258: (8, 8, 8), 259: 8, 262: 2,
        277: 3, 284: 1, 317: 2, 322: 1024, 323: 1024,
        33550: (10, 10, 0), 33922: (0, 0, 0, 300000, 2100000, 0)
    }
    if any(tags.get(key) != value for key, value in expected.items()) or 32649 not in tags[34735]:
        raise ValueError("The source GeoTIFF layout or CRS changed.")

    def tile(index):
        path = cache and cache / f"wzs_im_tile_{index}"
        block = read_range(tags[324][index], tags[325][index], path)
        src = np.frombuffer(zlib.decompress(block), dtype=np.uint8).reshape(1024, 1024, 3)
        return src.cumsum(axis=1, dtype=np.uint8)

    with ThreadPoolExecutor(max_workers=3) as pool:
        tiles = list(pool.map(tile, (5, 6, 7, 16, 17, 18)))
    return np.vstack([np.hstack(tiles[:3]), np.hstack(tiles[3:])])


def reproject(source):
    import numpy as np
    from pyproj import Transformer

    # Evaluate the UTM coordinate at each WGS84 target pixel centre. Keep
    # memory bounded by reprojecting a strip of rows at a time.
    grid = Transformer.from_crs("EPSG:4326", "EPSG:32649", always_xy=True)
    lon = WEST + (np.arange(WIDTH) + 0.5) * (EAST - WEST) / WIDTH
    lat = NORTH - (np.arange(HEIGHT) + 0.5) * (NORTH - SOUTH) / HEIGHT
    image = np.empty((HEIGHT, WIDTH, 3), dtype=np.uint8)
    for row in range(0, HEIGHT, 64):
        x, y = grid.transform(*np.meshgrid(lon, lat[row:row + 64]))
        px = (x - 300000) / 10 - 5 * 1024 - 0.5
        py = (2100000 - y) / 10 - 0.5
        if (px.min() < 0 or py.min() < 0 or px.max() >= source.shape[1] - 1
                or py.max() >= source.shape[0] - 1):
            raise ValueError("Map exceeds the fetched image blocks.")
        i = px.astype(np.int32)
        j = py.astype(np.int32)
        dx = (px - i)[..., None]
        dy = (py - j)[..., None]
        top = (1 - dx) * source[j, i] + dx * source[j, i + 1]
        bottom = (1 - dx) * source[j + 1, i] + dx * source[j + 1, i + 1]
        image[row:row + 64] = np.rint((1 - dy) * top + dy * bottom)
    if np.any(np.all(image == 0, axis=2)):
        raise ValueError("Map bounds contain missing imagery.")
    return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="Rebuild the JPEG from the public image.")
    parser.add_argument("--cache", type=Path, help="Optional scratch directory for the source blocks.")
    options = parser.parse_args()
    jpg = OUTPUT / "satellite.jpg"
    if options.fetch:
        from PIL import Image
        if options.cache:
            options.cache.mkdir(exist_ok=True, parents=True)
        image = reproject(scene(options.cache))
        OUTPUT.mkdir(exist_ok=True)
        Image.fromarray(image).save(jpg, quality=95, subsampling=0, optimize=True)
    if not jpg.exists():
        parser.error("Missing satellite.jpg. Use --fetch to rebuild it.")
    data = dict(west=WEST, east=EAST, south=SOUTH, north=NORTH, source=SOURCE,
                product=PRODUCT, date="2026-01-11", resolution=10,
                url="data:image/jpeg;base64," + base64.b64encode(jpg.read_bytes()).decode("ascii"))
    script = "window.SATELLITE=" + json.dumps(data, separators=(",", ":")) + ";\n"
    (OUTPUT / "satellite.js").write_text(script, encoding="utf-8")
    print(PRODUCT, WIDTH, HEIGHT, jpg.stat().st_size)


if __name__ == "__main__":
    main()
