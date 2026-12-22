"""Ranking and geometry helpers.

Ratings are review-weighted with a Bayesian average, so a 5.0 from three
reviews does not outrank a 4.6 from two thousand.
"""

import math
import re

from app.clients.models import Place

# Prior: an unproven place is assumed to be about this good...
PRIOR_RATING = 3.8
# ...until it has roughly this many reviews.
PRIOR_WEIGHT = 40
# Below this many reviews the reason text says so.
THIN_REVIEWS = 30
# Around a single place, each km away costs this much review-weighted score:
# enough to break near ties, too little to bury a clearly better place.
DISTANCE_PENALTY_PER_KM = 0.04

_LAT_LNG = re.compile(r"^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$")


def parse_lat_lng(text: str) -> tuple[float, float] | None:
    match = _LAT_LNG.match(text)
    if not match:
        return None
    lat, lng = float(match.group(1)), float(match.group(2))
    if -90 <= lat <= 90 and -180 <= lng <= 180:
        return lat, lng
    return None


def review_weighted(rating: float, count: int | None) -> float:
    votes = max(count or 0, 0)
    return (votes * rating + PRIOR_WEIGHT * PRIOR_RATING) / (votes + PRIOR_WEIGHT)


def nearby_score(rating: float, count: int | None, distance_km: float) -> float:
    return review_weighted(rating, count) - DISTANCE_PENALTY_PER_KM * distance_km


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def decode_polyline(encoded: str) -> list[tuple[float, float]]:
    points: list[tuple[float, float]] = []
    index = lat = lng = 0
    while index < len(encoded):
        for which in (0, 1):
            result = shift = 0
            while True:
                byte = ord(encoded[index]) - 63
                index += 1
                result |= (byte & 0x1F) << shift
                shift += 5
                if byte < 0x20:
                    break
            delta = ~(result >> 1) if result & 1 else result >> 1
            if which == 0:
                lat += delta
            else:
                lng += delta
        points.append((lat / 1e5, lng / 1e5))
    return points


def along_route_km(path: list[tuple[float, float]], lat: float, lng: float) -> float | None:
    """Distance from the route's origin to the point on the route nearest the place."""
    if not path:
        return None
    best_offset, best_gap, travelled = 0.0, math.inf, 0.0
    for (alat, alng), (blat, blng) in zip(path, path[1:] + [path[-1]], strict=True):
        seg = haversine_km(alat, alng, blat, blng)
        # Project onto the segment in a local flat approximation.
        kx = math.cos(math.radians(alat))
        dx, dy = (blng - alng) * kx, blat - alat
        px, py = (lng - alng) * kx, lat - alat
        length2 = dx * dx + dy * dy
        t = 0.0 if length2 == 0 else max(0.0, min(1.0, (px * dx + py * dy) / length2))
        qlat, qlng = alat + t * (blat - alat), alng + t * (blng - alng)
        gap = haversine_km(lat, lng, qlat, qlng)
        if gap < best_gap:
            best_gap, best_offset = gap, travelled + t * seg
        travelled += seg
    return best_offset


def reason(place: Place, along_km: float | None = None, distance_km: float | None = None) -> str:
    rating = place.rating or 0.0
    count = place.user_rating_count or 0
    if count < THIN_REVIEWS:
        text = f"{rating:.1f} from only {count:,} reviews, so ranked with caution"
    else:
        text = f"{rating:.1f} from {count:,} reviews"
    if along_km is not None:
        if along_km < 1:
            text += ", at the start of the drive"
        else:
            text += f", {along_km:.0f} km into the drive"
    if distance_km is not None:
        text += ", right here" if distance_km < 0.1 else f", {distance_km:.1f} km away"
    return text
