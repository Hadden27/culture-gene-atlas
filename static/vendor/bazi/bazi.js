/*
 * 四柱排盘核心
 *
 * 历法计算全部交给 lunar-javascript（寿星天文历算法）。
 * 本文件只负责：严格输入校验、把库输出整理成界面数据、标注交节分钟。
 *
 * 运行环境：浏览器（window.BaziCore）或 Node.js（module.exports）
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BaziCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MIN_YEAR = 1900;
  var MAX_YEAR = 2100;
  var ELEMENTS = ['木', '火', '土', '金', '水'];
  var JIE_NAMES = [
    '立春', '惊蛰', '清明', '立夏', '芒种', '小暑',
    '立秋', '白露', '寒露', '立冬', '大雪', '小寒'
  ];
  var PILLAR_KEYS = ['year', 'month', 'day', 'hour'];
  var PILLAR_LABELS = { year: '年柱', month: '月柱', day: '日柱', hour: '时柱' };

  function BaziInputError(message, field) {
    this.name = 'BaziInputError';
    this.message = message;
    this.field = field || null;
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, BaziInputError);
    }
  }
  BaziInputError.prototype = Object.create(Error.prototype);
  BaziInputError.prototype.constructor = BaziInputError;

  function pad2(value) {
    return value < 10 ? '0' + value : String(value);
  }

  function pad4(value) {
    var text = String(value);
    while (text.length < 4) {
      text = '0' + text;
    }
    return text;
  }

  function parseInput(dateText, timeText) {
    var dateString = String(dateText == null ? '' : dateText).trim();
    var timeString = String(timeText == null ? '' : timeText).trim();
    var dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);

    if (!dateMatch) {
      throw new BaziInputError('请选择完整的出生日期（格式 YYYY-MM-DD）。', 'date');
    }

    var year = Number(dateMatch[1]);
    var month = Number(dateMatch[2]);
    var day = Number(dateMatch[3]);

    if (year < MIN_YEAR || year > MAX_YEAR) {
      throw new BaziInputError(
        '目前支持 ' + MIN_YEAR + '—' + MAX_YEAR + ' 年，超出范围的历法数据未经验证。',
        'date'
      );
    }

    if (month < 1 || month > 12 || day < 1 || day > 31) {
      throw new BaziInputError('出生日期不存在，请重新选择。', 'date');
    }

    var utcDate = new Date(Date.UTC(year, month - 1, day));
    if (
      utcDate.getUTCFullYear() !== year ||
      utcDate.getUTCMonth() !== month - 1 ||
      utcDate.getUTCDate() !== day
    ) {
      throw new BaziInputError('出生日期不存在，请检查月份与日期。', 'date');
    }

    if (/:/.test(timeString) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(timeString)) {
      if (/^\d{2}:\d{2}:\d{2}$/.test(timeString)) {
        throw new BaziInputError('时间必须精确到分钟，不能包含秒。', 'time');
      }
      throw new BaziInputError('请输入 24 小时制时间，格式 HH:mm。', 'time');
    }

    var timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeString);
    if (!timeMatch) {
      throw new BaziInputError('请选择完整的出生时间（HH:mm，精确到分钟）。', 'time');
    }

    var hour = Number(timeMatch[1]);
    var minute = Number(timeMatch[2]);

    return {
      year: year,
      month: month,
      day: day,
      hour: hour,
      minute: minute,
      dateText: pad4(year) + '-' + pad2(month) + '-' + pad2(day),
      timeText: pad2(hour) + ':' + pad2(minute),
      dateTimeText:
        pad4(year) + '-' + pad2(month) + '-' + pad2(day) +
        ' ' + pad2(hour) + ':' + pad2(minute)
    };
  }

  /**
   * 将“年-月-日 时:分”整体加减分钟，用 UTC 只做日历进位，
   * 不引入运行机器的本地时区，保证浏览器与 Node 结果一致。
   */
  function addMinutes(input, delta) {
    var date = new Date(
      Date.UTC(input.year, input.month - 1, input.day, input.hour, input.minute + delta)
    );
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes()
    };
  }

  function solarToMs(solar) {
    return Date.UTC(
      solar.getYear(),
      solar.getMonth() - 1,
      solar.getDay(),
      solar.getHour(),
      solar.getMinute(),
      solar.getSecond()
    );
  }

  function formatSolar(solar) {
    return (
      pad4(solar.getYear()) + '-' + pad2(solar.getMonth()) + '-' + pad2(solar.getDay()) +
      ' ' + pad2(solar.getHour()) + ':' + pad2(solar.getMinute()) + ':' + pad2(solar.getSecond())
    );
  }

  function sameMinute(solar, input) {
    return (
      solar.getYear() === input.year &&
      solar.getMonth() === input.month &&
      solar.getDay() === input.day &&
      solar.getHour() === input.hour &&
      solar.getMinute() === input.minute
    );
  }

  function humanDuration(totalMinutes) {
    var minutes = Math.max(0, Math.floor(totalMinutes));
    if (minutes < 1) {
      return '不足 1 分钟';
    }
    var days = Math.floor(minutes / 1440);
    var hours = Math.floor((minutes % 1440) / 60);
    var mins = minutes % 60;
    var parts = [];
    if (days) {
      parts.push(days + ' 天');
    }
    if (hours) {
      parts.push(hours + ' 小时');
    }
    if (mins || (!days && !hours)) {
      parts.push(mins + ' 分');
    }
    return parts.join(' ');
  }

  function getTimeZhiIndex(hour, minute, lib) {
    return lib.LunarUtil.getTimeZhiIndex(pad2(hour) + ':' + pad2(minute));
  }

  function buildPillar(raw, dayGan, lib) {
    var gan = raw.gan;
    var zhi = raw.zhi;
    var ganIndex = lib.LunarUtil.GAN.indexOf(gan) - 1;
    var zhiIndex = lib.LunarUtil.ZHI.indexOf(zhi) - 1;
    var hiddenGans = lib.LunarUtil.ZHI_HIDE_GAN[zhi] || [];
    var isDay = raw.key === 'day';

    return {
      key: raw.key,
      label: PILLAR_LABELS[raw.key],
      gan: gan,
      zhi: zhi,
      ganZhi: gan + zhi,
      ganElement: lib.LunarUtil.WU_XING_GAN[gan],
      zhiElement: lib.LunarUtil.WU_XING_ZHI[zhi],
      yinYang: ganIndex % 2 === 0 ? '阳' : '阴',
      zodiac: lib.LunarUtil.SHENGXIAO[zhiIndex + 1],
      tenGod: isDay ? '日主' : lib.LunarUtil.SHI_SHEN[dayGan + gan],
      hidden: hiddenGans.map(function (hiddenGan) {
        return {
          gan: hiddenGan,
          element: lib.LunarUtil.WU_XING_GAN[hiddenGan],
          tenGod: lib.LunarUtil.SHI_SHEN[dayGan + hiddenGan]
        };
      }),
      naYin: lib.LunarUtil.NAYIN[gan + zhi],
      diShi: raw.diShi,
      xun: raw.xun,
      xunKong: raw.xunKong
    };
  }

  function computeCore(input, lib, sect) {
    if (!lib || !lib.Solar || !lib.LunarUtil) {
      throw new Error('历法库未加载。');
    }

    var solar = lib.Solar.fromYmdHms(
      input.year,
      input.month,
      input.day,
      input.hour,
      input.minute,
      0
    );
    var lunar = solar.getLunar();
    var eight = lunar.getEightChar();
    eight.setSect(sect === 2 ? 2 : 1);

    var dayGan = eight.getDayGan();
    var rawPillars = [
      {
        key: 'year',
        gan: eight.getYearGan(),
        zhi: eight.getYearZhi(),
        diShi: eight.getYearDiShi(),
        xun: eight.getYearXun(),
        xunKong: eight.getYearXunKong()
      },
      {
        key: 'month',
        gan: eight.getMonthGan(),
        zhi: eight.getMonthZhi(),
        diShi: eight.getMonthDiShi(),
        xun: eight.getMonthXun(),
        xunKong: eight.getMonthXunKong()
      },
      {
        key: 'day',
        gan: eight.getDayGan(),
        zhi: eight.getDayZhi(),
        diShi: eight.getDayDiShi(),
        xun: eight.getDayXun(),
        xunKong: eight.getDayXunKong()
      },
      {
        key: 'hour',
        gan: eight.getTimeGan(),
        zhi: eight.getTimeZhi(),
        diShi: eight.getTimeDiShi(),
        xun: eight.getTimeXun(),
        xunKong: eight.getTimeXunKong()
      }
    ];

    var pillars = rawPillars.map(function (raw) {
      return buildPillar(raw, dayGan, lib);
    });

    var pillarMap = {};
    pillars.forEach(function (pillar) {
      pillarMap[pillar.key] = pillar;
    });

    var elementCounts = {};
    ELEMENTS.forEach(function (element) {
      elementCounts[element] = 0;
    });
    pillars.forEach(function (pillar) {
      elementCounts[pillar.ganElement] += 1;
      elementCounts[pillar.zhiElement] += 1;
    });

    var dayPillar = pillarMap.day;
    var birthMs = solarToMs(solar);
    var prevJie = lunar.getPrevJie();
    var nextJie = lunar.getNextJie();
    var prevSolar = prevJie ? prevJie.getSolar() : null;
    var nextSolar = nextJie ? nextJie.getSolar() : null;
    var prevMs = prevSolar ? solarToMs(prevSolar) : birthMs;
    var nextMs = nextSolar ? solarToMs(nextSolar) : birthMs;
    var span = nextMs - prevMs;

    return {
      solar: solar,
      lunar: lunar,
      eight: eight,
      pillars: pillars,
      pillarMap: pillarMap,
      baziText: pillars.map(function (pillar) { return pillar.ganZhi; }).join(' '),
      dayMaster: {
        gan: dayPillar.gan,
        element: dayPillar.ganElement,
        yinYang: dayPillar.yinYang,
        label: dayPillar.yinYang + dayPillar.ganElement + ' · ' + dayPillar.gan
      },
      elementCounts: elementCounts,
      prevJie: prevJie ? {
        name: prevJie.getName(),
        exactText: formatSolar(prevSolar),
        diffMinutes: Math.floor((birthMs - prevMs) / 60000)
      } : null,
      nextJie: nextJie ? {
        name: nextJie.getName(),
        exactText: formatSolar(nextSolar),
        diffMinutes: Math.floor((nextMs - birthMs) / 60000)
      } : null,
      monthProgress: span > 0 ? Math.min(1, Math.max(0, (birthMs - prevMs) / span)) : 0
    };
  }

  /**
   * 检查所选分钟是否跨过“节”的交接时刻。
   * 输入只到分钟，计算固定使用该分钟的第 0 秒；如果节气秒数 > 0，
   * 则同一分钟内稍晚出生的人可能已经进入下一月柱（立春还涉及年柱）。
   */
  function findBoundary(input, lunar, lib, sect) {
    var table = lunar.getJieQiTable();
    var hit = null;

    for (var i = 0; i < JIE_NAMES.length; i += 1) {
      var name = JIE_NAMES[i];
      var solar = table[name];
      if (solar && sameMinute(solar, input)) {
        hit = { name: name, solar: solar };
        break;
      }
    }

    if (!hit) {
      return null;
    }

    var boundarySecond = hit.solar.getSecond();
    var primaryText = input.timeText + ':00';
    var thresholdText;
    if (boundarySecond === 0) {
      thresholdText = primaryText;
    } else if (boundarySecond < 59) {
      thresholdText = input.timeText + ':' + pad2(boundarySecond + 1);
    } else {
      var next = addMinutes(input, 1);
      thresholdText = pad2(next.hour) + ':' + pad2(next.minute) + ':00';
    }
    var result = {
      name: hit.name,
      exactText: formatSolar(hit.solar),
      minuteText: input.timeText,
      second: boundarySecond,
      primaryAt: primaryText,
      thresholdText: thresholdText,
      primaryPillars: null,
      alternateAt: null,
      alternatePillars: null,
      changed: []
    };

    var primary = computeCore(input, lib, sect);
    result.primaryPillars = primary.baziText;

    if (boundarySecond === 0) {
      return result;
    }

    var afterInput = addMinutes(input, 1);
    var after = computeCore(afterInput, lib, sect);
    var changed = PILLAR_KEYS.filter(function (key) {
      return after.pillarMap[key].ganZhi !== primary.pillarMap[key].ganZhi;
    });

    if (changed.length) {
      result.alternateAt =
        pad2(afterInput.hour) + ':' + pad2(afterInput.minute) + ':00';
      result.alternatePillars = after.baziText;
      result.changed = changed;
    }

    return result;
  }

  function buildYun(eight, gender, currentYear) {
    if (gender !== 'male' && gender !== 'female') {
      return null;
    }

    var yun = eight.getYun(gender === 'male' ? 1 : 0, 2);
    var startSolar = yun.getStartSolar();
    var startText = [
      yun.getStartYear() ? yun.getStartYear() + ' 年' : '',
      yun.getStartMonth() ? yun.getStartMonth() + ' 个月' : '',
      yun.getStartDay() ? yun.getStartDay() + ' 天' : '',
      yun.getStartHour() ? yun.getStartHour() + ' 小时' : ''
    ].filter(Boolean).join(' ');

    var list = yun.getDaYun(9).filter(function (item) {
      return item.getIndex() > 0;
    }).map(function (item) {
      var ganZhi = item.getGanZhi();
      var isCurrent = currentYear != null &&
        currentYear >= item.getStartYear() &&
        currentYear <= item.getEndYear();

      return {
        index: item.getIndex(),
        ganZhi: ganZhi,
        gan: ganZhi.charAt(0),
        zhi: ganZhi.charAt(1),
        ganElement: null,
        zhiElement: null,
        startYear: item.getStartYear(),
        endYear: item.getEndYear(),
        startAge: item.getStartAge(),
        endAge: item.getEndAge(),
        current: isCurrent
      };
    });

    return {
      forward: yun.isForward(),
      direction: yun.isForward() ? '顺排' : '逆排',
      startText: startText || '出生即起运',
      startSolarText: formatSolar(startSolar),
      list: list
    };
  }

  function computeChart(options, lib) {
    var opts = options || {};
    var input = parseInput(opts.dateText, opts.timeText);
    var sect = Number(opts.sect) === 2 ? 2 : 1;
    var gender = opts.gender === 'male' || opts.gender === 'female' ? opts.gender : null;
    var currentYear = opts.currentYear != null && Number.isFinite(Number(opts.currentYear))
      ? Number(opts.currentYear)
      : null;

    var core = computeCore(input, lib, sect);
    var boundary = findBoundary(input, core.lunar, lib, sect);
    var dayun = buildYun(core.eight, gender, currentYear);

    if (dayun) {
      dayun.list.forEach(function (item) {
        item.ganElement = lib.LunarUtil.WU_XING_GAN[item.gan];
        item.zhiElement = lib.LunarUtil.WU_XING_ZHI[item.zhi];
      });
    }

    return {
      input: input,
      sect: sect,
      sectLabel: sect === 1 ? '子初换日 · 23:00' : '晚子时 · 00:00',
      gender: gender,
      genderLabel: gender === 'male' ? '男命' : gender === 'female' ? '女命' : '未选性别',
      baziText: core.baziText,
      pillars: core.pillars,
      dayMaster: core.dayMaster,
      elementCounts: core.elementCounts,
      lunarText: core.lunar.toString(),
      lunarYearText:
        core.lunar.getYearInChinese() + '年' +
        core.lunar.getMonthInChinese() + '月' +
        core.lunar.getDayInChinese(),
      zodiac: core.lunar.getYearShengXiaoExact(),
      xingZuo: core.solar.getXingZuo() + '座',
      weekText: '星期' + core.solar.getWeekInChinese(),
      solarText:
        input.year + '年' + input.month + '月' + input.day + '日 ' +
        input.timeText,
      prevJie: core.prevJie,
      nextJie: core.nextJie,
      monthProgress: core.monthProgress,
      boundary: boundary,
      dayun: dayun
    };
  }

  return {
    MIN_YEAR: MIN_YEAR,
    MAX_YEAR: MAX_YEAR,
    ELEMENTS: ELEMENTS,
    BaziInputError: BaziInputError,
    parseInput: parseInput,
    addMinutes: addMinutes,
    humanDuration: humanDuration,
    computeChart: computeChart
  };
});
