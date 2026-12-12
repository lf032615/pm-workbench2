# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import pytest

from plane.utils.public_holidays import (
    AVAILABLE_COUNTRIES,
    flatten_dataset,
    get_public_holiday_dataset,
)


@pytest.mark.unit
class TestPublicHolidayDatasets:
    @pytest.mark.parametrize("country,year", [("CN", 2026), ("CN", 2027)])
    def test_dataset_has_no_duplicate_dates(self, country, year):
        dataset = get_public_holiday_dataset(country, year)
        assert dataset is not None

        dates = [entry["date"] for entry in flatten_dataset(dataset)]
        assert len(dates) == len(set(dates))

    @pytest.mark.parametrize("country,year", [("CN", 2026), ("CN", 2027)])
    def test_dates_stay_inside_the_dataset_year(self, country, year):
        dataset = get_public_holiday_dataset(country, year)

        for entry in flatten_dataset(dataset):
            assert entry["date"].startswith(f"{year}-")

    def test_dataset_keeps_its_official_source(self):
        dataset = get_public_holiday_dataset("CN", 2027)

        assert dataset["version"]
        assert dataset["source"].startswith("https://www.gov.cn/")

    def test_unknown_year_is_not_invented(self):
        assert get_public_holiday_dataset("CN", 2031) is None
        assert get_public_holiday_dataset("US", 2027) is None

    def test_available_countries_lists_shipped_data(self):
        assert AVAILABLE_COUNTRIES[0]["country"] == "CN"
        assert AVAILABLE_COUNTRIES[0]["years"] == [2026, 2027]

    def test_make_up_workdays_are_marked_working(self):
        dataset = get_public_holiday_dataset("CN", 2027)
        entries = flatten_dataset(dataset)

        assert any(entry["working"] for entry in entries)
        assert any(not entry["working"] for entry in entries)
