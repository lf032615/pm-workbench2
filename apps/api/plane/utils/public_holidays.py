# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Built-in public holiday datasets used by the calendar import endpoint.

Only datasets taken from an official government notice are shipped here. Every entry
keeps the notice number and source URL so an import can be traced back later, and so
the UI never presents demo dates as if they were authoritative.

Mainland China:
- 2026: 国务院办公厅关于2026年部分节假日安排的通知, 国办发明电〔2025〕7号
- 2027: 国务院办公厅关于2027年部分节假日安排的通知, 国办发明电〔2026〕10号
"""

CN_2026 = {
    "country": "CN",
    "year": 2026,
    "version": "国办发明电〔2025〕7号",
    "source": "https://www.gov.cn/zhengce/content/202511/content_7047090.htm",
    "holidays": [
        {"name": "元旦", "dates": ["2026-01-01", "2026-01-02", "2026-01-03"]},
        {"name": "春节", "dates": [f"2026-02-{day:02d}" for day in range(15, 24)]},
        {"name": "清明节", "dates": ["2026-04-04", "2026-04-05", "2026-04-06"]},
        {"name": "劳动节", "dates": ["2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05"]},
        {"name": "端午节", "dates": ["2026-06-19", "2026-06-20", "2026-06-21"]},
        {"name": "中秋节", "dates": ["2026-09-25", "2026-09-26", "2026-09-27"]},
        {"name": "国庆节", "dates": [f"2026-10-{day:02d}" for day in range(1, 8)]},
    ],
    "make_up_workdays": [
        {"name": "元旦调休上班", "dates": ["2026-01-04"]},
        {"name": "春节调休上班", "dates": ["2026-02-14", "2026-02-28"]},
        {"name": "劳动节调休上班", "dates": ["2026-05-09"]},
        {"name": "国庆节调休上班", "dates": ["2026-09-20", "2026-10-10"]},
    ],
}

CN_2027 = {
    "country": "CN",
    "year": 2027,
    "version": "国办发明电〔2026〕10号",
    "source": "https://www.gov.cn/zhengce/content/202611/content_7085101.htm",
    "holidays": [
        {"name": "元旦", "dates": ["2027-01-01", "2027-01-02", "2027-01-03"]},
        {"name": "春节", "dates": [f"2027-02-{day:02d}" for day in range(5, 14)]},
        {"name": "清明节", "dates": ["2027-04-03", "2027-04-04", "2027-04-05"]},
        {"name": "劳动节", "dates": ["2027-05-01", "2027-05-02", "2027-05-03", "2027-05-04", "2027-05-05"]},
        {"name": "端午节", "dates": ["2027-06-09"]},
        {"name": "中秋节", "dates": ["2027-09-15"]},
        {"name": "国庆节", "dates": [f"2027-10-{day:02d}" for day in range(1, 8)]},
    ],
    "make_up_workdays": [
        {"name": "春节调休上班", "dates": ["2027-01-31", "2027-02-14"]},
        {"name": "劳动节调休上班", "dates": ["2027-05-08"]},
        {"name": "国庆节调休上班", "dates": ["2027-09-26", "2027-10-09"]},
    ],
}

PUBLIC_HOLIDAY_DATASETS = {
    ("CN", 2026): CN_2026,
    ("CN", 2027): CN_2027,
}

# Countries that expose at least one built-in dataset, for the import dialog
AVAILABLE_COUNTRIES = [
    {
        "country": "CN",
        "name": "中国",
        "years": sorted(year for (country, year) in PUBLIC_HOLIDAY_DATASETS if country == "CN"),
    }
]


def get_public_holiday_dataset(country, year):
    return PUBLIC_HOLIDAY_DATASETS.get((country, int(year)))


def flatten_dataset(dataset):
    """Return ``[{date, name, working}]`` for a dataset, holidays first then make-up workdays."""

    entries = []
    for group in dataset.get("holidays", []):
        for date in group["dates"]:
            entries.append({"date": date, "name": group["name"], "working": False})
    for group in dataset.get("make_up_workdays", []):
        for date in group["dates"]:
            entries.append({"date": date, "name": group["name"], "working": True})
    return entries
