from __future__ import annotations

import logging
import sys
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from main import (  # noqa: E402
    analyze_branches,
    app,
    calculate_scores,
    match_countries,
)

client = TestClient(app)


def test_health_and_static_page() -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["country_count"] >= 20

    page = client.get("/")
    assert page.status_code == 200
    assert "你的文化基因图谱" in page.text
    assert "/static/js/app.js" in page.text

    countries = client.get("/api/countries")
    assert countries.status_code == 200
    assert len(countries.json()["countries"]) >= 20


def test_calc_sample_chart_and_scores() -> None:
    response = client.post(
        "/api/calc",
        json={"birth_time": "1990-05-17 14:30", "gender": "female"},
    )
    assert response.status_code == 200, response.text
    data = response.json()

    assert [pillar["gan"] + pillar["zhi"] for pillar in data["bazi"]["pillars"]] == [
        "庚午",
        "辛巳",
        "壬午",
        "丁未",
    ]
    assert data["bazi"]["day_master"] == "壬"
    assert data["bazi"]["visible_ten_gods"] == ["偏印", "正印", "正财"]
    assert data["scores"] == {"PD": 50, "IDV": 20, "MAS": 55, "UA": 50, "LTO": 75}
    assert len(data["dimensions"]) == 5
    assert len(data["matches"]) == 3
    assert [item["distance"] for item in data["matches"]] == sorted(
        item["distance"] for item in data["matches"]
    )
    assert data["matches"][0]["name"] == "印度尼西亚"
    assert data["disclaimer"].startswith("本结果基于文化心理学维度")
    assert data["bazi"]["relations"]["sanhui"] == ["巳午未"]


def test_seconds_are_rejected() -> None:
    response = client.post(
        "/api/calc",
        json={"birth_time": "1990-05-17 14:30:00", "gender": "male"},
    )
    assert response.status_code == 422
    assert "不能包含秒" in response.text


def test_impossible_date_is_rejected() -> None:
    response = client.post(
        "/api/calc",
        json={"birth_time": "2023-02-29 14:30", "gender": "male"},
    )
    assert response.status_code == 422
    assert "出生时间不存在" in response.text


def test_boundary_minute_is_passed_through() -> None:
    response = client.post(
        "/api/calc",
        json={"birth_time": "2024-02-04 16:27", "gender": "male"},
    )
    assert response.status_code == 200, response.text
    data = response.json()
    boundary = data["bazi"]["boundary"]
    assert boundary is not None
    assert boundary["name"] == "立春"
    assert boundary["exactText"] == "2024-02-04 16:27:07"
    assert boundary["thresholdText"] == "16:27:08"
    assert boundary["alternatePillars"] == "甲辰 丙寅 戊戌 庚申"


def test_branch_relations() -> None:
    relations = analyze_branches(["申", "子", "辰", "午"])
    assert relations["sanhe"] == ["申子辰"]
    assert relations["chong"] == ["子午"]
    assert relations["earth_count"] == 1

    tombs = analyze_branches(["辰", "戌", "丑", "未"])
    assert tombs["earth_count"] == 4
    assert set(tombs["tombs"]) == {"辰", "戌", "丑", "未"}
    assert "墓库" in " ".join(tombs["labels"])


def test_scoring_rule_stack_and_clamp() -> None:
    bazi = {
        "visible_ten_gods": ["正官", "七杀", "伤官", "食神", "正印", "偏印", "正财", "偏财"],
        "branches": ["子", "午", "丑", "未"],
    }
    result = calculate_scores(bazi)
    # PD: +15 -15 +5 = 55
    # IDV: +15 -15 = 50 (no complete sanhe/sanhui)
    # MAS: +15 +10 -15 -10 = 50
    # UA: +15 +10 -15 -15 +5 = 50
    # LTO: +15 +10 -15 -10 = 50
    assert result["scores"] == {"PD": 55, "IDV": 50, "MAS": 50, "UA": 50, "LTO": 50}
    assert len(result["contributions"]) >= 10
    assert all(0 <= value <= 100 for value in result["scores"].values())


def test_country_distance_sorting() -> None:
    user = {"PD": 50, "IDV": 20, "MAS": 55, "UA": 50, "LTO": 75}
    matches = match_countries(user, top_n=3)
    assert len(matches) == 3
    distances = [item["distance"] for item in matches]
    assert distances == sorted(distances)
    assert all(item["similarity"] >= 0 for item in matches)


def test_privacy_contract() -> None:
    index = (ROOT / "static" / "index.html").read_text(encoding="utf-8")
    app_js = (ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
    radar_js = (ROOT / "static" / "js" / "radar.js").read_text(encoding="utf-8")

    statement = (
        "🛡️ 隐私保护承诺：您输入的出生时间仅用于实时生成测试结果，"
        "服务器不做任何保存。"
    )
    assert statement in index
    for source in (index, app_js, radar_js):
        assert "localStorage" not in source
        assert "sessionStorage" not in source
        assert "document.cookie" not in source

    assert logging.getLogger("uvicorn.access").disabled is True

    response = client.post(
        "/api/calc",
        json={"birth_time": "1990-05-17 14:30", "gender": "female"},
    )
    assert response.status_code == 200
    assert "set-cookie" not in response.headers
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["pragma"] == "no-cache"
