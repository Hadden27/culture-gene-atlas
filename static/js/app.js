(function () {
  'use strict';

  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  var DIMENSION_LABELS = {
    PD: '权力距离',
    IDV: '个人主义',
    MAS: '男性气质',
    UA: '不确定性规避',
    LTO: '长期导向'
  };
  var DEMO = {
    date: '1990-05-17',
    time: '14:30',
    gender: 'female'
  };

  var state = {
    data: null,
    selectedCountry: 0,
    loading: false
  };

  var els = {
    form: document.getElementById('calc-form'),
    date: document.getElementById('birth-date'),
    time: document.getElementById('birth-time'),
    dateError: document.getElementById('date-error'),
    timeError: document.getElementById('time-error'),
    formError: document.getElementById('form-error'),
    submit: document.getElementById('submit-button'),
    submitLabel: document.querySelector('.submit-label'),
    demo: document.getElementById('demo-button'),
    empty: document.getElementById('empty-state'),
    result: document.getElementById('result'),
    resultMeta: document.getElementById('result-meta'),
    scoreStrip: document.getElementById('score-strip'),
    countrySelector: document.getElementById('country-selector'),
    matchesGrid: document.getElementById('matches-grid'),
    radar: document.getElementById('radar-chart'),
    radarFallback: document.getElementById('radar-fallback'),
    legendCountry: document.getElementById('legend-country'),
    interpretationHeadline: document.getElementById('interpretation-headline'),
    interpretationMatch: document.getElementById('interpretation-match'),
    notesGrid: document.getElementById('notes-grid'),
    baziMeta: document.getElementById('bazi-meta'),
    pillars: document.getElementById('pillars'),
    baziFoot: document.getElementById('bazi-foot'),
    scoringBody: document.getElementById('scoring-body'),
    copy: document.getElementById('copy-button'),
    print: document.getElementById('print-button'),
    dataNote: document.getElementById('data-note')
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[char];
    });
  }

  function setFieldError(field, message) {
    var input = field === 'date' ? els.date : els.time;
    var error = field === 'date' ? els.dateError : els.timeError;
    input.setAttribute('aria-invalid', 'true');
    var shell = input.closest('.input-shell');
    if (shell) {
      shell.classList.add('has-error');
    }
    error.textContent = message;
  }

  function clearFieldError(field) {
    var input = field === 'date' ? els.date : els.time;
    var error = field === 'date' ? els.dateError : els.timeError;
    input.removeAttribute('aria-invalid');
    var shell = input.closest('.input-shell');
    if (shell) {
      shell.classList.remove('has-error');
    }
    error.textContent = '';
  }

  function clearErrors() {
    clearFieldError('date');
    clearFieldError('time');
    els.formError.textContent = '';
  }

  function validateForm() {
    clearErrors();
    var valid = true;
    var firstInvalid = null;
    var dateText = els.date.value;
    var timeText = els.time.value;

    if (!dateText || !DATE_RE.test(dateText)) {
      setFieldError('date', '请选择完整的出生日期。');
      valid = false;
      firstInvalid = firstInvalid || els.date;
    } else {
      var year = Number(dateText.slice(0, 4));
      var month = Number(dateText.slice(5, 7));
      var day = Number(dateText.slice(8, 10));
      var check = new Date(Date.UTC(year, month - 1, day));
      if (
        year < 1900 ||
        year > 2100 ||
        check.getUTCFullYear() !== year ||
        check.getUTCMonth() !== month - 1 ||
        check.getUTCDate() !== day
      ) {
        setFieldError('date', '日期不存在，或超出 1900—2100 年范围。');
        valid = false;
        firstInvalid = firstInvalid || els.date;
      }
    }

    if (!timeText) {
      setFieldError('time', '请选择出生时间。');
      valid = false;
      firstInvalid = firstInvalid || els.time;
    } else if (/^\d{2}:\d{2}:\d{2}$/.test(timeText)) {
      setFieldError('time', '时间只到分钟，不能包含秒。');
      valid = false;
      firstInvalid = firstInvalid || els.time;
    } else if (!TIME_RE.test(timeText)) {
      setFieldError('time', '请输入 24 小时制时间，格式 HH:mm。');
      valid = false;
      firstInvalid = firstInvalid || els.time;
    }

    if (firstInvalid) {
      firstInvalid.focus();
    }
    return valid;
  }

  function getGender() {
    var checked = document.querySelector('input[name="gender"]:checked');
    return checked ? checked.value : 'female';
  }

  function setLoading(loading) {
    state.loading = loading;
    els.submit.disabled = loading;
    els.submit.classList.toggle('is-loading', loading);
    els.submitLabel.textContent = loading ? '正在排盘，请稍等' : '生成我的文化雷达图';
  }

  function formatError(payload) {
    if (!payload) {
      return '请求失败，请稍后再试。';
    }
    if (typeof payload.detail === 'string') {
      return payload.detail;
    }
    if (Array.isArray(payload.detail)) {
      return payload.detail
        .map(function (item) {
          return item.msg || item.message || '';
        })
        .filter(Boolean)
        .join('；');
    }
    return payload.message || '请求失败，请稍后再试。';
  }

  async function submitForm(event) {
    if (event) {
      event.preventDefault();
    }
    if (state.loading || !validateForm()) {
      return;
    }

    setLoading(true);
    els.formError.textContent = '';

    try {
      var request = {
        birth_time: els.date.value + ' ' + els.time.value,
        gender: getGender()
      };
      var payload;

      if (window.CultureLocal && typeof window.CultureLocal.calculate === 'function') {
        // GitHub Pages mode: calculate entirely in the browser.
        payload = await window.CultureLocal.calculate(request);
      } else {
        var response = await fetch('/api/calc', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request)
        });
        payload = await response.json().catch(function () {
          return null;
        });
        if (!response.ok) {
          throw new Error(formatError(payload));
        }
      }

      state.data = payload;
      state.selectedCountry = 0;
      render(payload);
      els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      els.formError.textContent = error.message || '网络异常，请稍后再试。';
    } finally {
      setLoading(false);
    }
  }

  function render(data) {
    els.empty.hidden = true;
    els.result.hidden = false;
    els.resultMeta.textContent =
      data.input.birth_time +
      ' · ' +
      data.input.gender_label +
      ' · ' +
      data.input.timezone +
      ' · ' +
      data.bazi.sect_label;

    document.title = data.interpretation.headline + ' · 文化基因图谱';
    els.dataNote.textContent =
      data.meta.country_data.note || '国家维度数据为近似整理，仅用于演示';

    renderScores(data.dimensions);
    renderSelector(data.matches);
    renderMatches(data.matches);
    renderInterpretation(data.interpretation);
    renderBazi(data.bazi);
    renderScoring(data.scoring);
    selectCountry(0, true);

    window.setTimeout(function () {
      if (window.CultureRadar) {
        window.CultureRadar.resize();
      }
    }, 80);
  }

  function renderScores(dimensions) {
    els.scoreStrip.innerHTML = dimensions
      .map(function (dimension) {
        return (
          '<div class="score-cell">' +
          '<div class="score-cell-top">' +
          '<span class="score-label">' +
          escapeHtml(dimension.label) +
          '</span>' +
          '<span class="score-value">' +
          dimension.score +
          '</span>' +
          '</div>' +
          '<div class="score-bar"><span style="width:' +
          Math.max(0, Math.min(100, dimension.score)) +
          '%"></span></div>' +
          '</div>'
        );
      })
      .join('');
  }

  function renderSelector(matches) {
    els.countrySelector.innerHTML = matches
      .map(function (country, index) {
        return (
          '<button class="country-chip' +
          (index === 0 ? ' is-active' : '') +
          '" type="button" data-country-index="' +
          index +
          '" aria-pressed="' +
          (index === 0 ? 'true' : 'false') +
          '">' +
          '<span class="chip-code">' +
          escapeHtml(country.code) +
          '</span>' +
          '<span>' +
          escapeHtml(country.name) +
          '</span>' +
          '<span class="chip-similarity">' +
          country.similarity +
          '%</span>' +
          '</button>'
        );
      })
      .join('');

    Array.prototype.forEach.call(
      els.countrySelector.querySelectorAll('[data-country-index]'),
      function (button) {
        button.addEventListener('click', function () {
          selectCountry(Number(button.dataset.countryIndex));
        });
      }
    );
  }

  function renderMatches(matches) {
    els.matchesGrid.innerHTML = matches
      .map(function (country, index) {
        return (
          '<button class="match-card' +
          (index === 0 ? ' is-active' : '') +
          '" type="button" data-match-index="' +
          index +
          '" aria-pressed="' +
          (index === 0 ? 'true' : 'false') +
          '">' +
          '<div class="match-topline">' +
          '<span class="match-rank">TOP ' +
          (index + 1) +
          '</span>' +
          '<span class="match-similarity">' +
          country.similarity +
          '% 接近</span>' +
          '</div>' +
          '<div class="match-identity">' +
          '<span class="match-flag">' +
          escapeHtml(country.code) +
          '</span>' +
          '<span class="match-name">' +
          escapeHtml(country.name) +
          '<small>' +
          escapeHtml(country.name_en) +
          ' · ' +
          escapeHtml(country.region) +
          '</small></span>' +
          '</div>' +
          '<div class="match-meta">' +
          '<span>欧氏距离 ' +
          country.distance +
          '</span>' +
          '<span>PD ' +
          country.PD +
          ' · IDV ' +
          country.IDV +
          ' · LTO ' +
          country.LTO +
          '</span>' +
          '</div>' +
          '</button>'
        );
      })
      .join('');

    Array.prototype.forEach.call(
      els.matchesGrid.querySelectorAll('[data-match-index]'),
      function (button) {
        button.addEventListener('click', function () {
          selectCountry(Number(button.dataset.matchIndex));
        });
      }
    );
  }

  function selectCountry(index, redraw) {
    if (!state.data) {
      return;
    }
    var matches = state.data.matches;
    var country = matches[index];
    if (!country) {
      return;
    }
    state.selectedCountry = index;

    Array.prototype.forEach.call(
      els.countrySelector.querySelectorAll('[data-country-index]'),
      function (button) {
        var active = Number(button.dataset.countryIndex) === index;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    );
    Array.prototype.forEach.call(
      els.matchesGrid.querySelectorAll('[data-match-index]'),
      function (button) {
        var active = Number(button.dataset.matchIndex) === index;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    );

    els.legendCountry.textContent = country.name;
    if (redraw === false) {
      return;
    }

    if (!window.CultureRadar || !window.echarts) {
      els.radarFallback.hidden = false;
      return;
    }

    var instance = window.CultureRadar.render(
      els.radar,
      state.data.scores,
      country,
      country.name
    );
    els.radarFallback.hidden = Boolean(instance);
  }

  function renderInterpretation(interpretation) {
    els.interpretationHeadline.textContent = interpretation.headline;
    els.interpretationMatch.textContent = interpretation.match_note;
    els.notesGrid.innerHTML = interpretation.notes
      .map(function (note) {
        return (
          '<article class="note-card">' +
          '<div class="note-topline">' +
          '<span class="note-label">' +
          escapeHtml(note.label) +
          '<span class="note-level note-level--' +
          escapeHtml(note.level) +
          '">' +
          escapeHtml(note.level_label) +
          '</span></span>' +
          '<span class="note-score">' +
          note.score +
          ' / 100</span>' +
          '</div>' +
          '<p>' +
          escapeHtml(note.text) +
          '</p>' +
          '</article>'
        );
      })
      .join('');
  }

  function renderBazi(bazi) {
    els.baziMeta.innerHTML =
      '<strong>日主 ' +
      escapeHtml(bazi.day_master + bazi.day_master_element) +
      '</strong>' +
      '<span class="meta-chip">' +
      escapeHtml(bazi.lunar_text) +
      '</span>' +
      '<span class="meta-chip">生肖 ' +
      escapeHtml(bazi.zodiac) +
      '</span>' +
      '<span class="meta-chip">' +
      escapeHtml(bazi.sect_label) +
      '</span>';

    els.pillars.innerHTML = bazi.pillars
      .map(function (pillar) {
        var hidden = pillar.hidden_stems
          .map(function (stem, index) {
            return (
              '<span class="hidden-god">' +
              escapeHtml(stem) +
              '<small>' +
              escapeHtml(pillar.zhi_ten_gods[index] || '') +
              '</small></span>'
            );
          })
          .join('');
        return (
          '<article class="pillar' +
          (pillar.key === 'day' ? ' is-day' : '') +
          '">' +
          '<div class="pillar-head"><span>' +
          escapeHtml(pillar.label) +
          '</span><span>' +
          escapeHtml(pillar.gan_ten_god) +
          '</span></div>' +
          '<div class="pillar-god">' +
          (pillar.key === 'day' ? '日主 · 元神' : escapeHtml(pillar.gan_ten_god)) +
          '</div>' +
          '<div class="pillar-chars"><b>' +
          escapeHtml(pillar.gan) +
          '</b><b>' +
          escapeHtml(pillar.zhi) +
          '</b></div>' +
          '<div class="pillar-row"><span>藏干</span><span class="hidden-gods">' +
          hidden +
          '</span></div>' +
          '<div class="pillar-row"><span>纳音</span><b>' +
          escapeHtml(pillar.na_yin) +
          '</b></div>' +
          '<div class="pillar-row"><span>地势</span><b>' +
          escapeHtml(pillar.di_shi) +
          '</b></div>' +
          '<div class="pillar-row"><span>空亡</span><b>' +
          escapeHtml(pillar.xun_kong) +
          '</b></div>' +
          '</article>'
        );
      })
      .join('');

    var relationLabels = (bazi.relations && bazi.relations.labels) || [];
    els.baziFoot.innerHTML =
      relationLabels
        .map(function (label) {
          return '<span class="relation-chip">' + escapeHtml(label) + '</span>';
        })
        .join('') +
      '<span class="source-chip">' +
      escapeHtml(bazi.source) +
      '</span>' +
      (bazi.boundary
        ? '<div class="boundary-warning">交节分钟：' +
          escapeHtml(bazi.boundary.name) +
          ' ' +
          escapeHtml(bazi.boundary.exactText) +
          '。主盘按 ' +
          escapeHtml(bazi.boundary.primaryAt) +
          ' 计；如出生在 ' +
          escapeHtml(bazi.boundary.thresholdText) +
          ' 及以后，年/月柱可能变为「' +
          escapeHtml(bazi.boundary.alternatePillars || '同一侧') +
          '」。</div>'
        : '');
  }

  function renderScoring(scoring) {
    if (!scoring.contributions.length) {
      els.scoringBody.innerHTML =
        '<p class="scoring-base">基础分 ' +
        scoring.base +
        ' · 本盘未触发额外加减分规则。</p>';
      return;
    }

    els.scoringBody.innerHTML =
      '<p class="scoring-base">基础分 ' +
      scoring.base +
      ' · 规则版本 ' +
      escapeHtml(scoring.version) +
      ' · 同一规则不重复叠加</p>' +
      '<ul class="contribution-list">' +
      scoring.contributions
        .map(function (item) {
          return (
            '<li class="contribution-item">' +
            '<span class="contribution-dim">' +
            escapeHtml(item.label) +
            '</span>' +
            '<span class="contribution-delta' +
            (item.delta < 0 ? ' is-negative' : '') +
            '">' +
            (item.delta > 0 ? '+' : '') +
            item.delta +
            '</span>' +
            '<span class="contribution-reason">' +
            escapeHtml(item.reason) +
            '</span>' +
            '</li>'
          );
        })
        .join('') +
      '</ul>';
  }

  function fillDemo() {
    els.date.value = DEMO.date;
    els.time.value = DEMO.time;
    document.querySelector(
      'input[name="gender"][value="' + DEMO.gender + '"]'
    ).checked = true;
    clearErrors();
  }

  function buildCopyText() {
    var data = state.data;
    if (!data) {
      return '';
    }
    var country = data.matches[state.selectedCountry];
    var lines = [
      '你的文化基因图谱',
      '出生：' + data.input.birth_time + '（' + data.input.timezone + '）',
      '八字：' + data.bazi.pillars.map(function (p) { return p.gan + p.zhi; }).join(' '),
      '',
      '五维得分：'
    ];
    data.dimensions.forEach(function (dimension) {
      lines.push('· ' + dimension.label + '：' + dimension.score + '（' + dimension.level_label + '）');
    });
    lines.push('');
    lines.push('最接近国家：' + data.matches.map(function (item) {
      return item.code + ' ' + item.name + '（' + item.similarity + '%）';
    }).join(' / '));
    lines.push('当前对比：' + country.code + ' ' + country.name + '（欧氏距离 ' + country.distance + '）');
    lines.push('');
    lines.push(data.interpretation.headline);
    lines.push(data.interpretation.match_note);
    lines.push('');
    lines.push('注：' + data.disclaimer);
    return lines.join('\n');
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'readonly');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (error) {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  function copyResult() {
    var text = buildCopyText();
    if (!text) {
      return;
    }
    var done = function (ok) {
      var original = els.copy.textContent;
      els.copy.textContent = ok ? '已复制' : '复制失败';
      window.setTimeout(function () {
        els.copy.textContent = original;
      }, 1500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        done(true);
      }).catch(function () {
        done(fallbackCopy(text));
      });
    } else {
      done(fallbackCopy(text));
    }
  }

  function bindEvents() {
    els.form.addEventListener('submit', submitForm);
    [els.date, els.time].forEach(function (input) {
      input.addEventListener('input', function () {
        clearFieldError(input === els.date ? 'date' : 'time');
        els.formError.textContent = '';
      });
      input.addEventListener('change', function () {
        if (input === els.time && input.value && !TIME_RE.test(input.value)) {
          setFieldError(
            'time',
            /^\d{2}:\d{2}:\d{2}$/.test(input.value)
              ? '时间只到分钟，不能包含秒。'
              : '请输入 24 小时制时间，格式 HH:mm。'
          );
        }
      });
    });
    els.demo.addEventListener('click', fillDemo);
    els.copy.addEventListener('click', copyResult);
    els.print.addEventListener('click', function () {
      window.print();
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        if (window.CultureRadar) {
          window.CultureRadar.resize();
        }
      }, 120);
    });
  }

  function init() {
    bindEvents();
    var params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      fillDemo();
      if (params.get('auto') === '1') {
        els.form.requestSubmit();
      }
    }
  }

  init();
})();
