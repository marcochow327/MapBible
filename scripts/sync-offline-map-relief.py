#!/usr/bin/env python3
"""Build a compact, Web-Mercator regional terrain image from Natural Earth relief."""

from __future__ import annotations

import argparse
import json
import math
import shutil
import tempfile
import urllib.request
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw


SOURCE_URL = "https://naturalearth.s3.amazonaws.com/50m_raster/HYP_50M_SR.zip"
SOURCE_MEMBER = "HYP_50M_SR.tif"
OUTPUT_PATH = Path(__file__).resolve().parents[1] / "public" / "data" / "natural-earth-50m-biblical-relief.webp"
COUNTRIES_PATH = Path(__file__).resolve().parents[1] / "public" / "data" / "natural-earth-50m-countries.geojson"
BOUNDS = (-15.0, 5.0, 65.0, 52.0)
WEB_MERCATOR_RADIUS = 6_378_137.0
SOURCE_IMAGE_WIDTH = 10_800
SOURCE_IMAGE_HEIGHT = 5_400


def mercator_y(latitude: float) -> float:
    latitude = max(-85.05112878, min(85.05112878, latitude))
    latitude_radians = math.radians(latitude)
    return -WEB_MERCATOR_RADIUS * math.log(math.tan(math.pi / 4 + latitude_radians / 2))


def latitude_at_mercator_y(y: float) -> float:
    return math.degrees(2 * math.atan(math.exp(-y / WEB_MERCATOR_RADIUS)) - math.pi / 2)


def make_web_mercator_image(source: Image.Image) -> Image.Image:
    west, south, east, north = BOUNDS
    left_y = mercator_y(north)
    right_y = mercator_y(south)
    meters_per_source_pixel = 2 * math.pi * WEB_MERCATOR_RADIUS / SOURCE_IMAGE_WIDTH
    output_width = round((east - west) / 360 * SOURCE_IMAGE_WIDTH)
    output_height = round((right_y - left_y) / meters_per_source_pixel)

    source_left = (west + 180) / 360 * source.width - 0.5
    source_right = (east + 180) / 360 * source.width - 0.5
    mesh = []
    strip_height = 16
    for top in range(0, output_height, strip_height):
        bottom = min(top + strip_height, output_height)
        latitude_top = latitude_at_mercator_y(left_y + (right_y - left_y) * top / output_height)
        latitude_bottom = latitude_at_mercator_y(left_y + (right_y - left_y) * bottom / output_height)
        source_top = (90 - latitude_top) / 180 * source.height - 0.5
        source_bottom = (90 - latitude_bottom) / 180 * source.height - 0.5
        mesh.append((
            (0, top, output_width, bottom),
            (
                source_left, source_top,
                source_left, source_bottom,
                source_right, source_bottom,
                source_right, source_top,
            ),
        ))

    return source.transform(
        (output_width, output_height),
        Image.Transform.MESH,
        mesh,
        resample=Image.Resampling.BICUBIC,
    )


def make_land_mask(size: tuple[int, int]) -> Image.Image:
    west, south, east, north = BOUNDS
    top_y = mercator_y(north)
    bottom_y = mercator_y(south)
    width, height = size
    mask = Image.new("L", size, 0)
    draw = ImageDraw.Draw(mask)

    def project_ring(ring: list[list[float]]) -> list[tuple[float, float]]:
        return [
            (
                (longitude - west) / (east - west) * width,
                (mercator_y(latitude) - top_y) / (bottom_y - top_y) * height,
            )
            for longitude, latitude, *_ in ring
        ]

    with COUNTRIES_PATH.open(encoding="utf-8") as geojson_file:
        countries = json.load(geojson_file)

    for feature in countries["features"]:
        geometry = feature.get("geometry") or {}
        if geometry.get("type") == "Polygon":
            polygons = [geometry["coordinates"]]
        elif geometry.get("type") == "MultiPolygon":
            polygons = geometry["coordinates"]
        else:
            continue

        for polygon in polygons:
            draw.polygon(project_ring(polygon[0]), fill=255)
            for hole in polygon[1:]:
                draw.polygon(project_ring(hole), fill=0)

    return mask


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "source_archive",
        nargs="?",
        type=Path,
        help="optional local Natural Earth ZIP archive (downloads the official archive when omitted)",
    )
    args = parser.parse_args()

    with tempfile.TemporaryDirectory(prefix="mapbible-relief-") as temp_dir:
        if args.source_archive:
            archive_path = args.source_archive.resolve()
        else:
            archive_path = Path(temp_dir) / "natural-earth-relief.zip"
            with urllib.request.urlopen(SOURCE_URL, timeout=180) as response, archive_path.open("wb") as archive_file:
                shutil.copyfileobj(response, archive_file)

        with zipfile.ZipFile(archive_path) as archive:
            source_path = Path(temp_dir) / SOURCE_MEMBER
            with archive.open(SOURCE_MEMBER) as source_file, source_path.open("wb") as output_file:
                shutil.copyfileobj(source_file, output_file)

        with Image.open(source_path) as source:
            if source.size != (SOURCE_IMAGE_WIDTH, SOURCE_IMAGE_HEIGHT):
                raise ValueError(f"Unexpected Natural Earth raster dimensions: {source.size}")
            regional_relief = make_web_mercator_image(source.convert("RGB")).convert("RGBA")
            regional_relief.putalpha(make_land_mask(regional_relief.size))

        OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
        regional_relief.save(OUTPUT_PATH, "WEBP", quality=88, method=6)

    print(f"Wrote {OUTPUT_PATH} ({OUTPUT_PATH.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
