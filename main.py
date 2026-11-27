from __future__ import annotations

import json
import logging
import math
import os
import re
import shutil
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DATA_FILE = BASE_DIR / "data" / "countries.json"
BAZI_BRIDGE = BASE_DIR / "bazi_bridge.js"

# Stateless privacy guard: uvicorn's access logger records client IPs and
# request paths. The service must not persist or log user data/IPs, so disable
# it even when the app is launched with a plain `uvicorn main:app` command.
# `run.py` also passes access_log=False explicitly.
logging.getLogger("uvicorn.access").disabled = True

DIMENSIONS = [
    ("PD", "权力距离"),
    ("IDV", "个人主义"),
    ("MAS", "男性气质"),
    ("UA", "不确定性规避"),
    ("LTO", "长期导向"),
]
DIMENSION_KEYS = [item[0] for item in DIMENSIONS]
DIMENSION_LABELS = dict(DIMENSIONS)
BASE_SCORE = 50
SCORING_VERSION = "rule-v1"

DISCLAIMER = (
    "本结果基于文化心理学维度与传统文化符号的结构映射，"
    "仅供学术研究与娱乐探索。"
)

TIME_PATTERN = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}$")


# ---------------------------------------------------------------------------
# Request schema
# ---------------------------------------------------------------------------
class CalcRequest(BaseModel):
    birth_time: str = Field(
        ...,
        description="出生时间，格式 YYYY-MM-DD HH:mm，固定按北京时间 UTC+8 解释",
        examples=["1990-05-17 14:30"],
    )
    gender: Literal["male", "female"] = Field(..., description="性别，当前用于展示，不参与打分")

    @field_validator("birth_time")
    @classmethod
    def validate_birth_time(cls, value: str) -> str:
        value = (value or "").strip()
        if not TIME_PATTERN.fullmatch(value):
            raise ValueError("出生时间必须为 YYYY-MM-DD HH:mm，且精确到分钟，不能包含秒")
        try:
            parsed = datetime.strptime(value, "%Y-%m-%d %H:%M")
        except ValueError as exc:
            raise ValueError("出生时间不存在，请检查日期与时间") from exc
        if parsed.year < 1900 or parsed.year > 2100:
            raise ValueError("目前支持 1900—2100 年")
        return value


# ---------------------------------------------------------------------------
# 八字适配层
# ---------------------------------------------------------------------------
class BaziBridgeError(RuntimeError):
    """Raised when the existing bazi-paipan program cannot produce a chart."""


def _resolve_node_binary() -> str:
    explicit = os.getenv("NODE_BINARY")
    if explicit:
        return explicit
    found = shutil.which("node")
    if found:
        return found

    # The DSH runtime keeps Node outside PATH in this workspace. This is only
    # a convenience fallback for local development; production users should
    # set NODE_BINARY or put node on PATH.
    candidates = [
        Path.home() / ".dsh" / "dsh-runtimes" / "dsh-primary-runtime" / "dependencies" / "node" / "bin" / "node.exe",
        Path.home() / ".dsh" / "dsh-runtimes" / "dsh-primary-runtime" / "dependencies" / "node" / "bin" / "node",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return str(candidate)
    raise BaziBridgeError(
        "找不到 Node.js。请安装 Node.js 18+ 并确保 node 在 PATH 中，"
        "或设置 NODE_BINARY 指向 node 可执行文件。"
    )


def get_bazi_info(birth_time: datetime) -> dict[str, Any]:
    """八字排盘适配接口。

    默认实现复用上一阶段生成的 ``bazi-paipan`` 程序：
    Python 通过 stdin 把 ``YYYY-MM-DD HH:mm`` 交给 Node 桥接脚本，
    桥接脚本直接调用 ``bazi-paipan/src/bazi.js``，历法仍由
    ``lunar-javascript``（寿星天文历算法）计算。

    如果你已有自己的 Python 排盘代码，只需替换本函数的实现，保持返回结构：

    {
        "pillars": [
            {"key": "year", "label": "年柱", "gan": "...", "zhi": "...",
             "gan_ten_god": "...", "zhi_ten_gods": [...],
             "hidden_stems": [...], "na_yin": "...", "di_shi": "...",
             "xun_kong": "..."},
            ...
        ],
        "visible_ten_gods": [...],   # 年/月/时三个天干的十神，不含日主
        "branches": [...],           # 四个地支
        "day_master": "...",
        "solar_text": "...",
        "lunar_text": "...",
        "zodiac": "...",
        "sect_label": "...",
        "source": "...",
        "boundary": null | {...}
    }
    """
    node_binary = _resolve_node_binary()
    payload = json.dumps(
        {
            "dateText": birth_time.strftime("%Y-%m-%d"),
            "timeText": birth_time.strftime("%H:%M"),
        },
        ensure_ascii=False,
    )

    env = os.environ.copy()
    sibling_bazi = (BASE_DIR.parent / "bazi-paipan").resolve()
    if not env.get("BAZI_PROJECT_DIR") and sibling_bazi.exists():
        env["BAZI_PROJECT_DIR"] = str(sibling_bazi)

    try:
        completed = subprocess.run(
            [node_binary, str(BAZI_BRIDGE)],
            input=payload,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=20,
            env=env,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise BaziBridgeError(f"调用排盘程序失败：{exc}") from exc

    stdout = (completed.stdout or "").strip()
    stderr = (completed.stderr or "").strip()

    result: dict[str, Any] | None = None
    if stdout:
        try:
            result = json.loads(stdout)
        except json.JSONDecodeError:
            result = None

    if completed.returncode != 0:
        if result and result.get("error"):
            raise BaziBridgeError(str(result["error"]))
        raise BaziBridgeError(stderr or "排盘程序返回了非零状态")

    if result is None:
        raise BaziBridgeError(f"排盘程序返回了无法解析的数据：{stdout[:300]}")

    if result.get("error"):
        raise BaziBridgeError(str(result["error"]))

    required = {"pillars", "visible_ten_gods", "branches", "day_master"}
    missing = required - set(result)
    if missing:
        raise BaziBridgeError(f"排盘结果缺少字段：{', '.join(sorted(missing))}")
    if len(result["branches"]) != 4 or len(result["pillars"]) != 4:
        raise BaziBridgeError("排盘结果不是完整的四柱")
    return result


# ---------------------------------------------------------------------------
# 地支关系与打分
# ---------------------------------------------------------------------------
SAN_HE = [
    ("申", "子", "辰"),
    ("亥", "卯", "未"),
    ("寅", "午", "戌"),
    ("巳", "酉", "丑"),
]
SAN_HUI = [
    ("寅", "卯", "辰"),
    ("巳", "午", "未"),
    ("申", "酉", "戌"),
    ("亥", "子", "丑"),
]
CHONG = [
    ("子", "午"),
    ("丑", "未"),
    ("寅", "申"),
    ("卯", "酉"),
    ("辰", "戌"),
    ("巳", "亥"),
]
CHUAN_HAI = [
    ("子", "未"),
    ("丑", "午"),
    ("寅", "巳"),
    ("卯", "辰"),
    ("申", "亥"),
    ("酉", "戌"),
]
TOMBS = {"辰", "戌", "丑", "未"}


def analyze_branches(branches: list[str]) -> dict[str, Any]:
    sanhe = ["".join(group) for group in SAN_HE if all(item in branches for item in group)]
    sanhui = ["".join(group) for group in SAN_HUI if all(item in branches for item in group)]
    chong = ["".join(pair) for pair in CHONG if all(item in branches for item in pair)]
    chuan_hai = [
        "".join(pair) for pair in CHUAN_HAI if all(item in branches for item in pair)
    ]
    tombs = [branch for branch in branches if branch in TOMBS]

    labels: list[str] = []
    if sanhe:
        labels.append("三合 " + "、".join(sanhe))
    if sanhui:
        labels.append("三会 " + "、".join(sanhui))
    if chong:
        labels.append("六冲 " + "、".join(chong))
    if chuan_hai:
        labels.append("穿害 " + "、".join(chuan_hai))
    if len(tombs) >= 2:
        labels.append("墓库 " + "、".join(tombs))

    return {
        "branch_text": "".join(branches),
        "sanhe": sanhe,
        "sanhui": sanhui,
        "chong": chong,
        "chuan_hai": chuan_hai,
        "tombs": tombs,
        "earth_count": len(tombs),
        "labels": labels,
    }


def _clamp(score: float) -> int:
    return int(max(0, min(100, round(score))))


def calculate_scores(bazi: dict[str, Any]) -> dict[str, Any]:
    """按需求中的十条规则计算五维分数。

    说明：
    - “透”按四个天干中是否出现某十神判断；日主本身不参与。
    - 同一规则在一次排盘中只触发一次，不因重复出现而重复叠加。
    - “土旺/墓库多”按地支中辰戌丑未 ≥ 2 个触发。
    - “三合/三会多”“六冲多”按至少出现一组触发，不重复叠加。
    """
    gods = set(bazi.get("visible_ten_gods", []))
    branches = list(bazi.get("branches", []))
    relations = analyze_branches(branches)
    raw = {key: float(BASE_SCORE) for key in DIMENSION_KEYS}
    contributions: list[dict[str, Any]] = []

    def add(dimension: str, delta: int, reason: str) -> None:
        raw[dimension] += delta
        contributions.append(
            {
                "dimension": dimension,
                "label": DIMENSION_LABELS[dimension],
                "delta": delta,
                "reason": reason,
            }
        )

    # 权力距离
    if gods & {"正官", "七杀"}:
        add("PD", 15, "天干透正官/七杀")
    if "伤官" in gods:
        add("PD", -15, "天干透伤官")
    if relations["earth_count"] >= 2:
        add("PD", 5, f"地支土旺（{relations['earth_count']} 个辰戌丑未）")

    # 个人主义
    if gods & {"食神", "伤官"}:
        add("IDV", 15, "天干透食神/伤官")
    if gods & {"正印", "偏印"}:
        add("IDV", -15, "天干透正印/偏印")
    if relations["sanhe"] or relations["sanhui"]:
        relation_text = "、".join(relations["sanhe"] + relations["sanhui"])
        add("IDV", -15, f"地支三合/三会：{relation_text}")

    # 男性气质
    if gods & {"正财", "偏财"}:
        add("MAS", 15, "天干透正财/偏财")
    if "七杀" in gods:
        add("MAS", 10, "天干透七杀")
    if "食神" in gods:
        add("MAS", -15, "天干透食神")
    if "正印" in gods:
        add("MAS", -10, "天干透正印")

    # 不确定性规避
    if "正官" in gods:
        add("UA", 15, "天干透正官")
    if len(relations["tombs"]) >= 2:
        add("UA", 10, f"地支墓库多（{len(relations['tombs'])} 个）")
    if gods & {"伤官", "偏财"}:
        add("UA", -15, "天干透伤官/偏财")
    if relations["chong"]:
        add("UA", -15, "地支六冲：" + "、".join(relations["chong"]))
    if relations["chuan_hai"]:
        add("UA", 5, "地支穿害：" + "、".join(relations["chuan_hai"]))

    # 长期导向
    if "正财" in gods:
        add("LTO", 15, "天干透正财")
    if "正印" in gods:
        add("LTO", 10, "天干透正印")
    if "偏财" in gods:
        add("LTO", -15, "天干透偏财")
    if "伤官" in gods:
        add("LTO", -10, "天干透伤官")

    scores = {key: _clamp(value) for key, value in raw.items()}
    return {
        "base": BASE_SCORE,
        "raw_scores": {key: int(round(value)) for key, value in raw.items()},
        "scores": scores,
        "contributions": contributions,
        "relations": relations,
    }


# ---------------------------------------------------------------------------
# 国家匹配
# ---------------------------------------------------------------------------
def load_country_payload() -> dict[str, Any]:
    with DATA_FILE.open("r", encoding="utf-8") as handle:
        payload = json.load(handle)
    countries = payload.get("countries", [])
    if not countries:
        raise RuntimeError("国家维度数据为空")
    for country in countries:
        missing = [key for key in DIMENSION_KEYS if key not in country]
        if missing:
            raise RuntimeError(f"{country.get('name', '未知国家')} 缺少维度：{missing}")
        for key in DIMENSION_KEYS:
            value = country[key]
            if not isinstance(value, (int, float)) or not 0 <= value <= 100:
                raise RuntimeError(
                    f"{country.get('name', '未知国家')} 的 {key} 必须是 0—100 的数字"
                )
    return payload


COUNTRY_PAYLOAD = load_country_payload()
COUNTRIES: list[dict[str, Any]] = COUNTRY_PAYLOAD["countries"]


def euclidean_distance(user_scores: dict[str, int], country: dict[str, Any]) -> float:
    return math.sqrt(
        sum((float(user_scores[key]) - float(country[key])) ** 2 for key in DIMENSION_KEYS)
    )


def match_countries(user_scores: dict[str, int], top_n: int = 3) -> list[dict[str, Any]]:
    max_distance = 100 * math.sqrt(len(DIMENSION_KEYS))
    matches: list[dict[str, Any]] = []
    for country in COUNTRIES:
        distance = euclidean_distance(user_scores, country)
        record = dict(country)
        record["distance"] = round(distance, 2)
        record["similarity"] = round(max(0.0, 100 * (1 - distance / max_distance)), 1)
        matches.append(record)
    matches.sort(key=lambda item: (item["distance"], item["name"]))
    return matches[:top_n]


# ---------------------------------------------------------------------------
# 解释文案
# ---------------------------------------------------------------------------
DIMENSION_COPY = {
    "PD": {
        "high": "你更容易接受层级、角色与权责差异，倾向于用清晰边界换取协作效率。",
        "low": "你偏好扁平、协商式的权力关系，对不对称权威更敏感。",
        "mid": "你对权力差距的态度较有弹性：需要时能接受层级，也会争取协商空间。",
    },
    "IDV": {
        "high": "你更重视个人选择、边界与自我表达，决策时会先问“我想要什么”。",
        "low": "你更重视群体归属、关系网络与共同体的稳定，决策时会先问“我们是否稳妥”。",
        "mid": "你在个人主张与群体协调之间保持平衡，会依据场景切换重心。",
    },
    "MAS": {
        "high": "你更看重成就、竞争与可量化的结果，沟通风格通常偏直接。",
        "low": "你更看重关怀、生活质量与合作氛围，倾向于用更含蓄的方式处理冲突。",
        "mid": "你在结果导向与关系照顾之间保持中段，既能竞争，也愿意让步。",
    },
    "UA": {
        "high": "你对模糊与不确定性较敏感，偏好规则、流程和可预期的安排。",
        "low": "你能容忍模糊与即兴，愿意在信息不完整时先行动、再修正。",
        "mid": "你对不确定性的耐受度适中：既需要一定秩序，也保留临场调整的空间。",
    },
    "LTO": {
        "high": "你更愿意为长期回报延迟满足，重视积累、韧性与未来布局。",
        "low": "你更关注当下确定性与传统的延续，倾向于先解决眼前问题。",
        "mid": "你在长期投入与当下回报之间寻找平衡，不会把任何一端推到极端。",
    },
}


def score_level(score: int) -> str:
    if score >= 65:
        return "high"
    if score <= 35:
        return "low"
    return "mid"


def level_label(level: str) -> str:
    return {"high": "偏高", "low": "偏低", "mid": "居中"}[level]


def build_interpretation(
    scores: dict[str, int], matches: list[dict[str, Any]]
) -> dict[str, Any]:
    notes = []
    for key in DIMENSION_KEYS:
        level = score_level(scores[key])
        notes.append(
            {
                "key": key,
                "label": DIMENSION_LABELS[key],
                "score": scores[key],
                "level": level,
                "level_label": level_label(level),
                "text": DIMENSION_COPY[key][level],
            }
        )

    high_notes = sorted(
        [note for note in notes if note["level"] == "high"],
        key=lambda item: item["score"],
        reverse=True,
    )
    low_notes = sorted(
        [note for note in notes if note["level"] == "low"],
        key=lambda item: item["score"],
    )

    if high_notes:
        headline = f"在这套映射里，你最突出的文化倾向是「{high_notes[0]['label']}」。"
    elif low_notes:
        headline = f"在这套映射里，你最明显的取向是「{low_notes[0]['label']}」偏低。"
    else:
        headline = "你的五维分布整体居中，文化取向更像一组可随情境调整的坐标。"

    if low_notes:
        headline += f" 同时，「{low_notes[0]['label']}」处于低分区间。"
    elif high_notes and len(high_notes) > 1:
        headline += f" 「{high_notes[1]['label']}」也处于高位。"

    country = matches[0]
    gaps = sorted(
        ((abs(scores[key] - int(country[key])), key) for key in DIMENSION_KEYS),
        reverse=True,
    )
    gap_value, gap_key = gaps[0]
    match_note = (
        f"你的五维坐标最接近 {country['name']}；"
        f"差异最大的是「{DIMENSION_LABELS[gap_key]}」"
        f"（你 {scores[gap_key]} / 对方 {country[gap_key]}，相差 {gap_value} 分）。"
        "国家匹配只表示维度距离，不代表文化身份判断。"
    )

    return {"headline": headline, "match_note": match_note, "notes": notes}


# ---------------------------------------------------------------------------
# FastAPI
# ---------------------------------------------------------------------------
app = FastAPI(
    title="文化基因图谱 API",
    description="八字十神与 Hofstede 五维模型的结构映射实验",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def no_store_api_responses(request, call_next):
    """Do not let browsers/proxies cache API responses containing user data."""
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    return response


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/", include_in_schema=False)
def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health() -> dict[str, Any]:
    sibling_bazi = (BASE_DIR.parent / "bazi-paipan").resolve()
    return {
        "status": "ok",
        "scoring_version": SCORING_VERSION,
        "country_count": len(COUNTRIES),
        "bazi_program": str(sibling_bazi) if sibling_bazi.exists() else "vendored:vendor/bazi",
        "node_binary": os.getenv("NODE_BINARY") or shutil.which("node") or "auto-detect",
    }


@app.get("/api/countries")
def countries() -> dict[str, Any]:
    return {
        "meta": COUNTRY_PAYLOAD.get("meta", {}),
        "dimensions": [{"key": key, "label": label} for key, label in DIMENSIONS],
        "countries": COUNTRIES,
    }


@app.post("/api/calc")
def calc(request: CalcRequest) -> dict[str, Any]:
    birth_time = datetime.strptime(request.birth_time, "%Y-%m-%d %H:%M")

    try:
        bazi = get_bazi_info(birth_time)
    except BaziBridgeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001 - expose a useful local-tool error
        raise HTTPException(status_code=503, detail=f"排盘失败：{exc}") from exc

    scoring = calculate_scores(bazi)
    scores = scoring["scores"]
    matches = match_countries(scores, top_n=3)
    interpretation = build_interpretation(scores, matches)

    return {
        "input": {
            "birth_time": request.birth_time,
            "gender": request.gender,
            "gender_label": "男" if request.gender == "male" else "女",
            "timezone": "Asia/Shanghai (UTC+8)",
        },
        "bazi": {
            **bazi,
            "relations": scoring["relations"],
        },
        "dimensions": [
            {
                "key": key,
                "label": label,
                "score": scores[key],
                "level": score_level(scores[key]),
                "level_label": level_label(score_level(scores[key])),
            }
            for key, label in DIMENSIONS
        ],
        "scores": scores,
        "matches": matches,
        "interpretation": interpretation,
        "scoring": {
            "version": SCORING_VERSION,
            "base": scoring["base"],
            "raw_scores": scoring["raw_scores"],
            "contributions": scoring["contributions"],
        },
        "meta": {
            "country_data": COUNTRY_PAYLOAD.get("meta", {}),
            "algorithm": "Euclidean distance on PD/IDV/MAS/UA/LTO",
            "bazi_source": bazi.get("source", "bazi-paipan"),
        },
        "disclaimer": DISCLAIMER,
    }
