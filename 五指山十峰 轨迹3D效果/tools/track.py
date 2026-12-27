"""Check the two 2bulu exports and build the offline track and photo data.

Run with Python 3.9+ from any directory. Uses only the standard library.
"""

import json
from datetime import datetime
from math import asin, cos, isfinite, radians, sin, sqrt
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
EXPORT = ROOT / "original" / "重装露营五指山十峰穿越"
ASSETS = ROOT / "assets"
EARTH_RADIUS_M = 6_371_008.8


def check(ok, message):
    if not ok:
        raise ValueError(message)


def field(node, name):
    value = node.findtext("{*}" + name)
    check(value is not None, f"Missing {name}")
    return value.strip()


def timestamp(text):
    when = datetime.fromisoformat(text.strip().replace("Z", "+00:00"))
    check(when.tzinfo is not None, f"Missing time zone for {text}")
    return int(when.timestamp())


def distance(a, b):
    """Great-circle distance with a mean Earth radius, ignoring elevation."""
    lon1, lat1, lon2, lat2 = map(radians, (a[0], a[1], b[0], b[1]))
    h = sin((lat2 - lat1) / 2) ** 2
    h += cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_M * asin(sqrt(min(h, 1.0)))


def gpx_record(node):
    return [float(node.get("lon")), float(node.get("lat")),
            float(field(node, "ele")), timestamp(field(node, "time"))]


def kml_fields(node):
    return {x.get("name"): field(x, "value")
            for x in node.findall("{*}ExtendedData/{*}Data")}


def read_meta(gpx, kml):
    gpx_data = gpx.find("{*}extensions")
    kml_data = kml_fields(kml.find("{*}Document"))

    def get(key):
        value = field(gpx_data, key)
        check(value == kml_data.get(key), f"Export mismatch in {key}")
        return value

    data = dict(
        distance=float(get("Distance")),
        gain=round(float(get("ElevationGain")), 2),
        loss=round(float(get("ElevationLoss")), 2),
        duration=int(get("TimeUsed")) / 1000,
        pause=int(get("PauseTime")) / 1000,
        start=get("PosStartName"),
        end=get("PosEndName"),
        begin=int(get("BeginTime")) // 1000,
        finish=int(get("EndTime")) // 1000,
    )
    check(data["finish"] - data["begin"] == data["duration"], "Duration mismatch")
    return data


def read_points(gpx, kml):
    segments = gpx.findall(".//{*}trkseg")
    tracks = kml.findall(".//{*}Track")
    check(len(segments) == len(tracks) == 1, "Expected a single track segment")
    samples = segments[0].findall("{*}trkpt")
    coordinates = tracks[0].findall("{*}coord")
    times = tracks[0].findall("{*}when")
    check(len(samples) == len(coordinates) == len(times) > 1, "Unequal point counts")
    points, gaps = [], []
    length = 0.0
    for i, (node, coord, when) in enumerate(zip(samples, coordinates, times)):
        record = gpx_record(node)
        other = [*map(float, coord.text.split()), timestamp(when.text)]
        check(record == other, f"GPX/KMZ track difference at index {i}")
        check(all(map(isfinite, record)) and abs(record[0]) <= 180
              and abs(record[1]) <= 90, f"Invalid coordinate at index {i}")
        if points:
            check(record[3] >= points[-1][3], f"Time goes backwards at index {i}")
            step = distance(points[-1], record)
            if step > 100:
                gaps.append(i - 1)
            length += step
        # Preserve repeated positions and times. They are part of the recording.
        points.append([*record, round(length, 3)])
    return points, gaps


def read_photos(gpx, kml, archive, points):
    placemarks = kml.findall(".//{*}Placemark[@id='realPoint']")
    by_id = {kml_fields(p)["FileId"]: p for p in placemarks}
    waypoints = sorted(gpx.findall("{*}wpt"), key=lambda w: timestamp(field(w, "time")))
    members = [n for n in archive.namelist() if n.lower().endswith(".jpg")]
    check(len(waypoints) == len(by_id) == len(placemarks) == len(members) > 0,
          "Photo count or waypoint count mismatch")
    photos, files = [], {}
    for number, node in enumerate(waypoints, 1):
        ext = node.find("{*}extensions")
        file_id = field(ext, "FileId")
        check(re.fullmatch(r"[0-9]+", file_id), f"Invalid file ID {file_id}")
        mark = by_id.pop(file_id)
        info = kml_fields(mark)
        member = f"files/{file_id}.jpg"
        check(info["FileName"] == f"{file_id}.jpg" and member in members
              and f'src="{member}"' in field(mark, "description"),
              f"KMZ photo reference mismatch for {file_id}")
        record = gpx_record(node)
        coord = field(mark.find("{*}Point"), "coordinates")
        when = field(mark.find("{*}TimeStamp"), "when")
        name = field(node, "name")
        check(record == [*map(float, coord.split(",")), timestamp(when)]
              and field(mark, "name") == name and field(ext, "Time") == info["Time"],
              f"GPX/KMZ waypoint difference for {file_id}")
        # GPX FileSize describes a different representation. Take the actual
        # archive member unchanged. ZipFile.read also verifies its CRC.
        image = archive.read(member)
        check(image.startswith(b"\xff\xd8") and image.endswith(b"\xff\xd9"),
              f"Invalid JPEG marker in {member}")
        # For repeated coordinates select the occurrence closest in time.
        nearest = min(range(len(points)),
                      key=lambda i: (distance(record, points[i]),
                                     abs(record[3] - points[i][3])))
        src = f"assets/photos/{number:02d}.jpg"
        files[src] = image
        photos.append(dict(lon=record[0], lat=record[1], ele=record[2],
                           time=record[3], index=nearest, name=name, src=src, thumb=src))
    return photos, files


def main():
    gpx = ET.parse(EXPORT.with_suffix(".gpx")).getroot()
    with ZipFile(EXPORT.with_suffix(".kmz")) as archive:
        kml = ET.fromstring(archive.read("doc.kml"))
        meta = read_meta(gpx, kml)
        points, gaps = read_points(gpx, kml)
        photos, files = read_photos(gpx, kml, archive, points)
    data = dict(points=points, photos=photos, meta=meta, gaps=gaps)
    payload = json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    (ASSETS / "photos").mkdir(parents=True, exist_ok=True)
    for src, image in files.items():
        (ROOT / src).write_bytes(image)
    (ASSETS / "track.js").write_text("window.TRACK=" + payload + ";\n", encoding="utf-8")
    print(f"Verified {len(points)} samples, {len(photos)} images, "
          f"{points[-1][4]:.3f} m horizontal, {len(gaps)} gaps over 100 m.")


if __name__ == "__main__":
    main()
