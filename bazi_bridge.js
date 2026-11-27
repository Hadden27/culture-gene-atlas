'use strict';

/**
 * Bridge from the FastAPI backend to the bazi-paipan program generated earlier.
 *
 * stdin : {"dateText":"1990-05-17","timeText":"14:30"}
 * stdout: JSON consumed by get_bazi_info() in main.py
 *
 * The bridge does not reimplement calendar logic. It calls the existing
 * BaziCore.computeChart() and lunar-javascript. It prefers the vendored copy
 * in ./vendor/bazi (for deployment), then the sibling ../bazi-paipan.
 */

const path = require('node:path');

const localBaziDir = path.join(__dirname, 'vendor', 'bazi');
const siblingBaziDir = path.resolve(__dirname, '..', 'bazi-paipan');
const candidates = [];

if (process.env.BAZI_PROJECT_DIR) {
  candidates.push({
    name: 'BAZI_PROJECT_DIR',
    core: path.join(process.env.BAZI_PROJECT_DIR, 'src', 'bazi.js'),
    lib: path.join(process.env.BAZI_PROJECT_DIR, 'node_modules', 'lunar-javascript')
  });
}

// Docker/Render uses the vendored copy so deployment does not need the
// sibling bazi-paipan/node_modules tree.
candidates.push({
  name: 'vendored bazi-paipan core',
  core: path.join(localBaziDir, 'bazi.js'),
  lib: path.join(localBaziDir, 'lunar.js')
});

candidates.push({
  name: 'sibling bazi-paipan',
  core: path.join(siblingBaziDir, 'src', 'bazi.js'),
  lib: path.join(siblingBaziDir, 'node_modules', 'lunar-javascript')
});

let core;
let lunarLib;
let lastError;
for (const candidate of candidates) {
  try {
    core = require(candidate.core);
    lunarLib = require(candidate.lib);
    break;
  } catch (error) {
    lastError = error;
  }
}

if (!core || !lunarLib) {
  process.stdout.write(
    JSON.stringify({
      error:
        '无法加载排盘程序。请确认 vendor/bazi 存在，或让 bazi-paipan 与 ' +
        'culture-radar 位于同一目录，或设置 BAZI_PROJECT_DIR。原始错误：' +
        (lastError ? lastError.message : 'unknown')
    })
  );
  process.exit(2);
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let input = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      input += chunk;
    });
    process.stdin.on('end', () => resolve(input));
    process.stdin.on('error', reject);
  });
}

function buildResponse(chart) {
  const pillars = chart.pillars.map((pillar) => ({
    key: pillar.key,
    label: pillar.label,
    gan: pillar.gan,
    zhi: pillar.zhi,
    gan_ten_god: pillar.key === 'day' ? '日主' : pillar.tenGod,
    zhi_ten_gods: pillar.hidden.map((item) => item.tenGod),
    hidden_stems: pillar.hidden.map((item) => item.gan),
    na_yin: pillar.naYin,
    di_shi: pillar.diShi,
    xun_kong: pillar.xunKong
  }));

  return {
    pillars,
    visible_ten_gods: pillars
      .filter((pillar) => pillar.key !== 'day')
      .map((pillar) => pillar.gan_ten_god),
    branches: chart.pillars.map((pillar) => pillar.zhi),
    day_master: chart.dayMaster.gan,
    day_master_element: chart.dayMaster.element,
    solar_text: chart.solarText,
    lunar_text: chart.lunarText,
    zodiac: chart.zodiac,
    sect_label: chart.sectLabel,
    source: 'bazi-paipan/src/bazi.js + lunar-javascript 1.7.8',
    boundary: chart.boundary
  };
}

(async () => {
  try {
    const raw = await readStdin();
    const payload = JSON.parse(raw || '{}');
    if (!payload.dateText || !payload.timeText) {
      throw new Error('缺少 dateText 或 timeText');
    }

    const chart = core.computeChart(
      {
        dateText: payload.dateText,
        timeText: payload.timeText,
        gender: null,
        sect: 1,
        currentYear: null
      },
      lunarLib
    );

    process.stdout.write(JSON.stringify(buildResponse(chart)));
  } catch (error) {
    process.stdout.write(JSON.stringify({ error: error.message }));
    process.exitCode = 2;
  }
})();
