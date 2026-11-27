# Third-Party Notices

## ECharts 5.5.1

- Project: https://github.com/apache/echarts
- License: Apache License 2.0
- Vendored file: `static/vendor/echarts.min.js`
- Full license text: `static/vendor/ECHARTS-LICENSE.txt`

ECharts is used for the five-dimension radar chart, including the user and country overlays.

## bazi-paipan / lunar-javascript

- Project: https://github.com/6tail/lunar-javascript
- License: MIT
- The culture-radar backend invokes the previous `bazi-paipan` core through `bazi_bridge.js`.
- A self-contained copy is vendored at `vendor/bazi/bazi.js` and `vendor/bazi/lunar.js` for Docker/Render deployment.
- Full MIT license: `vendor/bazi/lunar-javascript.LICENSE`

The solar-term and Four Pillars calculations are performed by that existing program. This project only maps the returned ten gods and branch relationships to cultural dimensions.

## Country data

`data/countries.json` contains rounded, illustrative five-dimension scores based on public summaries of Geert Hofstede's cultural dimensions model. It is not a complete or authoritative Hofstede Insights dataset. The values are used only for the demonstration matching algorithm.
