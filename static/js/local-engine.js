/*
 * Browser-only engine for the GitHub Pages deployment.
 *
 * It mirrors main.py's scoring/matching/interpretation behavior and calls the
 * existing bazi-paipan browser core (vendor/bazi/bazi.js + lunar.js) directly.
 * No user input leaves the browser in this mode.
 */
(function (global) {
  'use strict';

  var DIMENSIONS = [
    ['PD', '权力距离'],
    ['IDV', '个人主义'],
    ['MAS', '男性气质'],
    ['UA', '不确定性规避'],
    ['LTO', '长期导向']
  ];
  var KEYS = DIMENSIONS.map(function (item) { return item[0]; });
  var LABELS = {};
  DIMENSIONS.forEach(function (item) { LABELS[item[0]] = item[1]; });

  var BASE_SCORE = 50;
  var DISCLAIMER =
    '本结果基于文化心理学维度与传统文化符号的结构映射，仅供学术研究与娱乐探索。';
  var DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
  var TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

  var SAN_HE = [
    ['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']
  ];
  var SAN_HUI = [
    ['寅', '卯', '辰'], ['巳', '午', '未'], ['申', '酉', '戌'], ['亥', '子', '丑']
  ];
  var CHONG = [
    ['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']
  ];
  var CHUAN_HAI = [
    ['子', '未'], ['丑', '午'], ['寅', '巳'], ['卯', '辰'], ['申', '亥'], ['酉', '戌']
  ];
  var TOMBS = { 辰: true, 戌: true, 丑: true, 未: true };

  var DIMENSION_COPY = {
    PD: {
      high: '你更容易接受层级、角色与权责差异，倾向于用清晰边界换取协作效率。',
      low: '你偏好扁平、协商式的权力关系，对不对称权威更敏感。',
      mid: '你对权力差距的态度较有弹性：需要时能接受层级，也会争取协商空间。'
    },
    IDV: {
      high: '你更重视个人选择、边界与自我表达，决策时会先问“我想要什么”。',
      low: '你更重视群体归属、关系网络与共同体的稳定，决策时会先问“我们是否稳妥”。',
      mid: '你在个人主张与群体协调之间保持平衡，会依据场景切换重心。'
    },
    MAS: {
      high: '你更看重成就、竞争与可量化的结果，沟通风格通常偏直接。',
      low: '你更看重关怀、生活质量与合作氛围，倾向于用更含蓄的方式处理冲突。',
      mid: '你在结果导向与关系照顾之间保持中段，既能竞争，也愿意让步。'
    },
    UA: {
      high: '你对模糊与不确定性较敏感，偏好规则、流程和可预期的安排。',
      low: '你能容忍模糊与即兴，愿意在信息不完整时先行动、再修正。',
      mid: '你对不确定性的耐受度适中：既需要一定秩序，也保留临场调整的空间。'
    },
    LTO: {
      high: '你更愿意为长期回报延迟满足，重视积累、韧性与未来布局。',
      low: '你更关注当下确定性与传统的延续，倾向于先解决眼前问题。',
      mid: '你在长期投入与当下回报之间寻找平衡，不会把任何一端推到极端。'
    }
  };

  var countryPayload = null;

  function parseInput(birthTime, gender) {
    var match = /^([0-9]{4}-[0-9]{2}-[0-9]{2}) ([0-2][0-9]:[0-5][0-9])$/.exec(
      String(birthTime || '').trim()
    );
    if (!match) {
      throw new Error('出生时间必须为 YYYY-MM-DD HH:mm，且精确到分钟，不能包含秒');
    }
    var dateText = match[1];
    var timeText = match[2];
    if (!DATE_RE.test(dateText) || !TIME_RE.test(timeText)) {
      throw new Error('出生时间格式不正确，请精确到分钟');
    }
    var parts = dateText.split('-').map(Number);
    var timeParts = timeText.split(':').map(Number);
    var check = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    if (
      parts[0] < 1900 ||
      parts[0] > 2100 ||
      check.getUTCFullYear() !== parts[0] ||
      check.getUTCMonth() !== parts[1] - 1 ||
      check.getUTCDate() !== parts[2]
    ) {
      throw new Error('日期不存在，或超出 1900—2100 年范围');
    }
    return {
      dateText: dateText,
      timeText: timeText,
      birth_time: dateText + ' ' + timeText,
      gender: gender === 'male' ? 'male' : 'female'
    };
  }

  function includesAll(branches, group) {
    return group.every(function (item) { return branches.indexOf(item) >= 0; });
  }

  function pairMatches(branches, pair) {
    return branches.indexOf(pair[0]) >= 0 && branches.indexOf(pair[1]) >= 0;
  }

  function analyzeBranches(branches) {
    var sanhe = SAN_HE.filter(function (group) {
      return includesAll(branches, group);
    }).map(function (group) { return group.join(''); });
    var sanhui = SAN_HUI.filter(function (group) {
      return includesAll(branches, group);
    }).map(function (group) { return group.join(''); });
    var chong = CHONG.filter(function (pair) {
      return pairMatches(branches, pair);
    }).map(function (pair) { return pair.join(''); });
    var chuanHai = CHUAN_HAI.filter(function (pair) {
      return pairMatches(branches, pair);
    }).map(function (pair) { return pair.join(''); });
    var tombs = branches.filter(function (branch) { return TOMBS[branch]; });

    var labels = [];
    if (sanhe.length) labels.push('三合 ' + sanhe.join('、'));
    if (sanhui.length) labels.push('三会 ' + sanhui.join('、'));
    if (chong.length) labels.push('六冲 ' + chong.join('、'));
    if (chuanHai.length) labels.push('穿害 ' + chuanHai.join('、'));
    if (tombs.length >= 2) labels.push('墓库 ' + tombs.join('、'));

    return {
      branch_text: branches.join(''),
      sanhe: sanhe,
      sanhui: sanhui,
      chong: chong,
      chuan_hai: chuanHai,
      tombs: tombs,
      earth_count: tombs.length,
      labels: labels
    };
  }

  function clamp(score) {
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  function calculateScores(bazi) {
    var gods = {};
    (bazi.visible_ten_gods || []).forEach(function (god) { gods[god] = true; });
    var relations = analyzeBranches(bazi.branches || []);
    var raw = {};
    KEYS.forEach(function (key) { raw[key] = BASE_SCORE; });
    var contributions = [];

    function has() {
      return Array.prototype.slice.call(arguments).some(function (god) {
        return Boolean(gods[god]);
      });
    }

    function add(key, delta, reason) {
      raw[key] += delta;
      contributions.push({
        dimension: key,
        label: LABELS[key],
        delta: delta,
        reason: reason
      });
    }

    if (has('正官', '七杀')) add('PD', 15, '天干透正官/七杀');
    if (has('伤官')) add('PD', -15, '天干透伤官');
    if (relations.earth_count >= 2) {
      add('PD', 5, '地支土旺（' + relations.earth_count + ' 个辰戌丑未）');
    }

    if (has('食神', '伤官')) add('IDV', 15, '天干透食神/伤官');
    if (has('正印', '偏印')) add('IDV', -15, '天干透正印/偏印');
    if (relations.sanhe.length || relations.sanhui.length) {
      add(
        'IDV',
        -15,
        '地支三合/三会：' + relations.sanhe.concat(relations.sanhui).join('、')
      );
    }

    if (has('正财', '偏财')) add('MAS', 15, '天干透正财/偏财');
    if (has('七杀')) add('MAS', 10, '天干透七杀');
    if (has('食神')) add('MAS', -15, '天干透食神');
    if (has('正印')) add('MAS', -10, '天干透正印');

    if (has('正官')) add('UA', 15, '天干透正官');
    if (relations.tombs.length >= 2) {
      add('UA', 10, '地支墓库多（' + relations.tombs.length + ' 个）');
    }
    if (has('伤官', '偏财')) add('UA', -15, '天干透伤官/偏财');
    if (relations.chong.length) {
      add('UA', -15, '地支六冲：' + relations.chong.join('、'));
    }
    if (relations.chuan_hai.length) {
      add('UA', 5, '地支穿害：' + relations.chuan_hai.join('、'));
    }

    if (has('正财')) add('LTO', 15, '天干透正财');
    if (has('正印')) add('LTO', 10, '天干透正印');
    if (has('偏财')) add('LTO', -15, '天干透偏财');
    if (has('伤官')) add('LTO', -10, '天干透伤官');

    var scores = {};
    var rawScores = {};
    KEYS.forEach(function (key) {
      scores[key] = clamp(raw[key]);
      rawScores[key] = Math.round(raw[key]);
    });

    return {
      base: BASE_SCORE,
      raw_scores: rawScores,
      scores: scores,
      contributions: contributions,
      relations: relations
    };
  }

  function loadCountries() {
    if (countryPayload) {
      return Promise.resolve(countryPayload);
    }
    return fetch('static/data/countries.json').then(function (response) {
      if (!response.ok) throw new Error('国家维度数据加载失败');
      return response.json();
    }).then(function (payload) {
      countryPayload = payload;
      return payload;
    });
  }

  function matchCountries(scores, countries) {
    var maxDistance = 100 * Math.sqrt(KEYS.length);
    var matches = countries.map(function (country) {
      var sum = 0;
      KEYS.forEach(function (key) {
        var diff = Number(scores[key]) - Number(country[key]);
        sum += diff * diff;
      });
      var distance = Math.sqrt(sum);
      var record = Object.assign({}, country);
      record.distance = Math.round(distance * 100) / 100;
      record.similarity = Math.round(Math.max(0, 100 * (1 - distance / maxDistance)) * 10) / 10;
      return record;
    });
    matches.sort(function (a, b) {
      return a.distance === b.distance
        ? a.name.localeCompare(b.name)
        : a.distance - b.distance;
    });
    return matches.slice(0, 3);
  }

  function scoreLevel(score) {
    if (score >= 65) return 'high';
    if (score <= 35) return 'low';
    return 'mid';
  }

  function levelLabel(level) {
    return { high: '偏高', low: '偏低', mid: '居中' }[level];
  }

  function buildInterpretation(scores, matches) {
    var notes = KEYS.map(function (key) {
      var level = scoreLevel(scores[key]);
      return {
        key: key,
        label: LABELS[key],
        score: scores[key],
        level: level,
        level_label: levelLabel(level),
        text: DIMENSION_COPY[key][level]
      };
    });

    var highNotes = notes.filter(function (note) { return note.level === 'high'; })
      .sort(function (a, b) { return b.score - a.score; });
    var lowNotes = notes.filter(function (note) { return note.level === 'low'; })
      .sort(function (a, b) { return a.score - b.score; });
    var headline;

    if (highNotes.length) {
      headline = '在这套映射里，你最突出的文化倾向是「' + highNotes[0].label + '」。';
    } else if (lowNotes.length) {
      headline = '在这套映射里，你最明显的取向是「' + lowNotes[0].label + '」偏低。';
    } else {
      headline = '你的五维分布整体居中，文化取向更像一组可随情境调整的坐标。';
    }
    if (lowNotes.length) {
      headline += ' 同时，「' + lowNotes[0].label + '」处于低分区间。';
    } else if (highNotes.length > 1) {
      headline += ' 「' + highNotes[1].label + '」也处于高位。';
    }

    var country = matches[0];
    var gaps = KEYS.map(function (key) {
      return {
        key: key,
        value: Math.abs(scores[key] - Number(country[key]))
      };
    }).sort(function (a, b) { return b.value - a.value; });
    var gap = gaps[0];
    var matchNote =
      '你的五维坐标最接近 ' + country.name + '；' +
      '差异最大的是「' + LABELS[gap.key] + '」' +
      '（你 ' + scores[gap.key] + ' / 对方 ' + country[gap.key] +
      '，相差 ' + gap.value + ' 分）。' +
      '国家匹配只表示维度距离，不代表文化身份判断。';

    return { headline: headline, match_note: matchNote, notes: notes };
  }

  function buildBazi(chart) {
    var pillars = chart.pillars.map(function (pillar) {
      return {
        key: pillar.key,
        label: pillar.label,
        gan: pillar.gan,
        zhi: pillar.zhi,
        gan_ten_god: pillar.key === 'day' ? '日主' : pillar.tenGod,
        zhi_ten_gods: pillar.hidden.map(function (item) { return item.tenGod; }),
        hidden_stems: pillar.hidden.map(function (item) { return item.gan; }),
        na_yin: pillar.naYin,
        di_shi: pillar.diShi,
        xun_kong: pillar.xunKong
      };
    });

    return {
      pillars: pillars,
      visible_ten_gods: pillars.filter(function (pillar) {
        return pillar.key !== 'day';
      }).map(function (pillar) { return pillar.gan_ten_god; }),
      branches: chart.pillars.map(function (pillar) { return pillar.zhi; }),
      day_master: chart.dayMaster.gan,
      day_master_element: chart.dayMaster.element,
      solar_text: chart.solarText,
      lunar_text: chart.lunarText,
      zodiac: chart.zodiac,
      sect_label: chart.sectLabel,
      source: 'bazi-paipan (browser) + lunar-javascript 1.7.8',
      boundary: chart.boundary
    };
  }

  function calculate(request) {
    var input;
    try {
      input = parseInput(request.birth_time, request.gender);
    } catch (error) {
      return Promise.reject(error);
    }

    return loadCountries().then(function (payload) {
      if (!global.BaziCore || !global.Solar || !global.LunarUtil) {
        throw new Error('排盘核心未加载，请刷新页面重试');
      }

      var chart = global.BaziCore.computeChart(
        {
          dateText: input.dateText,
          timeText: input.timeText,
          gender: null,
          sect: 1,
          currentYear: null
        },
        {
          Solar: global.Solar,
          LunarUtil: global.LunarUtil
        }
      );

      var bazi = buildBazi(chart);
      var scoring = calculateScores(bazi);
      var scores = scoring.scores;
      var matches = matchCountries(scores, payload.countries);
      var interpretation = buildInterpretation(scores, matches);

      return {
        input: {
          birth_time: input.birth_time,
          gender: input.gender,
          gender_label: input.gender === 'male' ? '男' : '女',
          timezone: 'Asia/Shanghai (UTC+8)'
        },
        bazi: Object.assign({}, bazi, { relations: scoring.relations }),
        dimensions: DIMENSIONS.map(function (item) {
          var key = item[0];
          var level = scoreLevel(scores[key]);
          return {
            key: key,
            label: item[1],
            score: scores[key],
            level: level,
            level_label: levelLabel(level)
          };
        }),
        scores: scores,
        matches: matches,
        interpretation: interpretation,
        scoring: {
          version: 'rule-v1',
          base: scoring.base,
          raw_scores: scoring.raw_scores,
          contributions: scoring.contributions
        },
        meta: {
          country_data: payload.meta || {},
          algorithm: 'Euclidean distance on PD/IDV/MAS/UA/LTO',
          bazi_source: bazi.source
        },
        disclaimer: DISCLAIMER
      };
    });
  }

  global.CultureLocal = {
    calculate: calculate,
    analyzeBranches: analyzeBranches,
    calculateScores: calculateScores
  };
})(window);
