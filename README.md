# 文化基因图谱 · 八字 × Hofstede 5-D

一个轻量 H5 文化取向测试工具：输入出生时间，复用上一阶段生成的 **`bazi-paipan`** 排盘程序得到四柱与十神，再按一套显式规则映射到 Hofstede 五维文化坐标，最后用欧氏距离匹配最接近的三个国家。

**在线访问：** <https://hadden27.github.io/culture-gene-atlas/>

> 本工具仅供文化心理学探索与娱乐，非命理预测。

![桌面结果](docs/result-desktop.webp)

## 两种运行模式

| 模式 | 入口 | 说明 |
| --- | --- | --- |
| GitHub Pages 静态版 | 仓库根目录 `index.html` | 排盘、打分、匹配全部在浏览器完成；无服务器、无需绑卡，永久公网 URL |
| FastAPI 本地/API 版 | `main.py` + `static/index.html` | 保留 `/api/calc`、隐私中间件和无状态后端；适合本地运行或部署到 Docker/Render |

GitHub Pages 版直接复用 `static/vendor/bazi/` 中的排盘核心，结果与 FastAPI 版一致；生产页面不会把出生时间发送到任何服务器。

## 技术栈

- **静态部署**：GitHub Pages + 原生 HTML/CSS/JS
- **可选后端**：Python 3.10+ / FastAPI / Pydantic v2
- **图表**：ECharts 5.5.1（本地 vendored，不依赖 CDN）
- **排盘**：上一阶段 `bazi-paipan` 的 JS 核心 + `lunar-javascript 1.7.8`
- **数据**：`data/countries.json` 与 `static/data/countries.json`，32 个国家样本

静态版无需 Node 构建链，也不需要 FastAPI；FastAPI 版需要 Node.js 执行排盘桥接。

## 快速开始

### 1. 目录与排盘程序

本项目已把上一阶段的核心排盘代码复制到 `vendor/bazi/`：

```text
culture-radar/vendor/bazi/
├─ bazi.js
├─ lunar.js
└─ lunar-javascript.LICENSE
```

因此**单独复制 `culture-radar` 也能运行**，不需要同级目录，也不需要 npm install。

如果同级存在完整的 `bazi-paipan`，本地会优先使用它；也可以显式设置：

```powershell
$env:BAZI_PROJECT_DIR = "D:\path\to\bazi-paipan"
```

Docker/Render 部署时只使用 `vendor/bazi`，所以部署包是自包含的。

### 2. 安装 Python 依赖

```powershell
cd culture-radar
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

macOS / Linux：

```bash
cd culture-radar
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 3. 确保 Node.js 可用

需要 Node.js 18+。如果 `node` 不在 PATH 中，设置 `NODE_BINARY`：

```powershell
# Windows
$env:NODE_BINARY = "C:\Program Files\nodejs\node.exe"
```

```bash
# macOS / Linux
export NODE_BINARY=/usr/local/bin/node
```

使用内置 `vendor/bazi` 时不需要安装任何 npm 包；Node 只负责执行 `bazi_bridge.js`。

### 4. 启动

```powershell
python run.py
```

`run.py` 以 `access_log=False` 启动，不把客户端 IP、请求路径写入访问日志。也可以直接使用 Uvicorn，但必须关闭访问日志：

```powershell
python -m uvicorn main:app --no-access-log --port 8000
```

打开 <http://127.0.0.1:8000/>。

想直接看示例结果，可以打开：

```text
http://127.0.0.1:8000/?demo=1&auto=1
```

## 正式部署：GitHub Pages（已上线）

**https://hadden27.github.io/culture-gene-atlas/**

- 仓库：<https://github.com/Hadden27/culture-gene-atlas>
- Pages 源：`main` 分支根目录
- 根目录 `index.html` 是静态入口；生产模式使用 `static/js/local-engine.js` 在浏览器内计算，不调用 FastAPI
- `static/data/countries.json`、`static/vendor/bazi/` 已随仓库发布
- `.nojekyll` 已加入，避免 GitHub Pages 的 Jekyll 处理静态资源

GitHub Pages 版不需要服务器，也不需要绑卡。更新代码后推送到 `main`，Pages 会自动重新构建。

## 可选：Render（FastAPI 版）

仓库同时保留 [Dockerfile](Dockerfile) 和 [render.yaml](render.yaml)，用于需要真实 `/api/calc` 后端的场景。Render 需要绑定信用卡（即使免费实例），因此当前不作为默认部署。

1. 登录 Render，选择 **New → Blueprint**，连接 GitHub 仓库。
2. Render 读取 `render.yaml` 后点击 Apply。
3. 等待 Docker 构建，访问 `https://<service>.onrender.com`。

说明：

- Render Free 实例长时间无请求会休眠，首次访问有冷启动。
- 任意支持 Docker 的平台都可以使用同一 `Dockerfile`。
- 本地临时预览可以使用 Cloudflare Quick Tunnel，但它不是永久部署。

## 页面与交互

- 出生日期 + 24 小时制时间，时间控件 `step=60`，前后端都拒绝秒
- 性别字段保留在请求和结果中；当前打分规则不使用性别
- 提交后单页直接展开结果，不跳转
- 五维得分条、ECharts 双雷达图（你 + 当前国家）
- Top 3 国家卡片，点击任一国家即可切换雷达图叠加对象
- 动态文化侧写：按高分/低分维度生成解释
- 八字折叠面板：四柱、天干十神、藏干、纳音、地势、空亡、地支关系
- “查看打分依据”折叠面板：逐条列出加减分及原因
- 底部固定免责声明

手机端：

![手机端结果](docs/result-mobile.webp)

![八字与十神](docs/bazi-details.webp)

## 无状态与隐私

GitHub Pages 正式版在浏览器内完成排盘、打分和国家匹配，**不会把出生时间发送到任何服务器**。

FastAPI 版的 `/api/calc` 是无状态接口：

- 出生时间只在当前请求的内存中参与计算，返回 JSON 后即释放
- 不使用数据库、缓存、队列或文件保存用户数据
- 不记录请求体、出生时间、IP 或计算结果
- 前端不使用 `localStorage`、`sessionStorage` 或 Cookie 保存出生信息
- `/api/*` 响应带 `Cache-Control: no-store` 与 `Pragma: no-cache`，避免浏览器或代理缓存结果
- Uvicorn 访问日志已禁用：`run.py` 显式设置 `access_log=False`，`main.py` 也额外禁用了 `uvicorn.access` logger，避免直接执行 `uvicorn main:app` 时记录 IP/路径
- 如果部署在 Nginx/Caddy 等反向代理之后，还需关闭代理层的 access log，否则代理仍会记录 IP 和路径
- 结果页底部显示隐私承诺：

> 🛡️ 隐私保护承诺：您输入的出生时间仅用于实时生成测试结果，服务器不做任何保存。

## API

### `POST /api/calc`

请求：

```json
{
  "birth_time": "1990-05-17 14:30",
  "gender": "female"
}
```

`birth_time` 必须是 `YYYY-MM-DD HH:mm`，按北京时间 UTC+8 解释。带秒、非法日期、超出 1900—2100 年都会返回 `422`。

响应主要字段：

```json
{
  "input": {},
  "bazi": {
    "pillars": [],
    "visible_ten_gods": [],
    "branches": [],
    "day_master": "壬",
    "relations": {},
    "sect_label": "子初换日 · 23:00"
  },
  "dimensions": [],
  "scores": {"PD": 50, "IDV": 20, "MAS": 55, "UA": 50, "LTO": 75},
  "matches": [],
  "interpretation": {},
  "scoring": {},
  "meta": {},
  "disclaimer": "..."
}
```

### 其他接口

- `GET /api/health`：服务状态、国家数量、排盘程序路径
- `GET /api/countries`：国家数据与维度元信息
- `GET /docs`：FastAPI 自动生成的 OpenAPI 文档

## 八字适配层

`main.py` 中的 `get_bazi_info(birth_time)` 是唯一需要替换的排盘接口。默认实现通过 `bazi_bridge.js` 调用上一阶段的 `bazi-paipan/src/bazi.js`：

```text
FastAPI
  └─ subprocess(node bazi_bridge.js)
       └─ bazi-paipan/src/bazi.js
            └─ lunar-javascript 1.7.8
```

如果你已有自己的 Python 排盘代码，只需要替换 `get_bazi_info`，保持返回结构即可：

```python
def get_bazi_info(birth_time):
    return {
        "pillars": [
            {
                "key": "year",
                "label": "年柱",
                "gan": "庚",
                "zhi": "午",
                "gan_ten_god": "偏印",
                "zhi_ten_gods": ["正财", "正官"],
                "hidden_stems": ["丁", "己"],
                "na_yin": "路旁土",
                "di_shi": "胎",
                "xun_kong": "戌亥"
            },
            # month / day / hour 同结构
        ],
        "visible_ten_gods": ["偏印", "正印", "正财"],
        "branches": ["午", "巳", "午", "未"],
        "day_master": "壬",
        "day_master_element": "水",
        "solar_text": "1990年5月17日 14:30",
        "lunar_text": "一九九〇年四月廿三",
        "zodiac": "马",
        "sect_label": "子初换日 · 23:00",
        "source": "your-bazi-engine",
        "boundary": None
    }
```

关键约定：

- `visible_ten_gods` 只放年、月、时三个天干的十神，不含日主
- `branches` 按年、月、日、时顺序
- 日柱默认使用 `子初换日`（23:00 起换日），与上一阶段排盘程序一致
- 时间统一按北京时间 UTC+8，不做真太阳时校正

## 打分规则

基础分：五维各 **50 分**，最终 `clamp(0, 100)`。

| 维度 | 加分 | 减分 |
| --- | --- | --- |
| 权力距离 PD | 透正官/七杀 +15；地支土旺 +5 | 透伤官 −15 |
| 个人主义 IDV | 透食神/伤官 +15 | 透正印/偏印 −15；三合/三会 −15 |
| 男性气质 MAS | 透正财/偏财 +15；透七杀 +10 | 透食神 −15；透正印 −10 |
| 不确定性规避 UA | 透正官 +15；墓库多 +10；穿害 +5 | 透伤官/偏财 −15；六冲 −15 |
| 长期导向 LTO | 透正财 +15；透正印 +10 | 透偏财 −15；透伤官 −10 |

实现时对“多”的口径做了明确约定：

- “土旺”“墓库多”：地支中辰戌丑未 **≥2 个**时触发一次
- “三合/三会”“六冲”：至少出现 **1 组**时触发一次，不按组数叠乘
- 同一十神规则不因重复出现而重复加分/减分
- 这些权重集中在 `main.py` 的 `calculate_scores()`，方便调整

国家匹配：

```text
distance = sqrt(Σ(user_dim - country_dim)²)
```

按距离升序取 Top 3；`similarity` 只是把距离线性投到 0—100 的展示值，不是概率。

## 国家数据

`data/countries.json` 包含 32 个国家的 PD / IDV / MAS / UA / LTO。数值来自 Hofstede 5-D 公开摘要的**近似整理**，保留整数便于计算，不是 Hofstede Insights 官方数据库的逐国权威快照。

民族国家内部的个体差异远大于国家均值，结果只适合做文化心理学讨论，不能据此判断一个人的文化身份。

## 测试

```powershell
pip install -r requirements-dev.txt
pytest -q
```

当前 9 个测试覆盖：

- 健康检查、静态页、国家数据接口
- 示例命例四柱与五维得分
- 秒输入、非法日期拒绝
- 立春交节分钟透传
- 三合/六冲/墓库关系
- 规则叠加与 0—100 截断
- 欧氏距离排序
- 隐私契约：结果页声明、无 localStorage/sessionStorage/cookie、Uvicorn 访问日志关闭、响应不写 Cookie

另外用 Edge/Chromium 做了交互冒烟：初始空态、提交、雷达图 canvas、国家切换、八字折叠、计分折叠、空时间/秒输入报错，运行时无异常；并实际请求 `run.py` 与 `uvicorn` 启动的服务，确认没有 `POST /api/calc` 访问日志输出。

## 目录结构

```text
culture-radar/
├─ index.html              GitHub Pages 静态入口（正式部署）
├─ .nojekyll               关闭 Jekyll
├─ main.py                 FastAPI 路由、打分、匹配、解释
├─ run.py                  关闭访问日志的本地启动器
├─ bazi_bridge.js          Node 桥接：调用内置/同级排盘程序
├─ Dockerfile              可选 Render/Docker 部署
├─ render.yaml             Render Blueprint
├─ requirements.txt
├─ requirements-dev.txt
├─ data/
│  └─ countries.json       FastAPI 用 32 国数据
├─ vendor/
│  └─ bazi/                FastAPI 部署用排盘核心
├─ static/
│  ├─ index.html           FastAPI 本地/API 入口
│  ├─ data/countries.json  Pages 用 32 国数据
│  ├─ css/styles.css
│  ├─ js/
│  │  ├─ app.js            表单、API/本地引擎、结果渲染
│  │  ├─ local-engine.js   GitHub Pages 浏览器端打分与匹配
│  │  └─ radar.js          ECharts 双雷达图
│  └─ vendor/
│     ├─ echarts.min.js
│     ├─ ECHARTS-LICENSE.txt
│     └─ bazi/             Pages 用排盘核心
├─ tests/test_api.py
└─ docs/                   截图
```

## 许可与声明

- ECharts 5.5.1：Apache License 2.0，见 `static/vendor/ECHARTS-LICENSE.txt`
- 排盘程序：上一阶段 `bazi-paipan` 核心，副本位于 `vendor/bazi/`；`lunar-javascript` MIT，许可见 `vendor/bazi/lunar-javascript.LICENSE`
- 本项目代码可自由修改用于学习与研究

**免责声明：本结果基于文化心理学维度与传统文化符号的结构映射，仅供学术研究与娱乐探索。**
