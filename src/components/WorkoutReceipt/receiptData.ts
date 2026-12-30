import { SHOW_ELEVATION_GAIN } from '@/utils/const';
import {
  DIST_UNIT,
  ELEV_UNIT,
  M_TO_DIST,
  M_TO_ELEV,
  type Activity,
} from '@/utils/utils';
import {
  calculateTrimp,
  formatDurationShort,
  getActivityMinutes,
} from '@/utils/workoutAnalytics';
import {
  getActivityCategory,
  getSportMeta,
  matchesCategoryFilter,
  type TaxonomyMode,
} from '@/utils/workoutTaxonomy';
import type {
  ReceiptLang,
  ReceiptMetric,
  ReceiptModel,
  ReceiptPeriodOption,
  ReceiptRow,
  ReceiptSpan,
  ReceiptSportGroup,
  ReceiptSubItem,
} from './types';

const MAX_GROUPS = 8;
const MAX_SUB_ITEMS = 5;

const EN_MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function shiftIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function getIsoMonday(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7;
  return new Date(dt.getTime() - dow * 86400000).toISOString().slice(0, 10);
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function formatReceiptDate(isoDate: string, lang: ReceiptLang): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  if (lang === 'zh') {
    return `${y}年${m}月${d}日`;
  }
  return `${EN_MONTHS[m - 1]} ${d}, ${y}`;
}

function formatReceiptRange(
  fromIso: string,
  toIso: string,
  lang: ReceiptLang
): string {
  if (!fromIso) return toIso ? formatReceiptDate(toIso, lang) : '–';
  if (!toIso || fromIso === toIso) return formatReceiptDate(fromIso, lang);
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  if (lang === 'zh') {
    if (y1 === y2 && m1 === m2) return `${y1}年${m1}月${d1}日 - ${d2}日`;
    if (y1 === y2) return `${y1}年${m1}月${d1}日 - ${m2}月${d2}日`;
    return `${y1}年${m1}月${d1}日 - ${y2}年${m2}月${d2}日`;
  }
  if (y1 === y2 && m1 === m2) {
    return `${EN_MONTHS[m1 - 1]} ${d1} - ${d2}, ${y1}`;
  }
  if (y1 === y2) {
    return `${EN_MONTHS[m1 - 1]} ${d1} - ${EN_MONTHS[m2 - 1]} ${d2}, ${y1}`;
  }
  return `${EN_MONTHS[m1 - 1]} ${d1}, ${y1} - ${EN_MONTHS[m2 - 1]} ${d2}, ${y2}`;
}

function formatIssuedAt(now: Date, lang: ReceiptLang): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const iso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  if (lang === 'zh') {
    return `${formatReceiptDate(iso, 'zh')} ${time}`;
  }
  return `${formatReceiptDate(iso, 'en')} AT ${time}`;
}

function getMetricValue(act: Activity, metric: ReceiptMetric): number {
  if (metric === 'kcal') return act.calories || 0;
  if (metric === 'hours') return getActivityMinutes(act);
  return calculateTrimp(act);
}

function formatMetricHero(value: number, metric: ReceiptMetric): string {
  if (metric === 'kcal') {
    return `${Math.round(value).toLocaleString('en-US')} kcal`;
  }
  if (metric === 'hours') {
    const hours = value / 60;
    return hours >= 100 ? `${hours.toFixed(1)}h` : formatDurationShort(value);
  }
  return `${Math.round(value).toLocaleString('en-US')} TRIMP`;
}

function formatMetricCompact(value: number, metric: ReceiptMetric): string {
  if (metric === 'kcal') {
    return `${Math.round(value).toLocaleString('en-US')} kcal`;
  }
  if (metric === 'hours') {
    const hours = value / 60;
    return hours >= 100 ? `${hours.toFixed(1)}h` : formatDurationShort(value);
  }
  return `${Math.round(value).toLocaleString('en-US')}`;
}

export function normalizePeriodKey(
  span: ReceiptSpan,
  rawPeriod: string
): string {
  if (span === 'all') return 'all';
  if (span === 'week') return rawPeriod.slice(0, 10);
  if (span === 'month') return rawPeriod.slice(0, 7);
  if (span === 'year') return rawPeriod.slice(0, 4);
  return rawPeriod.slice(0, 10);
}

export function getActivityPeriodKey(
  activity: Activity,
  span: ReceiptSpan
): string {
  const dateStr = activity.start_date_local.slice(0, 10);
  if (span === 'all') return 'all';
  if (span === 'year') return dateStr.slice(0, 4);
  if (span === 'month') return dateStr.slice(0, 7);
  if (span === 'week') return getIsoMonday(dateStr);
  return dateStr;
}

function formatPeriodOptionLabel(
  span: ReceiptSpan,
  key: string,
  lang: ReceiptLang
): string {
  if (span === 'all') return lang === 'zh' ? '全部时间' : 'All time';
  if (span === 'year') return lang === 'zh' ? `${key} 年` : key;
  if (span === 'month') {
    const [y, m] = key.split('-').map(Number);
    if (!y || !m) return key;
    return lang === 'zh' ? `${y}年${m}月` : `${EN_MONTHS_SHORT[m - 1]} ${y}`;
  }
  if (span === 'week') {
    const [y, m, d] = key.split('-').map(Number);
    if (!y || !m || !d) return key;
    return lang === 'zh'
      ? `${key} 周`
      : `Week of ${EN_MONTHS_SHORT[m - 1]} ${d}, ${y}`;
  }
  return key;
}

export function buildPeriodOptions(
  allActivities: Activity[],
  span: ReceiptSpan,
  sportFilter: string,
  taxonomyMode: TaxonomyMode,
  metric: ReceiptMetric,
  lang: ReceiptLang
): ReceiptPeriodOption[] {
  const filtered =
    sportFilter === 'all'
      ? allActivities
      : allActivities.filter((a) =>
          matchesCategoryFilter(a, sportFilter, taxonomyMode)
        );

  if (span === 'all') {
    const totalVal = filtered.reduce(
      (sum, a) => sum + getMetricValue(a, metric),
      0
    );
    return [
      {
        key: 'all',
        label: formatPeriodOptionLabel('all', 'all', lang),
        meta: formatMetricCompact(totalVal, metric),
        count: filtered.length,
      },
    ];
  }

  const buckets = new Map<string, { val: number; count: number }>();
  for (const act of filtered) {
    const key = getActivityPeriodKey(act, span);
    const prev = buckets.get(key);
    const val = getMetricValue(act, metric);
    if (prev) {
      prev.val += val;
      prev.count += 1;
    } else {
      buckets.set(key, { val, count: 1 });
    }
  }

  return Array.from(buckets.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, stats]) => ({
      key,
      label: formatPeriodOptionLabel(span, key, lang),
      meta: formatMetricCompact(stats.val, metric),
      count: stats.count,
    }));
}

function computeEndingStreak(activeDates: Set<string>, endIso: string): number {
  let cursor = endIso;
  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = shiftIsoDate(cursor, -1);
  }
  return streak;
}

function computeBestStreak(activeDates: Set<string>): number {
  if (activeDates.size === 0) return 0;
  const sorted = Array.from(activeDates).sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i += 1) {
    if (shiftIsoDate(sorted[i - 1], 1) === sorted[i]) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

function computeVsAverage(
  dayValue: number,
  allActivities: Activity[],
  periodKey: string,
  metric: ReceiptMetric
): string {
  const byDay = new Map<string, number>();
  for (const act of allActivities) {
    const d = act.start_date_local.slice(0, 10);
    if (d >= periodKey) continue;
    byDay.set(d, (byDay.get(d) || 0) + getMetricValue(act, metric));
  }
  if (byDay.size === 0) return '–';
  let sum = 0;
  let validDays = 0;
  byDay.forEach((v) => {
    if (v > 0) {
      sum += v;
      validDays += 1;
    }
  });
  if (validDays === 0 || sum <= 0) return '–';
  const avg = sum / validDays;
  const ratio = dayValue / avg;
  if (ratio > 0 && ratio < 0.1) return '<0.1×';
  return `${ratio >= 100 ? Math.round(ratio).toLocaleString('en-US') : ratio.toFixed(1)}×`;
}

function getDateRange(
  span: ReceiptSpan,
  periodKey: string,
  periodActivities: Activity[]
): { from: string; to: string; spanDays: number | null } {
  if (span === 'day') return { from: periodKey, to: periodKey, spanDays: 1 };
  if (span === 'week') {
    return { from: periodKey, to: shiftIsoDate(periodKey, 6), spanDays: 7 };
  }
  if (span === 'month') {
    const [y, m] = periodKey.split('-').map(Number);
    const days = getDaysInMonth(y, m);
    return {
      from: `${periodKey}-01`,
      to: `${periodKey}-${String(days).padStart(2, '0')}`,
      spanDays: days,
    };
  }
  if (span === 'year') {
    const y = Number(periodKey);
    return {
      from: `${periodKey}-01-01`,
      to: `${periodKey}-12-31`,
      spanDays: isLeapYear(y) ? 366 : 365,
    };
  }
  const dates = periodActivities
    .map((a) => a.start_date_local.slice(0, 10))
    .filter(Boolean)
    .sort();
  return {
    from: dates[0] ?? '',
    to: dates[dates.length - 1] ?? '',
    spanDays: null,
  };
}

function buildSubItems(
  items: Activity[],
  span: ReceiptSpan,
  metric: ReceiptMetric,
  lang: ReceiptLang
): { shown: ReceiptSubItem[]; more: string } {
  const sortDesc = (
    a: { val: number; mins: number },
    b: { val: number; mins: number }
  ) => b.val - a.val || b.mins - a.mins;

  if (span === 'year' && items.length > MAX_SUB_ITEMS) {
    const byMonth = new Map<
      string,
      { val: number; mins: number; count: number }
    >();
    for (const act of items) {
      const m = act.start_date_local.slice(5, 7);
      const val = getMetricValue(act, metric);
      const mins = getActivityMinutes(act);
      const prev = byMonth.get(m);
      if (prev) {
        prev.val += val;
        prev.mins += mins;
        prev.count += 1;
      } else {
        byMonth.set(m, { val, mins, count: 1 });
      }
    }
    const sorted = Array.from(byMonth.entries())
      .map(([m, s]) => ({ m, ...s }))
      .sort(sortDesc);
    const hidden = Math.max(0, sorted.length - MAX_SUB_ITEMS);
    return {
      shown: sorted.slice(0, MAX_SUB_ITEMS).map(({ m, val, count }) => {
        const mNum = Number(m);
        const label =
          lang === 'zh'
            ? `${mNum}月 · ${count}次`
            : `${EN_MONTHS[mNum - 1]} · ${count}×`;
        return { label, value: formatMetricCompact(val, metric) };
      }),
      more: hidden
        ? lang === 'zh'
          ? `还有 ${hidden} 个月`
          : `+${hidden} MORE`
        : '',
    };
  }

  if (span === 'all' && items.length > MAX_SUB_ITEMS) {
    const byYear = new Map<
      string,
      { val: number; mins: number; count: number }
    >();
    for (const act of items) {
      const y = act.start_date_local.slice(0, 4);
      const val = getMetricValue(act, metric);
      const mins = getActivityMinutes(act);
      const prev = byYear.get(y);
      if (prev) {
        prev.val += val;
        prev.mins += mins;
        prev.count += 1;
      } else {
        byYear.set(y, { val, mins, count: 1 });
      }
    }
    const sorted = Array.from(byYear.entries())
      .map(([y, s]) => ({ y, ...s }))
      .sort(sortDesc);
    const hidden = Math.max(0, sorted.length - MAX_SUB_ITEMS);
    return {
      shown: sorted.slice(0, MAX_SUB_ITEMS).map(({ y, val, count }) => ({
        label: lang === 'zh' ? `${y}年 · ${count}次` : `${y} · ${count}×`,
        value: formatMetricCompact(val, metric),
      })),
      more: hidden
        ? lang === 'zh'
          ? `还有 ${hidden} 年`
          : `+${hidden} MORE`
        : '',
    };
  }

  const ranked = items
    .map((act) => ({
      act,
      val: getMetricValue(act, metric),
      mins: getActivityMinutes(act),
    }))
    .sort(sortDesc);

  const hidden = Math.max(0, ranked.length - MAX_SUB_ITEMS);
  const shown = ranked.slice(0, MAX_SUB_ITEMS).map(({ act, val }) => {
    const datePart =
      span === 'day'
        ? act.start_date_local.slice(11, 16)
        : span === 'all'
          ? act.start_date_local.slice(0, 10).replaceAll('-', '/')
          : act.start_date_local.slice(5, 10).replace('-', '/');
    const cleanName =
      (act.name || '').trim() || getSportMeta(act.type).shortLabel;
    const rawLabel = datePart ? `${datePart} ${cleanName}` : cleanName;
    return {
      label: lang === 'en' ? rawLabel.toUpperCase() : rawLabel,
      value: formatMetricCompact(val, metric),
    };
  });

  return {
    shown,
    more: hidden
      ? lang === 'zh'
        ? `还有 ${hidden} 次`
        : `+${hidden} MORE`
      : '',
  };
}

export interface BuildReceiptInput {
  allActivities: Activity[];
  span: ReceiptSpan;
  periodKey: string;
  sportFilter: string;
  taxonomyMode: TaxonomyMode;
  metric: ReceiptMetric;
  lang: ReceiptLang;
  now?: Date;
}

export function buildReceiptModel({
  allActivities,
  span,
  periodKey,
  sportFilter,
  taxonomyMode,
  metric,
  lang,
  now = new Date(),
}: BuildReceiptInput): ReceiptModel {
  const filteredAll =
    sportFilter === 'all'
      ? allActivities
      : allActivities.filter((a) =>
          matchesCategoryFilter(a, sportFilter, taxonomyMode)
        );

  const normalizedKey = normalizePeriodKey(span, periodKey);
  const periodActivities =
    span === 'all'
      ? filteredAll
      : filteredAll.filter(
          (a) => getActivityPeriodKey(a, span) === normalizedKey
        );

  const allActiveDates = new Set(
    filteredAll.map((a) => a.start_date_local.slice(0, 10)).filter(Boolean)
  );
  const periodActiveDates = new Set(
    periodActivities.map((a) => a.start_date_local.slice(0, 10)).filter(Boolean)
  );

  let totalMinutes = 0;
  let totalKcal = 0;
  let totalTrimp = 0;
  let totalDistanceKm = 0;
  let totalElevationM = 0;
  let hrSum = 0;
  let hrCount = 0;
  let peakHr = 0;
  let zeroCalCount = 0;

  const grouped = new Map<string, Activity[]>();
  for (const act of periodActivities) {
    totalMinutes += getActivityMinutes(act);
    const kcal = act.calories || 0;
    totalKcal += kcal;
    if (kcal <= 0) zeroCalCount += 1;
    totalTrimp += calculateTrimp(act);
    totalDistanceKm += (act.distance || 0) / M_TO_DIST;
    totalElevationM += (act.elevation_gain || 0) * M_TO_ELEV;
    if (act.average_heartrate && act.average_heartrate > 0) {
      hrSum += act.average_heartrate;
      hrCount += 1;
    }
    if (act.max_heartrate && act.max_heartrate > peakHr) {
      peakHr = Math.round(act.max_heartrate);
    }

    const cat = getActivityCategory(act, taxonomyMode);
    const bucket = grouped.get(cat);
    if (bucket) {
      bucket.push(act);
    } else {
      grouped.set(cat, [act]);
    }
  }

  const totalMetricValue =
    metric === 'kcal'
      ? totalKcal
      : metric === 'hours'
        ? totalMinutes
        : totalTrimp;

  const titles: Record<ReceiptSpan, Record<ReceiptLang, string>> = {
    day: { zh: '每日运动分享卡', en: 'DAILY WORKOUT STATEMENT' },
    week: { zh: '每周运动分享卡', en: 'WEEKLY WORKOUT STATEMENT' },
    month: { zh: '月度运动分享卡', en: 'MONTHLY WORKOUT STATEMENT' },
    year: { zh: '年度运动分享卡', en: 'YEARLY WORKOUT STATEMENT' },
    all: { zh: '累计运动分享卡', en: 'ALL-TIME WORKOUT STATEMENT' },
  };

  const sportTag =
    sportFilter === 'all' ? '' : getSportMeta(sportFilter).shortLabel;
  const tagline =
    lang === 'zh'
      ? sportTag
        ? `记录于 danran workouts · 仅 ${sportTag}`
        : '记录于 danran workouts'
      : sportTag
        ? `Tracked on danran workouts · ${sportTag} only.`
        : 'Tracked on danran workouts.';

  const range = getDateRange(span, normalizedKey, periodActivities);
  const head: ReceiptRow[] = [
    {
      label:
        span === 'day'
          ? lang === 'zh'
            ? '日期'
            : 'DATE'
          : lang === 'zh'
            ? '区间'
            : 'PERIOD',
      value:
        span === 'day'
          ? formatReceiptDate(normalizedKey, lang)
          : formatReceiptRange(range.from, range.to, lang),
    },
    {
      label: lang === 'zh' ? '开具' : 'ISSUED',
      value: formatIssuedAt(now, lang),
    },
  ];

  const heroMeta: Record<
    ReceiptMetric,
    { label: Record<ReceiptLang, string>; note: Record<ReceiptLang, string> }
  > = {
    kcal: {
      label: { zh: '主动总消耗', en: 'TOTAL ACTIVE BURN' },
      note: {
        zh: '主动运动消耗 · 仅供参考',
        en: 'ACTIVE ENERGY BURNED · NOT AN INVOICE',
      },
    },
    hours: {
      label: { zh: '总训练时长', en: 'TOTAL WORKOUT TIME' },
      note: {
        zh: '有效运动时长 · 累计打卡',
        en: 'MOVING TIME · CONSISTENCY STATEMENT',
      },
    },
    trimp: {
      label: { zh: '总训练负荷', en: 'TOTAL TRAINING LOAD' },
      note: {
        zh: '心率加权负荷 · 仅供参考',
        en: 'HR-WEIGHTED LOAD · NOT AN INVOICE',
      },
    },
  };

  const count = periodActivities.length;
  const activeDays = periodActiveDates.size;
  const daysText = (n: number) =>
    lang === 'zh' ? `${n} 天` : n === 1 ? '1 DAY' : `${n} DAYS`;

  const stats: ReceiptRow[] = [];
  if (span === 'day') {
    const streak = computeEndingStreak(allActiveDates, normalizedKey);
    stats.push({
      label: lang === 'zh' ? '连续打卡' : 'STREAK',
      value: daysText(streak),
    });
    stats.push({
      label: lang === 'zh' ? '训练次数' : 'SESSIONS',
      value: lang === 'zh' ? `${count} 次` : count.toLocaleString('en-US'),
    });
    stats.push({
      label: lang === 'zh' ? '对比日均' : 'VS AVG DAY',
      value: computeVsAverage(
        totalMetricValue,
        filteredAll,
        normalizedKey,
        metric
      ),
    });
  } else {
    const bestStreak = computeBestStreak(periodActiveDates);
    stats.push({
      label: lang === 'zh' ? '最长连续' : 'BEST STREAK',
      value: daysText(bestStreak),
    });
    stats.push({
      label: lang === 'zh' ? '训练次数' : 'SESSIONS',
      value: lang === 'zh' ? `${count} 次` : count.toLocaleString('en-US'),
    });
    stats.push({
      label: lang === 'zh' ? '活跃天数' : 'ACTIVE DAYS',
      value:
        range.spanDays != null
          ? `${activeDays} / ${range.spanDays}`
          : daysText(activeDays),
    });
    const avgPerActiveDay = activeDays > 0 ? totalMetricValue / activeDays : 0;
    stats.push({
      label: lang === 'zh' ? '活跃日均' : 'AVG ACTIVE DAY',
      value:
        activeDays > 0
          ? formatMetricHero(avgPerActiveDay, metric)
          : formatMetricHero(0, metric),
    });
  }

  const rankedGroups = Array.from(grouped.entries())
    .map(([sportKey, items]) => {
      const value = items.reduce(
        (sum, a) => sum + getMetricValue(a, metric),
        0
      );
      const mins = items.reduce((sum, a) => sum + getActivityMinutes(a), 0);
      return { sportKey, items, value, mins };
    })
    .sort(
      (a, b) =>
        b.value - a.value || b.mins - a.mins || b.items.length - a.items.length
    );

  const groups: ReceiptSportGroup[] = rankedGroups
    .slice(0, MAX_GROUPS)
    .map(({ sportKey, items, value }) => {
      const meta = getSportMeta(sportKey);
      const sub = buildSubItems(items, span, metric, lang);
      return {
        sportKey,
        name:
          lang === 'zh'
            ? `${meta.shortLabel} (${items.length}次)`
            : `${meta.shortLabel.toUpperCase()} · ${items.length}×`,
        value: formatMetricCompact(value, metric),
        items: sub.shown,
        more: sub.more,
      };
    });

  const hiddenGroups = Math.max(0, rankedGroups.length - MAX_GROUPS);
  const moreGroups = hiddenGroups
    ? lang === 'zh'
      ? `还有 ${hiddenGroups} 个项目`
      : `+${hiddenGroups} MORE`
    : '';

  const breakdownValueHead =
    metric === 'kcal'
      ? lang === 'zh'
        ? '消耗'
        : 'BURN'
      : metric === 'hours'
        ? lang === 'zh'
          ? '时长'
          : 'TIME'
        : lang === 'zh'
          ? '负荷'
          : 'TRIMP';

  const totals: ReceiptRow[] = [];
  if (metric !== 'hours') {
    totals.push({
      label: lang === 'zh' ? '总时长' : 'TOTAL DURATION',
      value: formatMetricHero(totalMinutes, 'hours'),
    });
  }
  if (metric !== 'kcal') {
    totals.push({
      label: lang === 'zh' ? '主动总消耗' : 'TOTAL CALORIES',
      value: formatMetricHero(totalKcal, 'kcal'),
    });
  }
  if (metric !== 'trimp') {
    totals.push({
      label: lang === 'zh' ? '总负荷' : 'TOTAL TRIMP',
      value: formatMetricHero(totalTrimp, 'trimp'),
    });
  }
  if (hrCount > 0) {
    const avgHr = Math.round(hrSum / hrCount);
    totals.push({
      label: lang === 'zh' ? '均/峰心率' : 'AVG / PEAK HR',
      value: peakHr > 0 ? `${avgHr} / ${peakHr} bpm` : `${avgHr} bpm`,
    });
  }
  if (totalDistanceKm > 0.05) {
    totals.push({
      label: lang === 'zh' ? '累计距离' : 'TOTAL DISTANCE',
      value: `${totalDistanceKm.toFixed(1)} ${DIST_UNIT}`,
    });
  }
  if (SHOW_ELEVATION_GAIN && totalElevationM >= 1) {
    totals.push({
      label: lang === 'zh' ? '累计爬升' : 'ELEVATION GAIN',
      value: `${Math.round(totalElevationM).toLocaleString('en-US')} ${ELEV_UNIT}`,
    });
  }

  const note =
    metric === 'kcal' && zeroCalCount > 0 && count > 0
      ? lang === 'zh'
        ? `含 ${zeroCalCount} 条历史记录无卡路里数据`
        : `${zeroCalCount} legacy workouts without calorie data`
      : '';

  const empty =
    count === 0
      ? lang === 'zh'
        ? span === 'day'
          ? '这一天没有训练记录。'
          : '这段时间没有训练记录。'
        : span === 'day'
          ? 'No workouts on this day.'
          : 'No workouts in this period.'
      : '';

  const footer: Array<[string, string, string]> =
    lang === 'zh'
      ? [
          ['前往 ', 'workouts.danran.one', ' 查看完整数据'],
          ['CrossFit · Hyrox · 力量与户外训练日志', '', ''],
        ]
      : [
          ['View more at ', 'workouts.danran.one', ''],
          ['CrossFit, Hyrox, Strength & Outdoor Training Log', '', ''],
        ];

  const credit =
    lang === 'zh'
      ? '设计灵感来自 magpie day-card & nowdex.app'
      : 'Design inspired by magpie day-card & nowdex.app';

  const fileName = `danran-workouts-${span === 'all' ? 'all' : normalizedKey}.png`;

  return {
    title: titles[span][lang],
    tagline,
    head,
    totalLabel: heroMeta[metric].label[lang],
    total: formatMetricHero(totalMetricValue, metric),
    totalNote: heroMeta[metric].note[lang],
    stats,
    breakdownHead: [
      lang === 'zh' ? '运动项目 / 明细' : 'SPORT / BREAKDOWN',
      breakdownValueHead,
    ],
    groups,
    moreGroups,
    totals,
    note,
    empty,
    footer,
    credit,
    fileName,
  };
}
