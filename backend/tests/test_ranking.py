import pytest

from app.clients.models import Place
from app.ranking import (
    along_route_km,
    decode_polyline,
    haversine_km,
    parse_lat_lng,
    reason,
    review_weighted,
)


def place(rating, count, lat=0.0, lng=0.0):
    return Place(
        id="p", name="Example", rating=rating, user_rating_count=count, latitude=lat, longitude=lng
    )


def test_few_reviews_do_not_beat_many_good_ones():
    assert review_weighted(4.6, 2000) > review_weighted(5.0, 3)


def test_more_reviews_raise_confidence_at_equal_rating():
    assert review_weighted(4.5, 1500) > review_weighted(4.5, 20)


def test_missing_counts_fall_back_to_prior():
    assert review_weighted(4.8, None) == pytest.approx(review_weighted(4.8, 0))


def test_decode_polyline_reference_example():
    assert decode_polyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@") == [
        (38.5, -120.2),
        (40.7, -120.95),
        (43.252, -126.453),
    ]


def test_haversine_one_degree_latitude():
    assert haversine_km(0, 0, 1, 0) == pytest.approx(111.2, abs=0.2)


def test_along_route_runs_from_the_origin():
    path = [(10.0, 76.0), (10.1, 76.0), (10.2, 76.0), (10.3, 76.0)]
    near_start = along_route_km(path, 10.001, 76.001)
    middle = along_route_km(path, 10.15, 76.002)
    near_end = along_route_km(path, 10.299, 75.999)
    assert near_start < 1
    assert 15 < middle < 18
    assert 32 < near_end < 34
    assert near_start < middle < near_end


def test_along_route_handles_empty_path():
    assert along_route_km([], 10, 76) is None


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("9.59,76.52", (9.59, 76.52)),
        (" -12.5 , 130.25 ", (-12.5, 130.25)),
        ("Kottayam", None),
        ("95,76", None),
        ("9.5,200", None),
    ],
)
def test_parse_lat_lng(text, expected):
    assert parse_lat_lng(text) == expected


def test_reason_for_well_reviewed_place():
    assert reason(place(4.6, 2000), along_km=12.4) == "4.6 from 2,000 reviews, 12 km into the drive"


def test_reason_flags_thin_review_counts():
    assert reason(place(5.0, 3), distance_km=1.24) == (
        "5.0 from only 3 reviews, so ranked with caution, 1.2 km away"
    )


def test_reason_near_the_start():
    assert (
        reason(place(4.4, 300), along_km=0.3) == "4.4 from 300 reviews, at the start of the drive"
    )


def test_nearby_score_trades_a_little_rating_for_distance():
    from app.ranking import DISTANCE_PENALTY_PER_KM, nearby_score

    assert DISTANCE_PENALTY_PER_KM == pytest.approx(0.04)
    near = nearby_score(4.5, 500, 0.5)
    far = nearby_score(4.6, 500, 4.0)
    assert near > far
    assert nearby_score(4.5, 500, 0.0) == pytest.approx(review_weighted(4.5, 500))


def test_reason_for_nearby_place():
    assert reason(place(4.4, 210), distance_km=1.23) == "4.4 from 210 reviews, 1.2 km away"
    assert reason(place(4.4, 210), distance_km=0.04) == "4.4 from 210 reviews, right here"
