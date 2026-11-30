#!/usr/bin/env python3
"""Build a local OSM cache around listing coordinates from a Geofabrik shapefile zip.

Reads only the free Geofabrik layers the site already uses (roads, fuel, POIs,
industrial landuse, towns). Output is estimated OpenStreetMap data, not traffic counts.
"""
from __future__ import annotations

import json
import sys
import zipfile
from pathlib import Path

import shapefile

ROAD_FCLASS = {
    "motorway", "motorway_link", "trunk", "trunk_link",
    "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link",
}
POI_GROUPS = {
    "fuel": {"fuel"},
    "ev": {"charging_station"},
    "mall": {"mall", "department_store", "wholesale"},
    "supermarket": {"supermarket"},
    "convenience": {"convenience"},
    "hospital": {"hospital"},
    "school": {"school", "university", "college"},
    "restaurant": {"restaurant", "fast_food", "cafe"},
    "attraction": {"attraction", "theme_park", "zoo", "museum", "monument", "viewpoint"},
    "hotel": {"hotel", "motel", "guest_house"},
}
LAYER_FILES = {
    "pois": "gis_osm_pois_free_1",
    "pois_a": "gis_osm_pois_a_free_1",
    "traffic": "gis_osm_traffic_free_1",
    "traffic_a": "gis_osm_traffic_a_free_1",
    "landuse": "gis_osm_landuse_a_free_1",
    "places": "gis_osm_places_free_1",
    "roads": "gis_osm_roads_free_1",
}
CELL = 0.08
MARGIN = 0.13  # ~14 km, covers the 10–12 km enrichment radii


def log(msg: str) -> None:
    print(msg, flush=True)


def hot_cells(points):
    cells = set()
    for lat, lon in points:
        r0 = int((lat - MARGIN) / CELL)
        r1 = int((lat + MARGIN) / CELL)
        c0 = int((lon - MARGIN) / CELL)
        c1 = int((lon + MARGIN) / CELL)
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1):
                cells.add((r, c))
    return cells


def bbox_hits(min_lat, max_lat, min_lon, max_lon, cells) -> bool:
    r0 = int(min_lat / CELL)
    r1 = int(max_lat / CELL)
    c0 = int(min_lon / CELL)
    c1 = int(max_lon / CELL)
    span = (r1 - r0 + 1) * (c1 - c0 + 1)
    if span > 800:
        # A very long way: test whether any hot cell sits inside the bbox.
        for r, c in cells:
            lat = (r + 0.5) * CELL
            lon = (c + 0.5) * CELL
            if min_lat <= lat <= max_lat and min_lon <= lon <= max_lon:
                return True
        return False
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1):
            if (r, c) in cells:
                return True
    return False


def point_hits(lat, lon, cells) -> bool:
    return (int(lat / CELL), int(lon / CELL)) in cells


def unzip_needed(zip_path: Path, dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    wanted = set()
    for stem in LAYER_FILES.values():
        for ext in (".shp", ".shx", ".dbf", ".cpg", ".prj"):
            wanted.add(stem + ext)
    with zipfile.ZipFile(zip_path) as zf:
        for info in zf.infolist():
            name = Path(info.filename).name
            if name not in wanted:
                continue
            target = dest / name
            if target.exists() and target.stat().st_size == info.file_size:
                continue
            log(f"extract {name} ({info.file_size:,} bytes)")
            with zf.open(info) as src, target.open("wb") as out:
                while True:
                    chunk = src.read(1024 * 1024)
                    if not chunk:
                        break
                    out.write(chunk)


def field_map(reader):
    return {f[0].lower(): i for i, f in enumerate(reader.fields[1:])}


def add_point(layers, key, lat, lon, name, fclass):
    layers[key].append({
        "lat": round(float(lat), 5),
        "lon": round(float(lon), 5),
        "name": (name or fclass or "")[:80] or None,
    })


def iter_records(reader):
    """Skip the occasional empty Geofabrik polygon that pyshp refuses to decode."""
    total = len(reader)
    for i in range(total):
        try:
            shape = reader.shape(i)
            rec = reader.record(i)
        except Exception:
            continue
        yield shape, rec


def scan_points(path: Path, cells, layers, groups, area=False):
    if not path.exists():
        log(f"missing {path.name}")
        return 0
    reader = shapefile.Reader(str(path), encoding="utf-8")
    fmap = field_map(reader)
    i_name, i_class = fmap.get("name"), fmap.get("fclass")
    kept = 0
    for shape, rec in iter_records(reader):
        if not shape.points:
            continue
        fclass = (rec[i_class] if i_class is not None else "") or ""
        key = None
        for group, names in groups.items():
            if fclass in names:
                key = group
                break
        if not key:
            continue
        if area:
            lons = [p[0] for p in shape.points]
            lats = [p[1] for p in shape.points]
            lon, lat = sum(lons) / len(lons), sum(lats) / len(lats)
        else:
            lon, lat = shape.points[0]
        if not point_hits(lat, lon, cells):
            continue
        name = rec[i_name] if i_name is not None else ""
        add_point(layers, key, lat, lon, name, fclass)
        kept += 1
    log(f"{path.name}: kept {kept}")
    return kept


def main():
    if len(sys.argv) != 4:
        print("usage: extract-osm-near.py <shp.zip> <points.json> <out.json>", file=sys.stderr)
        sys.exit(2)
    zip_path, points_path, out_path = map(Path, sys.argv[1:])
    points = [(p["lat"], p["lon"]) for p in json.loads(points_path.read_text()) if p.get("lat") is not None]
    cells = hot_cells(points)
    log(f"{len(points)} points, {len(cells)} hot cells")
    dest = zip_path.parent / "shp"
    unzip_needed(zip_path, dest)
    layers = {k: [] for k in (
        "fuel", "ev", "mall", "supermarket", "convenience", "hospital", "school",
        "restaurant", "attraction", "hotel", "industrial", "town", "roads",
    )}
    scan_points(dest / "gis_osm_pois_free_1.shp", cells, layers, POI_GROUPS, area=False)
    scan_points(dest / "gis_osm_pois_a_free_1.shp", cells, layers, POI_GROUPS, area=True)
    scan_points(dest / "gis_osm_traffic_free_1.shp", cells, layers, {"fuel": {"fuel"}}, area=False)
    scan_points(dest / "gis_osm_traffic_a_free_1.shp", cells, layers, {"fuel": {"fuel"}}, area=True)
    scan_points(dest / "gis_osm_landuse_a_free_1.shp", cells, layers, {"industrial": {"industrial"}}, area=True)
    scan_points(dest / "gis_osm_places_free_1.shp", cells, layers, {"town": {"city", "town"}}, area=False)

    roads_path = dest / "gis_osm_roads_free_1.shp"
    reader = shapefile.Reader(str(roads_path), encoding="utf-8")
    fmap = field_map(reader)
    i_name, i_class, i_ref = fmap.get("name"), fmap.get("fclass"), fmap.get("ref")
    kept = scanned = 0
    for shape, rec in iter_records(reader):
        scanned += 1
        if scanned % 400000 == 0:
            log(f"roads scanned {scanned:,} kept {kept:,}")
        fclass = (rec[i_class] if i_class is not None else "") or ""
        if fclass not in ROAD_FCLASS or len(shape.points) < 2:
            continue
        lats = [p[1] for p in shape.points]
        lons = [p[0] for p in shape.points]
        if not bbox_hits(min(lats), max(lats), min(lons), max(lons), cells):
            continue
        layers["roads"].append({
            "name": (rec[i_name] if i_name is not None else None) or None,
            "ref": (rec[i_ref] if i_ref is not None else None) or None,
            "highway": fclass,
            "lanes": None,
            "min_lat": min(lats),
            "max_lat": max(lats),
            "min_lon": min(lons),
            "max_lon": max(lons),
            "coords": [[round(p[1], 5), round(p[0], 5)] for p in shape.points],
        })
        kept += 1
    log(f"roads scanned {scanned:,} kept {kept:,}")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(layers, ensure_ascii=False), encoding="utf-8")
    log(f"wrote {out_path} ({out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
