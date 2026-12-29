"""Build the offline track, JPEGs and video from the supplied 2bulu KMZ.

Run with Python 3.9+, Pillow and FFmpeg. No external requests are made.
"""
import io
import json
import re
import subprocess
from datetime import datetime
from math import asin, cos, isfinite, radians, sin, sqrt
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
EARTH_RADIUS_M = 6_371_008.8


def check(ok, message):
    if not ok:
        raise ValueError(message)


def field(node, name):
    value = node.findtext("{*}" + name)
    check(value is not None, f"Missing {name}")
    return value.strip()


def props(node):
    return {x.get("name"): field(x, "value")
            for x in node.findall("{*}ExtendedData/{*}Data")}


def timestamp(text):
    when = datetime.fromisoformat(text.strip().replace("Z", "+00:00"))
    check(when.tzinfo is not None, f"Missing time zone for {text}")
    return int(when.timestamp())


def distance(a, b):
    lon1, lat1, lon2, lat2 = map(radians, (a[0], a[1], b[0], b[1]))
    h = sin((lat2 - lat1) / 2) ** 2
    h += cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_M * asin(sqrt(min(h, 1.0)))


def marker(node):
    coords = field(node.find("{*}Point"), "coordinates")
    when = field(node.find("{*}TimeStamp"), "when")
    return [*map(float, coords.split(",")), timestamp(when)]


def read_track(doc):
    raw = props(doc)
    meta = dict(distance=float(raw["Distance"]),
                gain=round(float(raw["ElevationGain"]), 2),
                loss=round(float(raw["ElevationLoss"]), 2),
                duration=int(raw["TimeUsed"]) / 1000,
                pause=int(raw["PauseTime"]) / 1000,
                start=raw["PosStartName"], end=raw["PosEndName"],
                begin=int(raw["BeginTime"]) // 1000, finish=int(raw["EndTime"]) // 1000)
    # The export's start/end interval is one second longer than TimeUsed.
    check(abs(meta["finish"] - meta["begin"] - meta["duration"]) <= 1,
          "Unexpected timer difference")
    tracks = doc.findall(".//{*}Track")
    check(len(tracks) == 1, "Expected one gx:Track")
    coords = tracks[0].findall("{*}coord")
    times = tracks[0].findall("{*}when")
    check(len(coords) == len(times) > 1, "Track coordinates and times differ in count")
    points, gaps = [], []
    length = 0.0
    for i, (coord, when) in enumerate(zip(coords, times)):
        lon, lat, ele = map(float, coord.text.split())
        point = [lon, lat, ele, timestamp(when.text)]
        check(all(map(isfinite, point)) and abs(lon) <= 180 and abs(lat) <= 90,
              f"Invalid coordinate at index {i}")
        if points:
            check(point[3] >= points[-1][3], f"Time goes backwards at index {i}")
            step = distance(points[-1], point)
            if step > 100:
                gaps.append(i - 1)
            length += step
        points.append([*point, round(length, 3)])
    for name, point in (("startPoint", points[0]), ("endPoint", points[-1])):
        mark = doc.find(f".//{{*}}Placemark[@id='{name}']")
        check(marker(mark) == point[:4], f"Incorrect {name}")
    check(meta["begin"] <= points[0][3] <= points[-1][3] <= meta["finish"],
          "Track outside recording interval")
    return points, gaps, meta


def video(raw, path):
    """Keep the field audio and use H.264 for offline browser playback."""
    base = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", "pipe:0"]
    opts = ["-map_metadata", "-1", "-vf", "scale=720:1280:flags=lanczos",
            "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart"]
    for encoder in ("libx264", "h264_nvenc"):
        cmd = base + opts + ["-c:v", encoder, "-b:v", "3000k", str(path)]
        result = subprocess.run(cmd, input=raw, stderr=subprocess.PIPE)
        if result.returncode == 0:
            break
    else:
        # The supplied original is also browser-compatible H.264 with AAC.
        path.write_bytes(raw)
    poster = subprocess.run(base + ["-ss", "1", "-frames:v", "1", "-f", "image2pipe",
                                    "-vcodec", "png", "-"], input=raw, check=True,
                            stdout=subprocess.PIPE)
    return poster.stdout


def read_media(doc, archive, points):
    marks = sorted(doc.findall(".//{*}Placemark[@id='realPoint']"),
                   key=lambda p: int(props(p)["Time"]))
    members = {n for n in archive.namelist() if n.startswith("files/")}
    check(len(marks) == len(members) > 0, "File count mismatch")
    photos = []
    for number, mark in enumerate(marks, 1):
        info = props(mark)
        filename = info["FileName"]
        member = f"files/{filename}"
        check(re.fullmatch(r"[0-9]+\.(jpg|mp4)", filename)
              and Path(filename).stem == info["FileId"] and member in members
              and f'src="{member}"' in field(mark, "description"),
              f"Incorrect media reference at marker {number}")
        members.remove(member)
        record = marker(mark)
        check(int(info["Time"]) // 1000 == record[3], f"Time mismatch at marker {number}")
        # Prefer the same pass of the loop or switchback. Reject a match if
        # either offset is implausible instead of choosing a different pass.
        index = min(range(len(points)), key=lambda i: (abs(points[i][3] - record[3]),
                                                       distance(points[i], record)))
        check(abs(points[index][3] - record[3]) <= 90 and distance(points[index], record) <= 15,
              f"Review marker {number} before linking it to the route")
        stem = f"assets/photos/{number:02d}"
        item = dict(lon=record[0], lat=record[1], ele=record[2], time=record[3],
                    index=index, name=field(mark, "name"),
                    src=stem + ".jpg", thumb=stem + "-thumb.jpg")
        raw = archive.read(member)
        if filename.endswith(".mp4"):
            item["video"] = stem + ".mp4"
            raw = video(raw, ROOT / item["video"])
        with Image.open(io.BytesIO(raw)) as source:
            picture = ImageOps.exif_transpose(source).convert("RGB")
            picture.info.clear()
            for key, size, quality in (("src", 1600, 84), ("thumb", 384, 74)):
                picture.thumbnail((size, size), Image.Resampling.LANCZOS)
                picture.save(ROOT / item[key], quality=quality, optimize=True)
        photos.append(item)
    return photos


def main():
    files = list((ROOT / "original").glob("*.kmz"))
    check(len(files) == 1, "Expected exactly one KMZ in original/")
    (ASSETS / "photos").mkdir(exist_ok=True, parents=True)
    with ZipFile(files[0]) as archive:
        doc = ET.fromstring(archive.read("doc.kml")).find("{*}Document")
        points, gaps, meta = read_track(doc)
        photos = read_media(doc, archive, points)
    data = dict(points=points, photos=photos, meta=meta, gaps=gaps)
    payload = json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    (ASSETS / "track.js").write_text("window.TRACK=" + payload + ";\n", encoding="utf-8")
    print(f"Verified {len(points)} samples, {len(photos)} media markers, "
          f"{points[-1][4]:.3f} m horizontal, {len(gaps)} gaps over 100 m.")


if __name__ == "__main__":
    main()
