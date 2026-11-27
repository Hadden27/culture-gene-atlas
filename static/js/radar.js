/* global echarts */
(function (global) {
  'use strict';

  var DIMENSIONS = ['PD', 'IDV', 'MAS', 'UA', 'LTO'];
  var LABELS = {
    PD: '权力距离',
    IDV: '个人主义',
    MAS: '男性气质',
    UA: '不确定性规避',
    LTO: '长期导向'
  };
  var COLORS = {
    user: '#e5674a',
    userArea: 'rgba(229, 103, 74, 0.20)',
    country: '#1e6e68',
    countryArea: 'rgba(30, 110, 104, 0.12)',
    ink: '#344b50',
    muted: '#6f7d7d',
    line: 'rgba(21, 38, 44, 0.12)',
    surface: '#fffdf8'
  };

  var chart = null;
  var currentContainer = null;

  function ensureChart(container) {
    if (!global.echarts) {
      return null;
    }
    if (!chart || currentContainer !== container) {
      if (chart) {
        chart.dispose();
      }
      currentContainer = container;
      chart = global.echarts.init(container, null, { renderer: 'canvas' });
    }
    return chart;
  }

  function valuesOf(scores) {
    return DIMENSIONS.map(function (key) {
      return Number(scores[key] || 0);
    });
  }

  function render(container, userScores, countryScores, countryName) {
    var instance = ensureChart(container);
    if (!instance) {
      return null;
    }

    var userValues = valuesOf(userScores);
    var countryValues = valuesOf(countryScores);

    instance.setOption(
      {
        animationDuration: 650,
        animationEasing: 'cubicOut',
        color: [COLORS.user, COLORS.country],
        textStyle: {
          fontFamily: '"Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
        },
        tooltip: {
          trigger: 'item',
          backgroundColor: COLORS.surface,
          borderColor: 'rgba(21, 38, 44, 0.14)',
          borderWidth: 1,
          padding: [9, 11],
          textStyle: {
            color: COLORS.ink,
            fontSize: 11
          },
          formatter: function (params) {
            var values = params.value || [];
            var lines = [
              '<strong style="font-size:12px;color:#15262c">' +
                params.seriesName +
                '</strong>'
            ];
            DIMENSIONS.forEach(function (key, index) {
              lines.push(
                '<div style="display:flex;justify-content:space-between;gap:18px;margin-top:3px">' +
                  '<span style="color:#6f7d7d">' +
                  LABELS[key] +
                  '</span><b style="font-weight:600;color:#15262c">' +
                  values[index] +
                  '</b></div>'
              );
            });
            return lines.join('');
          }
        },
        legend: {
          bottom: 0,
          left: 'center',
          itemWidth: 8,
          itemHeight: 8,
          itemGap: 18,
          icon: 'circle',
          textStyle: {
            color: COLORS.muted,
            fontSize: 10
          },
          data: ['你', countryName]
        },
        radar: {
          center: ['50%', '47%'],
          radius: '66%',
          splitNumber: 4,
          shape: 'polygon',
          indicator: DIMENSIONS.map(function (key) {
            return { name: LABELS[key], max: 100 };
          }),
          axisName: {
            color: COLORS.muted,
            fontSize: 10,
            lineHeight: 15
          },
          axisNameGap: 9,
          axisLine: {
            lineStyle: {
              color: 'rgba(21, 38, 44, 0.10)'
            }
          },
          splitLine: {
            lineStyle: {
              color: ['rgba(21, 38, 44, 0.11)', 'rgba(21, 38, 44, 0.08)']
            }
          },
          splitArea: {
            areaStyle: {
              color: ['rgba(255, 253, 248, 0.20)', 'rgba(255, 253, 248, 0.52)']
            }
          }
        },
        series: [
          {
            name: '你',
            type: 'radar',
            symbol: 'circle',
            symbolSize: 4,
            lineStyle: {
              width: 2,
              color: COLORS.user
            },
            itemStyle: {
              color: COLORS.user,
              borderColor: '#fffaf1',
              borderWidth: 1
            },
            areaStyle: {
              color: COLORS.userArea
            },
            data: [{ value: userValues, name: '你' }],
            emphasis: {
              lineStyle: { width: 3 },
              areaStyle: { color: 'rgba(229, 103, 74, 0.28)' }
            }
          },
          {
            name: countryName,
            type: 'radar',
            symbol: 'circle',
            symbolSize: 3,
            lineStyle: {
              width: 1.6,
              type: 'dashed',
              color: COLORS.country
            },
            itemStyle: {
              color: COLORS.country
            },
            areaStyle: {
              color: COLORS.countryArea
            },
            data: [{ value: countryValues, name: countryName }],
            emphasis: {
              lineStyle: { width: 2.4 },
              areaStyle: { color: 'rgba(30, 110, 104, 0.2)' }
            }
          }
        ],
        aria: {
          enabled: true,
          label: {
            description:
              '五维文化雷达图。' +
              '你的得分：' +
              DIMENSIONS.map(function (key) {
                return LABELS[key] + ' ' + userScores[key];
              }).join('，') +
              '。对比国家：' +
              countryName +
              '。'
          }
        }
      },
      true
    );

    return instance;
  }

  function resize() {
    if (chart) {
      chart.resize();
    }
  }

  function dispose() {
    if (chart) {
      chart.dispose();
      chart = null;
      currentContainer = null;
    }
  }

  global.CultureRadar = {
    render: render,
    resize: resize,
    dispose: dispose
  };
})(window);
