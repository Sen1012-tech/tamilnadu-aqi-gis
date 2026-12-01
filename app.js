/**
 * Tamil Nadu 38-District Air Quality Web-GIS Portal
 * Static zero-backend client powered by Leaflet, Chart.js, and Open-Meteo CAMS Air Quality API.
 */

(() => {
  'use strict';

  // =========================================================================
  // Constants & Configuration
  // =========================================================================

  const GEOJSON_CANDIDATES = ['data/tn_districts_38.geojson', 'tn_districts_38.geojson'];
  const OPEN_METEO_AQ_ENDPOINT = 'https://air-quality-api.open-meteo.com/v1/air-quality';
  const OPENFREEMAP_DARK_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
  const TIMEZONE = 'Asia/Kolkata';
  const MIN_ARCHIVE_DATE = '2022-08-01';
  const QUARTER_HOUR_MS = 15 * 60 * 1000; // Wall-clock 15-minute alignment (:00, :15, :30, :45)

  const HOURLY_VARS = [
    'us_aqi',
    'pm2_5',
    'pm10',
    'nitrogen_dioxide',
    'sulphur_dioxide',
    'ozone',
    'carbon_monoxide',
  ];

  // Official India CPCB National AQI Breakpoints: [B_LO, B_HI, I_LO, I_HI]
  const CPCB_BREAKPOINTS = {
    pm2_5: [
      [0, 30, 0, 50],
      [30, 60, 50, 100],
      [60, 90, 100, 200],
      [90, 120, 200, 300],
      [120, 250, 300, 400],
      [250, 380, 400, 500],
    ],
    pm10: [
      [0, 50, 0, 50],
      [50, 100, 50, 100],
      [100, 250, 100, 200],
      [250, 350, 200, 300],
      [350, 430, 300, 400],
      [430, 510, 400, 500],
    ],
    nitrogen_dioxide: [
      [0, 40, 0, 50],
      [40, 80, 50, 100],
      [80, 180, 100, 200],
      [180, 280, 200, 300],
      [280, 400, 300, 400],
      [400, 520, 400, 500],
    ],
    sulphur_dioxide: [
      [0, 40, 0, 50],
      [40, 80, 50, 100],
      [80, 380, 100, 200],
      [380, 800, 200, 300],
      [800, 1600, 300, 400],
      [1600, 2400, 400, 500],
    ],
    ozone: [
      [0, 50, 0, 50],
      [50, 100, 50, 100],
      [100, 168, 100, 200],
      [168, 208, 200, 300],
      [208, 748, 300, 400],
      [748, 1288, 400, 500],
    ],
    // Carbon monoxide in mg/m³ (converted from µg/m³ / 1000)
    co_mg: [
      [0, 1.0, 0, 50],
      [1.0, 2.0, 50, 100],
      [2.0, 10.0, 100, 200],
      [10.0, 17.0, 200, 300],
      [17.0, 34.0, 300, 400],
      [34.0, 51.0, 400, 500],
    ],
  };

  const CPCB_CATEGORIES = [
    { min: 0, max: 50, label: 'Good', color: '#00b050', textColor: '#ffffff' },
    { min: 51, max: 100, label: 'Satisfactory', color: '#84cc16', textColor: '#090d16' },
    { min: 101, max: 200, label: 'Moderate', color: '#eab308', textColor: '#090d16' },
    { min: 201, max: 300, label: 'Poor', color: '#f97316', textColor: '#090d16' },
    { min: 301, max: 400, label: 'Very Poor', color: '#ef4444', textColor: '#ffffff' },
    { min: 401, max: 500, label: 'Severe', color: '#991b1b', textColor: '#ffffff' },
  ];

  const POLLUTANT_META = [
    { key: 'pm2_5', label: 'PM2.5', unit: 'µg/m³', subKey: 'pm2_5', decimals: 1 },
    { key: 'pm10', label: 'PM10', unit: 'µg/m³', subKey: 'pm10', decimals: 1 },
    { key: 'nitrogen_dioxide', label: 'NO₂', unit: 'µg/m³', subKey: 'nitrogen_dioxide', decimals: 1 },
    { key: 'sulphur_dioxide', label: 'SO₂', unit: 'µg/m³', subKey: 'sulphur_dioxide', decimals: 1 },
    { key: 'ozone', label: 'O₃', unit: 'µg/m³', subKey: 'ozone', decimals: 1 },
    { key: 'co_mg', label: 'CO', unit: 'mg/m³', subKey: 'co_mg', decimals: 3 },
  ];

  const METRIC_CONFIGS = {
    india_aqi: {
      label: 'India CPCB AQI',
      shortLabel: 'India AQI',
      unit: 'IND-AQI (0–500)',
      decimals: 0,
      tiers: CPCB_CATEGORIES.map((c) => ({
        max: c.max,
        range: `${c.min}–${c.max}`,
        label: c.label,
        color: c.color,
      })),
    },
    us_aqi: {
      label: 'US EPA AQI',
      shortLabel: 'US AQI',
      unit: 'US-AQI (0–500)',
      decimals: 0,
      tiers: [
        { max: 50, range: '0–50', label: 'Good', color: '#00b050' },
        { max: 100, range: '51–100', label: 'Moderate', color: '#84cc16' },
        { max: 150, range: '101–150', label: 'Sensitive', color: '#eab308' },
        { max: 200, range: '151–200', label: 'Unhealthy', color: '#f97316' },
        { max: 300, range: '201–300', label: 'Very Unhealthy', color: '#ef4444' },
        { max: Infinity, range: '301+', label: 'Hazardous', color: '#991b1b' },
      ],
    },
    pm2_5: {
      label: 'PM2.5 Concentration',
      shortLabel: 'PM2.5',
      unit: 'µg/m³',
      decimals: 1,
      tiers: [
        { max: 30, range: '0–30', label: 'Good', color: '#00b050' },
        { max: 60, range: '31–60', label: 'Satisfactory', color: '#84cc16' },
        { max: 90, range: '61–90', label: 'Moderate', color: '#eab308' },
        { max: 120, range: '91–120', label: 'Poor', color: '#f97316' },
        { max: 250, range: '121–250', label: 'Very Poor', color: '#ef4444' },
        { max: Infinity, range: '>250', label: 'Severe', color: '#991b1b' },
      ],
    },
    pm10: {
      label: 'PM10 Concentration',
      shortLabel: 'PM10',
      unit: 'µg/m³',
      decimals: 1,
      tiers: [
        { max: 50, range: '0–50', label: 'Good', color: '#00b050' },
        { max: 100, range: '51–100', label: 'Satisfactory', color: '#84cc16' },
        { max: 250, range: '101–250', label: 'Moderate', color: '#eab308' },
        { max: 350, range: '251–350', label: 'Poor', color: '#f97316' },
        { max: 430, range: '351–430', label: 'Very Poor', color: '#ef4444' },
        { max: Infinity, range: '>430', label: 'Severe', color: '#991b1b' },
      ],
    },
    nitrogen_dioxide: {
      label: 'NO₂ Concentration',
      shortLabel: 'NO₂',
      unit: 'µg/m³',
      decimals: 1,
      tiers: [
        { max: 40, range: '0–40', label: 'Good', color: '#00b050' },
        { max: 80, range: '41–80', label: 'Satisfactory', color: '#84cc16' },
        { max: 180, range: '81–180', label: 'Moderate', color: '#eab308' },
        { max: 280, range: '181–280', label: 'Poor', color: '#f97316' },
        { max: 400, range: '281–400', label: 'Very Poor', color: '#ef4444' },
        { max: Infinity, range: '>400', label: 'Severe', color: '#991b1b' },
      ],
    },
    ozone: {
      label: 'O₃ Concentration',
      shortLabel: 'O₃',
      unit: 'µg/m³',
      decimals: 1,
      tiers: [
        { max: 50, range: '0–50', label: 'Good', color: '#00b050' },
        { max: 100, range: '51–100', label: 'Satisfactory', color: '#84cc16' },
        { max: 168, range: '101–168', label: 'Moderate', color: '#eab308' },
        { max: 208, range: '169–208', label: 'Poor', color: '#f97316' },
        { max: 748, range: '209–748', label: 'Very Poor', color: '#ef4444' },
        { max: Infinity, range: '>748', label: 'Severe', color: '#991b1b' },
      ],
    },
  };

  // =========================================================================
  // Application State
  // =========================================================================

  const state = {
    districts: [], // [{ dist_name, lat, lon, feature }]
    districtData: new Map(), // dist_name -> record
    historicalCache: new Map(), // dateStr -> Map(dist_name -> record)
    trendCache: new Map(), // `${dist_name}|${startDate}|${endDate}` -> trendResult
    selectedDistrict: null,
    selectedTrend: null, // { district, startDate, endDate, clamped, rows: [...] }
    mode: 'live', // 'live' | 'historical'
    viewingDate: null, // YYYY-MM-DD in IST
    activeMetric: 'india_aqi',
    lastUpdatedDate: null,
    nextRefreshAt: null,
    liveTimerId: null,
    countdownTimerId: null,
    snapshotAbort: null,
    trendAbort: null,
    map: null,
    basemapLayer: null,
    geoLayer: null,
    pulseMarker: null,
    layerByName: new Map(),
    trendChart: null,
    mapTrendOpen: false,
  };

  // =========================================================================
  // DOM References
  // =========================================================================

  const dom = {
    appShell: document.getElementById('app-shell'),
    liveIndicatorDot: document.getElementById('live-indicator-dot'),
    headerModeBadge: document.getElementById('header-mode-badge'),
    btnRefreshNow: document.getElementById('btn-refresh-now'),
    btnModeLive: document.getElementById('btn-mode-live'),
    btnModeHistorical: document.getElementById('btn-mode-historical'),
    datePicker: document.getElementById('date-picker'),
    btnApplyDate: document.getElementById('btn-apply-date'),
    lastUpdatedIst: document.getElementById('last-updated-ist'),
    countdownLabel: document.getElementById('countdown-label'),
    refreshCountdown: document.getElementById('refresh-countdown'),
    statusBanner: document.getElementById('status-banner'),
    metricSwitcher: document.getElementById('metric-switcher'),
    activeMetricUnit: document.getElementById('active-metric-unit'),
    kpiStateAvg: document.getElementById('kpi-state-avg'),
    kpiCleanest: document.getElementById('kpi-cleanest'),
    kpiWorst: document.getElementById('kpi-worst'),
    kpiCleanestBtn: document.getElementById('kpi-cleanest-btn'),
    kpiWorstBtn: document.getElementById('kpi-worst-btn'),
    exportSnapshotTag: document.getElementById('export-snapshot-tag'),
    btnExportAll: document.getElementById('btn-export-all'),
    btnExportTrend: document.getElementById('btn-export-trend'),
    districtSelect: document.getElementById('district-select'),
    inspectorEmpty: document.getElementById('inspector-empty'),
    inspectorContent: document.getElementById('inspector-content'),
    selectedDistName: document.getElementById('selected-dist-name'),
    selectedDistCoords: document.getElementById('selected-dist-coords'),
    selectedAqiBox: document.getElementById('selected-aqi-box'),
    selectedIndiaAqi: document.getElementById('selected-india-aqi'),
    selectedCpcbCategory: document.getElementById('selected-cpcb-category'),
    selectedDominantPollutant: document.getElementById('selected-dominant-pollutant'),
    selectedUsAqi: document.getElementById('selected-us-aqi'),
    pollutantCards: document.getElementById('pollutant-cards'),
    inspectorTrendHint: document.getElementById('inspector-trend-hint'),
    btnReopenMapTrend: document.getElementById('btn-reopen-map-trend'),
    mapTrendPanel: document.getElementById('map-trend-panel'),
    mapTrendDistName: document.getElementById('map-trend-dist-name'),
    mapTrendAqiBadge: document.getElementById('map-trend-aqi-badge'),
    btnMapExportTrend: document.getElementById('btn-map-export-trend'),
    btnCloseMapTrend: document.getElementById('btn-close-map-trend'),
    trendWindowLabel: document.getElementById('trend-window-label'),
    trendStatusPill: document.getElementById('trend-status-pill'),
    chartLoading: document.getElementById('chart-loading'),
    chartEmpty: document.getElementById('chart-empty'),
    chartEmptyMsg: document.getElementById('chart-empty-msg'),
    trendCanvas: document.getElementById('trend-chart'),
    mapStatusDot: document.getElementById('map-status-dot'),
    mapStatusText: document.getElementById('map-status-text'),
    btnFitBounds: document.getElementById('btn-fit-bounds'),
    btnToggleMap: document.getElementById('btn-toggle-map'),
    btnOpenPanel: document.getElementById('btn-open-panel'),
    legendTitle: document.getElementById('legend-title'),
    legendItems: document.getElementById('legend-items'),
    btnOpenCredits: document.getElementById('btn-open-credits'),
    creditsModal: document.getElementById('credits-modal'),
    btnCloseCredits: document.getElementById('btn-close-credits'),
    btnCopyCitation: document.getElementById('btn-copy-citation'),
    citationText: document.getElementById('citation-text'),
  };

  // =========================================================================
  // Timezone (IST) & Date Helpers
  // =========================================================================

  function getTodayIST() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  function getCurrentHourPrefixIST() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const hr = map.hour === '24' ? '00' : map.hour;
    return `${map.year}-${map.month}-${map.day}T${hr}:00`;
  }

  function formatTimestampIST(date) {
    return (
      new Intl.DateTimeFormat('en-IN', {
        timeZone: TIMEZONE,
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date) + ' IST'
    );
  }

  function formatTimeOnlyIST(dateMs) {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(dateMs));
  }

  function getNextQuarterHourTimestamp(nowMs = Date.now()) {
    // UTC+05:30 offset (330 min) is an exact multiple of 15 min, so UTC and IST share :00/:15/:30/:45 marks.
    return (Math.floor(nowMs / QUARTER_HOUR_MS) + 1) * QUARTER_HOUR_MS;
  }

  function formatMonthLabel(ym) {
    const [y, m] = ym.split('-').map(Number);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[m - 1]} '${String(y).slice(2)}`;
  }

  function computeTrailing12MonthWindow(endDateStr) {
    const [year, month] = endDateStr.split('-').map(Number);
    const totalMonths = year * 12 + (month - 1) - 11;
    const startYear = Math.floor(totalMonths / 12);
    const startMonth = (totalMonths % 12) + 1;
    let startDate = `${startYear}-${String(startMonth).padStart(2, '0')}-01`;
    let clamped = false;
    if (startDate < MIN_ARCHIVE_DATE) {
      startDate = MIN_ARCHIVE_DATE;
      clamped = true;
    }
    return { startDate, endDate: endDateStr, clamped };
  }

  // =========================================================================
  // India CPCB AQI Engine
  // =========================================================================

  function isFiniteNum(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function computeSubIndex(pollutantKey, value) {
    if (!isFiniteNum(value) || value < 0) return null;
    const segments = CPCB_BREAKPOINTS[pollutantKey];
    if (!segments) return null;

    for (const [bLo, bHi, iLo, iHi] of segments) {
      if (value <= bHi) {
        const sub = ((iHi - iLo) / (bHi - bLo)) * (value - bLo) + iLo;
        return Math.min(500, Math.max(0, Math.round(sub)));
      }
    }
    return 500;
  }

  function getCpcbCategory(aqi) {
    if (!isFiniteNum(aqi)) {
      return { label: 'No Data', color: '#334155', textColor: '#cbd5e1' };
    }
    const rounded = Math.round(aqi);
    for (const cat of CPCB_CATEGORIES) {
      if (rounded <= cat.max) return cat;
    }
    return CPCB_CATEGORIES[CPCB_CATEGORIES.length - 1];
  }

  /**
   * Computes India CPCB AQI (0–500), category, dominant pollutant, and sub-indices
   * from raw pollutant concentrations (with carbon_monoxide in µg/m³ converted to mg/m³).
   */
  function computeIndiaCpcbAqi(raw) {
    const coMg = isFiniteNum(raw.carbon_monoxide) ? raw.carbon_monoxide / 1000 : null;

    const subIndices = {
      pm2_5: computeSubIndex('pm2_5', raw.pm2_5),
      pm10: computeSubIndex('pm10', raw.pm10),
      nitrogen_dioxide: computeSubIndex('nitrogen_dioxide', raw.nitrogen_dioxide),
      sulphur_dioxide: computeSubIndex('sulphur_dioxide', raw.sulphur_dioxide),
      ozone: computeSubIndex('ozone', raw.ozone),
      co_mg: computeSubIndex('co_mg', coMg),
    };

    const labelMap = {
      pm2_5: 'PM2.5',
      pm10: 'PM10',
      nitrogen_dioxide: 'NO₂',
      sulphur_dioxide: 'SO₂',
      ozone: 'O₃',
      co_mg: 'CO',
    };

    let maxSub = null;
    let dominantKey = null;

    for (const [key, val] of Object.entries(subIndices)) {
      if (isFiniteNum(val) && (maxSub === null || val > maxSub)) {
        maxSub = val;
        dominantKey = key;
      }
    }

    const category = getCpcbCategory(maxSub);
    return {
      india_aqi: maxSub,
      category: category.label,
      categoryColor: category.color,
      categoryTextColor: category.textColor,
      dominantKey,
      dominantPollutant: dominantKey ? labelMap[dominantKey] : null,
      co_mg: coMg,
      subIndices,
    };
  }

  function getMetricColor(metricKey, value) {
    if (!isFiniteNum(value)) return '#334155';
    const cfg = METRIC_CONFIGS[metricKey];
    if (!cfg) return '#334155';
    for (const tier of cfg.tiers) {
      if (value <= tier.max) return tier.color;
    }
    return cfg.tiers[cfg.tiers.length - 1].color;
  }

  function formatMetricValue(metricKey, value) {
    if (!isFiniteNum(value)) return 'N/A';
    const cfg = METRIC_CONFIGS[metricKey];
    const decimals = cfg ? cfg.decimals : 1;
    return value.toFixed(decimals);
  }

  function meanValid(values) {
    let sum = 0;
    let count = 0;
    for (const v of values) {
      if (isFiniteNum(v)) {
        sum += v;
        count += 1;
      }
    }
    return count > 0 ? sum / count : null;
  }

  // =========================================================================
  // Open-Meteo Data Fetching & Aggregation
  // =========================================================================

  function buildBatchParams(variablesKey, variablesList, extraParams = {}) {
    const params = new URLSearchParams({
      latitude: state.districts.map((d) => d.lat).join(','),
      longitude: state.districts.map((d) => d.lon).join(','),
      [variablesKey]: variablesList.join(','),
      timezone: TIMEZONE,
      ...extraParams,
    });
    return `${OPEN_METEO_AQ_ENDPOINT}?${params.toString()}`;
  }

  function normalizeBatchResponse(payload) {
    return Array.isArray(payload) ? payload : [payload];
  }

  async function fetchLiveSnapshot() {
    if (state.snapshotAbort) state.snapshotAbort.abort();
    const controller = new AbortController();
    state.snapshotAbort = controller;

    setMapStatus('loading', 'Fetching live data for 38 districts...');
    hideBanner();

    const url = buildBatchParams('current', HOURLY_VARS);
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) {
      throw new Error(`Open-Meteo API error (${resp.status})`);
    }
    const items = normalizeBatchResponse(await resp.json());
    if (items.length !== state.districts.length) {
      throw new Error(`Expected ${state.districts.length} district responses, got ${items.length}`);
    }

    const resultMap = new Map();
    let sampleTime = null;

    items.forEach((item, idx) => {
      const d = state.districts[idx];
      const cur = item.current || {};
      if (!sampleTime && cur.time) sampleTime = cur.time;

      const raw = {
        us_aqi: isFiniteNum(cur.us_aqi) ? Math.round(cur.us_aqi) : null,
        pm2_5: isFiniteNum(cur.pm2_5) ? cur.pm2_5 : null,
        pm10: isFiniteNum(cur.pm10) ? cur.pm10 : null,
        nitrogen_dioxide: isFiniteNum(cur.nitrogen_dioxide) ? cur.nitrogen_dioxide : null,
        sulphur_dioxide: isFiniteNum(cur.sulphur_dioxide) ? cur.sulphur_dioxide : null,
        ozone: isFiniteNum(cur.ozone) ? cur.ozone : null,
        carbon_monoxide: isFiniteNum(cur.carbon_monoxide) ? cur.carbon_monoxide : null,
      };
      const cpcb = computeIndiaCpcbAqi(raw);

      resultMap.set(d.dist_name, {
        dist_name: d.dist_name,
        lat: d.lat,
        lon: d.lon,
        mode: 'live',
        timestamp: cur.time ? `${cur.time.replace('T', ' ')} IST` : getTodayIST(),
        validHours: cpcb.india_aqi !== null ? 1 : 0,
        ...raw,
        ...cpcb,
      });
    });

    return { map: resultMap, sampleTime };
  }

  async function fetchHistoricalSnapshot(dateStr) {
    if (state.historicalCache.has(dateStr)) {
      return state.historicalCache.get(dateStr);
    }

    if (state.snapshotAbort) state.snapshotAbort.abort();
    const controller = new AbortController();
    state.snapshotAbort = controller;

    setMapStatus('loading', `Loading CAMS archive for ${dateStr}...`);
    hideBanner();

    const url = buildBatchParams('hourly', HOURLY_VARS, {
      start_date: dateStr,
      end_date: dateStr,
    });

    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) {
      throw new Error(`Open-Meteo archive error (${resp.status})`);
    }
    const items = normalizeBatchResponse(await resp.json());
    if (items.length !== state.districts.length) {
      throw new Error(`Expected ${state.districts.length} district responses, got ${items.length}`);
    }

    const todayIst = getTodayIST();
    const cutoffHour = dateStr === todayIst ? getCurrentHourPrefixIST() : null;
    const resultMap = new Map();

    items.forEach((item, idx) => {
      const d = state.districts[idx];
      const hourly = item.hourly || {};
      const times = hourly.time || [];

      const validIndices = [];
      for (let i = 0; i < times.length; i++) {
        if (!cutoffHour || times[i] <= cutoffHour) {
          validIndices.push(i);
        }
      }

      const pick = (varName) => {
        const arr = hourly[varName] || [];
        return validIndices.map((i) => arr[i]);
      };

      const pm25Vals = pick('pm2_5');
      const raw = {
        us_aqi: (() => {
          const m = meanValid(pick('us_aqi'));
          return m !== null ? Math.round(m) : null;
        })(),
        pm2_5: meanValid(pm25Vals),
        pm10: meanValid(pick('pm10')),
        nitrogen_dioxide: meanValid(pick('nitrogen_dioxide')),
        sulphur_dioxide: meanValid(pick('sulphur_dioxide')),
        ozone: meanValid(pick('ozone')),
        carbon_monoxide: meanValid(pick('carbon_monoxide')),
      };
      const cpcb = computeIndiaCpcbAqi(raw);
      const validHours = pm25Vals.filter(isFiniteNum).length;

      resultMap.set(d.dist_name, {
        dist_name: d.dist_name,
        lat: d.lat,
        lon: d.lon,
        mode: 'historical',
        timestamp: `${dateStr} (24h mean)`,
        validHours,
        ...raw,
        ...cpcb,
      });
    });

    state.historicalCache.set(dateStr, resultMap);
    return resultMap;
  }

  /**
   * Fetches hourly data over the trailing 12-month window (clamped >= 2022-08-01)
   * for a single district, aggregates daily means -> daily CPCB AQI -> monthly means.
   */
  async function fetchDistrictTrailingTrend(district, endDateStr) {
    const { startDate, endDate, clamped } = computeTrailing12MonthWindow(endDateStr);
    const cacheKey = `${district.dist_name}|${startDate}|${endDate}`;

    if (state.trendCache.has(cacheKey)) {
      return state.trendCache.get(cacheKey);
    }

    if (state.trendAbort) state.trendAbort.abort();
    const controller = new AbortController();
    state.trendAbort = controller;

    const params = new URLSearchParams({
      latitude: String(district.lat),
      longitude: String(district.lon),
      hourly: HOURLY_VARS.join(','),
      start_date: startDate,
      end_date: endDate,
      timezone: TIMEZONE,
    });

    const resp = await fetch(`${OPEN_METEO_AQ_ENDPOINT}?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`Trend API error (${resp.status})`);
    }
    const payload = await resp.json();
    const hourly = payload.hourly || {};
    const times = hourly.time || [];

    const todayIst = getTodayIST();
    const cutoffHour = endDate === todayIst ? getCurrentHourPrefixIST() : null;

    // Step 1: Group hourly values into daily buckets (YYYY-MM-DD)
    const dailyBuckets = new Map();
    for (let i = 0; i < times.length; i++) {
      const t = times[i];
      if (cutoffHour && t > cutoffHour) continue;
      const dayKey = t.slice(0, 10);
      if (!dailyBuckets.has(dayKey)) {
        dailyBuckets.set(dayKey, {
          us_aqi: [],
          pm2_5: [],
          pm10: [],
          nitrogen_dioxide: [],
          sulphur_dioxide: [],
          ozone: [],
          carbon_monoxide: [],
        });
      }
      const b = dailyBuckets.get(dayKey);
      for (const v of HOURLY_VARS) {
        const val = hourly[v]?.[i];
        if (isFiniteNum(val)) b[v].push(val);
      }
    }

    // Step 2: Compute daily mean concentrations & daily India CPCB AQI, then group by YYYY-MM
    const monthlyBuckets = new Map();
    for (const [dayKey, b] of dailyBuckets.entries()) {
      const monthKey = dayKey.slice(0, 7);
      const dayRaw = {
        us_aqi: meanValid(b.us_aqi),
        pm2_5: meanValid(b.pm2_5),
        pm10: meanValid(b.pm10),
        nitrogen_dioxide: meanValid(b.nitrogen_dioxide),
        sulphur_dioxide: meanValid(b.sulphur_dioxide),
        ozone: meanValid(b.ozone),
        carbon_monoxide: meanValid(b.carbon_monoxide),
      };
      const dayCpcb = computeIndiaCpcbAqi(dayRaw);
      if (dayCpcb.india_aqi === null && dayRaw.pm2_5 === null) continue;

      if (!monthlyBuckets.has(monthKey)) {
        monthlyBuckets.set(monthKey, {
          india_aqi: [],
          us_aqi: [],
          pm2_5: [],
          pm10: [],
          nitrogen_dioxide: [],
          sulphur_dioxide: [],
          ozone: [],
          co_mg: [],
        });
      }
      const mb = monthlyBuckets.get(monthKey);
      if (isFiniteNum(dayCpcb.india_aqi)) mb.india_aqi.push(dayCpcb.india_aqi);
      if (isFiniteNum(dayRaw.us_aqi)) mb.us_aqi.push(dayRaw.us_aqi);
      if (isFiniteNum(dayRaw.pm2_5)) mb.pm2_5.push(dayRaw.pm2_5);
      if (isFiniteNum(dayRaw.pm10)) mb.pm10.push(dayRaw.pm10);
      if (isFiniteNum(dayRaw.nitrogen_dioxide)) mb.nitrogen_dioxide.push(dayRaw.nitrogen_dioxide);
      if (isFiniteNum(dayRaw.sulphur_dioxide)) mb.sulphur_dioxide.push(dayRaw.sulphur_dioxide);
      if (isFiniteNum(dayRaw.ozone)) mb.ozone.push(dayRaw.ozone);
      if (isFiniteNum(dayCpcb.co_mg)) mb.co_mg.push(dayCpcb.co_mg);
    }

    const sortedMonths = Array.from(monthlyBuckets.keys()).sort();
    const rows = sortedMonths.map((month) => {
      const mb = monthlyBuckets.get(month);
      const indiaAqiMean = meanValid(mb.india_aqi);
      const roundedAqi = indiaAqiMean !== null ? Math.round(indiaAqiMean) : null;
      const cat = getCpcbCategory(roundedAqi);

      const monthlyConcentrations = {
        pm2_5: meanValid(mb.pm2_5),
        pm10: meanValid(mb.pm10),
        nitrogen_dioxide: meanValid(mb.nitrogen_dioxide),
        sulphur_dioxide: meanValid(mb.sulphur_dioxide),
        ozone: meanValid(mb.ozone),
        carbon_monoxide: (() => {
          const co = meanValid(mb.co_mg);
          return co !== null ? co * 1000 : null;
        })(),
      };
      const monthlyCpcb = computeIndiaCpcbAqi(monthlyConcentrations);

      return {
        month,
        label: formatMonthLabel(month),
        india_aqi: indiaAqiMean !== null ? Number(indiaAqiMean.toFixed(1)) : null,
        cpcb_category: cat.label,
        dominant_pollutant: monthlyCpcb.dominantPollutant || '',
        pm2_5: monthlyConcentrations.pm2_5,
        pm10: monthlyConcentrations.pm10,
        nitrogen_dioxide: monthlyConcentrations.nitrogen_dioxide,
        sulphur_dioxide: monthlyConcentrations.sulphur_dioxide,
        ozone: monthlyConcentrations.ozone,
        co_mg: meanValid(mb.co_mg),
        us_aqi: (() => {
          const u = meanValid(mb.us_aqi);
          return u !== null ? Number(u.toFixed(1)) : null;
        })(),
        valid_days: Math.max(mb.india_aqi.length, mb.pm2_5.length),
      };
    });

    const result = {
      district,
      startDate,
      endDate,
      clamped,
      rows,
    };
    state.trendCache.set(cacheKey, result);
    return result;
  }

  // =========================================================================
  // Map Initialization & Choropleth Styling
  // =========================================================================

  async function loadOpenFreeMapNoLabelsBasemap() {
    try {
      const resp = await fetch(OPENFREEMAP_DARK_STYLE_URL);
      if (!resp.ok) {
        throw new Error(`OpenFreeMap style HTTP ${resp.status}`);
      }
      const style = await resp.json();

      // Strip all text/label symbol layers so the open-source basemap has zero labels
      const noLabelStyle = {
        ...style,
        layers: (style.layers || []).filter(
          (layer) => layer.type !== 'symbol' && !layer.layout?.['text-field']
        ),
      };
      delete noLabelStyle.glyphs;
      delete noLabelStyle.sprite;

      if (window.L && typeof L.maplibreGL === 'function') {
        state.basemapLayer = L.maplibreGL({
          style: noLabelStyle,
          pane: 'tilePane',
          interactive: false,
        }).addTo(state.map);

        state.map.attributionControl.addAttribution(
          '&copy; <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
        );
      }
    } catch (err) {
      console.warn('OpenFreeMap label-free basemap failed to load, using dark canvas fallback:', err);
    }
  }

  function initMap() {
    state.map = L.map('map', {
      center: [10.85, 78.65],
      zoom: 7,
      minZoom: 6,
      maxZoom: 13,
      zoomControl: true,
    });

    loadOpenFreeMapNoLabelsBasemap();
  }

  function getDistrictPolygonStyle(distName, isHovered = false) {
    const rec = state.districtData.get(distName);
    const val = rec ? rec[state.activeMetric] : null;
    const fillColor = getMetricColor(state.activeMetric, val);
    const isSelected = state.selectedDistrict && state.selectedDistrict.dist_name === distName;

    return {
      fillColor,
      fillOpacity: isHovered ? 0.84 : isSelected ? 0.82 : 0.68,
      color: isSelected ? '#38bdf8' : isHovered ? '#f8fafc' : '#0f172a',
      weight: isSelected ? 3 : isHovered ? 2.2 : 1.1,
      opacity: 1,
    };
  }

  function buildTooltipHtml(distName) {
    const rec = state.districtData.get(distName);
    const cfg = METRIC_CONFIGS[state.activeMetric];
    if (!rec || rec.india_aqi === null) {
      return `
        <div class="tt-title">${escapeHtml(distName)}</div>
        <div class="tt-row"><span>Status</span><strong>No data</strong></div>
      `;
    }
    const activeVal = formatMetricValue(state.activeMetric, rec[state.activeMetric]);
    const activeUnit =
      state.activeMetric === 'india_aqi' || state.activeMetric === 'us_aqi' ? '' : ` ${cfg.unit}`;

    return `
      <div class="tt-title">${escapeHtml(distName)}</div>
      <div class="tt-row">
        <span>${escapeHtml(cfg.shortLabel)}</span>
        <strong>${activeVal}${activeUnit}</strong>
      </div>
      <div class="tt-row">
        <span>India AQI</span>
        <strong style="color:${rec.categoryColor}">${rec.india_aqi} (${escapeHtml(rec.category)})</strong>
      </div>
      <div class="tt-row">
        <span>Dominant</span>
        <strong>${escapeHtml(rec.dominantPollutant || '--')}</strong>
      </div>
    `;
  }

  function renderGeoJsonLayer(geojson) {
    if (state.geoLayer) {
      state.geoLayer.remove();
    }
    state.layerByName.clear();

    state.geoLayer = L.geoJSON(geojson, {
      style: (feature) => getDistrictPolygonStyle(feature.properties.dist_name),
      onEachFeature: (feature, layer) => {
        const distName = feature.properties.dist_name;
        state.layerByName.set(distName, layer);

        layer.bindTooltip(() => buildTooltipHtml(distName), {
          sticky: true,
          direction: 'top',
          offset: [0, -8],
          className: 'gis-tooltip',
        });

        layer.on('mouseover', () => {
          layer.setStyle(getDistrictPolygonStyle(distName, true));
          if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
            layer.bringToFront();
          }
        });

        layer.on('mouseout', () => {
          layer.setStyle(getDistrictPolygonStyle(distName, false));
          if (state.selectedDistrict) {
            const selLayer = state.layerByName.get(state.selectedDistrict.dist_name);
            if (selLayer) selLayer.bringToFront();
          }
        });

        layer.on('click', () => {
          selectDistrict(distName);
        });
      },
    }).addTo(state.map);

    fitTamilNaduBounds();
  }

  function refreshChoroplethStyles() {
    for (const [distName, layer] of state.layerByName.entries()) {
      layer.setStyle(getDistrictPolygonStyle(distName, false));
    }
    if (state.selectedDistrict) {
      const selLayer = state.layerByName.get(state.selectedDistrict.dist_name);
      if (selLayer) selLayer.bringToFront();
    }
  }

  function fitTamilNaduBounds(animate = false) {
    if (!state.geoLayer) return;
    const bounds = state.geoLayer.getBounds();
    if (animate) {
      state.map.flyToBounds(bounds, { padding: [22, 22], duration: 0.65 });
    } else {
      state.map.fitBounds(bounds, { padding: [22, 22] });
    }
  }

  /**
   * Animation 1: Smooth map camera fly-to + glowing centroid radar pulse ring.
   */
  function focusDistrictWithPulse(district) {
    const layer = state.layerByName.get(district.dist_name);
    if (layer && state.map) {
      const bottomPad = window.innerWidth <= 920 ? 190 : 275;
      state.map.flyToBounds(layer.getBounds(), {
        paddingTopLeft: [24, 58],
        paddingBottomRight: [24, bottomPad],
        maxZoom: 9,
        duration: 0.75,
        easeLinearity: 0.25,
      });
    }

    if (state.pulseMarker) {
      state.pulseMarker.remove();
      state.pulseMarker = null;
    }

    const pulseIcon = L.divIcon({
      className: 'district-pulse-marker',
      iconSize: [48, 48],
      iconAnchor: [24, 24],
      html: `
        <div class="district-pulse-wrap">
          <span class="district-pulse-ring"></span>
          <span class="district-pulse-ring delayed"></span>
          <span class="district-pulse-core"></span>
        </div>
      `,
    });

    state.pulseMarker = L.marker([district.lat, district.lon], {
      icon: pulseIcon,
      interactive: false,
      keyboard: false,
    }).addTo(state.map);
  }

  // =========================================================================
  // UI Rendering (Legend, KPIs, District Inspector, Chart)
  // =========================================================================

  function renderLegend() {
    const cfg = METRIC_CONFIGS[state.activeMetric];
    dom.legendTitle.textContent = `${cfg.label}`;
    dom.activeMetricUnit.textContent = cfg.unit;

    const rowsHtml = cfg.tiers
      .map(
        (t) => `
      <div class="legend-row">
        <span class="legend-swatch-label">
          <span class="legend-swatch" style="background:${t.color}"></span>
          <span>${escapeHtml(t.label)}</span>
        </span>
        <span class="legend-range">${escapeHtml(t.range)}</span>
      </div>
    `
      )
      .join('');

    dom.legendItems.innerHTML =
      rowsHtml +
      `
      <div class="legend-row">
        <span class="legend-swatch-label">
          <span class="legend-swatch" style="background:#334155"></span>
          <span>No Data</span>
        </span>
        <span class="legend-range">--</span>
      </div>
    `;
  }

  function renderStateKpis() {
    const valid = Array.from(state.districtData.values()).filter((r) => isFiniteNum(r.india_aqi));
    if (valid.length === 0) {
      dom.kpiStateAvg.textContent = 'N/A';
      dom.kpiCleanest.textContent = 'N/A';
      dom.kpiWorst.textContent = 'N/A';
      dom.kpiCleanestBtn.dataset.dist = '';
      dom.kpiWorstBtn.dataset.dist = '';
      return;
    }

    const avg = Math.round(valid.reduce((s, r) => s + r.india_aqi, 0) / valid.length);
    const avgCat = getCpcbCategory(avg);
    dom.kpiStateAvg.innerHTML = `<span style="color:${avgCat.color}">${avg}</span> (${avgCat.label})`;

    const sorted = [...valid].sort((a, b) => a.india_aqi - b.india_aqi);
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];

    dom.kpiCleanest.innerHTML = `${escapeHtml(best.dist_name)} <span style="color:${best.categoryColor}">(${best.india_aqi})</span>`;
    dom.kpiWorst.innerHTML = `${escapeHtml(worst.dist_name)} <span style="color:${worst.categoryColor}">(${worst.india_aqi})</span>`;
    dom.kpiCleanestBtn.dataset.dist = best.dist_name;
    dom.kpiWorstBtn.dataset.dist = worst.dist_name;
  }

  function renderDistrictInspectorSnapshot() {
    if (!state.selectedDistrict) {
      dom.inspectorEmpty.classList.remove('hidden');
      dom.inspectorContent.classList.add('hidden');
      return;
    }

    const distName = state.selectedDistrict.dist_name;
    const rec = state.districtData.get(distName);

    dom.inspectorEmpty.classList.add('hidden');
    dom.inspectorContent.classList.remove('hidden');

    dom.selectedDistName.textContent = distName;
    dom.selectedDistCoords.textContent = `${state.selectedDistrict.lat.toFixed(4)}° N, ${state.selectedDistrict.lon.toFixed(4)}° E`;

    if (!rec || rec.india_aqi === null) {
      dom.selectedIndiaAqi.textContent = 'N/A';
      dom.selectedAqiBox.style.background = '#17223a';
      dom.selectedAqiBox.style.color = '#cbd5e1';
      dom.selectedAqiBox.style.borderColor = 'rgba(148, 163, 184, 0.28)';
      dom.selectedCpcbCategory.textContent = 'No Data';
      dom.selectedCpcbCategory.style.background = '#1e293b';
      dom.selectedCpcbCategory.style.color = '#cbd5e1';
      dom.selectedDominantPollutant.textContent = 'Dominant: --';
      dom.selectedUsAqi.textContent = 'US AQI: N/A';
    } else {
      dom.selectedIndiaAqi.textContent = String(rec.india_aqi);
      dom.selectedAqiBox.style.background = rec.categoryColor;
      dom.selectedAqiBox.style.color = rec.categoryTextColor;
      dom.selectedAqiBox.style.borderColor = rec.categoryColor;

      dom.selectedCpcbCategory.textContent = rec.category;
      dom.selectedCpcbCategory.style.background = rec.categoryColor;
      dom.selectedCpcbCategory.style.color = rec.categoryTextColor;
      dom.selectedCpcbCategory.style.borderColor = rec.categoryColor;

      dom.selectedDominantPollutant.textContent = `Dominant: ${rec.dominantPollutant || '--'}`;
      dom.selectedUsAqi.textContent = `US AQI: ${isFiniteNum(rec.us_aqi) ? rec.us_aqi : 'N/A'}`;
    }

    // Render 6 pollutant cards
    const cardsHtml = POLLUTANT_META.map((p) => {
      const val = rec ? rec[p.key] : null;
      const subIdx = rec && rec.subIndices ? rec.subIndices[p.subKey] : null;
      const isDominant = rec && rec.dominantKey === p.key;
      const valText = isFiniteNum(val) ? val.toFixed(p.decimals) : 'N/A';
      const subText = isFiniteNum(subIdx) ? `Sub-idx: ${subIdx}` : 'Sub-idx: --';
      const coRawHint =
        p.key === 'co_mg' && rec && isFiniteNum(rec.carbon_monoxide)
          ? ` (${Math.round(rec.carbon_monoxide)} µg/m³)`
          : '';

      return `
        <div class="pollutant-card ${isDominant ? 'dominant' : ''}">
          <div class="pollutant-top">
            <span class="pollutant-name">${p.label}</span>
            ${isDominant ? '<span class="dominant-tag">MAX</span>' : ''}
          </div>
          <div class="pollutant-val">${valText}</div>
          <div class="pollutant-sub">${p.unit}${coRawHint}</div>
          <div class="pollutant-sub">${subText}</div>
        </div>
      `;
    }).join('');

    dom.pollutantCards.innerHTML = cardsHtml;
    updateMapTrendHeader();
  }

  function updateMapTrendHeader() {
    if (!state.selectedDistrict) return;
    const distName = state.selectedDistrict.dist_name;
    const rec = state.districtData.get(distName);
    dom.mapTrendDistName.textContent = distName;

    if (!rec || rec.india_aqi === null) {
      dom.mapTrendAqiBadge.textContent = 'No Data';
      dom.mapTrendAqiBadge.style.background = '#1e293b';
      dom.mapTrendAqiBadge.style.color = '#cbd5e1';
      dom.mapTrendAqiBadge.style.borderColor = 'rgba(148, 163, 184, 0.28)';
    } else {
      dom.mapTrendAqiBadge.textContent = `IND-AQI ${rec.india_aqi} • ${rec.category}`;
      dom.mapTrendAqiBadge.style.background = rec.categoryColor;
      dom.mapTrendAqiBadge.style.color = rec.categoryTextColor;
      dom.mapTrendAqiBadge.style.borderColor = rec.categoryColor;
    }
  }

  /**
   * Animation 2: Spring reveal / switch animation for the floating map trend overlay.
   */
  function openMapTrendPanel(isSwitchingDistrict = false) {
    const wasHidden = dom.mapTrendPanel.classList.contains('hidden');
    dom.mapTrendPanel.classList.remove('hidden', 'animate-enter', 'animate-switch');
    // Force reflow so switching districts replays the subtle transition cleanly
    void dom.mapTrendPanel.offsetWidth;
    dom.mapTrendPanel.classList.add(wasHidden || !isSwitchingDistrict ? 'animate-enter' : 'animate-switch');

    state.mapTrendOpen = true;
    dom.appShell.classList.add('trend-open');
    dom.inspectorTrendHint.textContent = '12-Month Trend active on map';
    dom.btnReopenMapTrend.classList.add('hidden');
  }

  function closeMapTrendPanel() {
    dom.mapTrendPanel.classList.add('hidden');
    dom.mapTrendPanel.classList.remove('animate-enter', 'animate-switch');
    state.mapTrendOpen = false;
    dom.appShell.classList.remove('trend-open');
    if (state.selectedDistrict) {
      dom.inspectorTrendHint.textContent = 'Trend overlay hidden';
      dom.btnReopenMapTrend.classList.remove('hidden');
    }
  }

  function renderTrendChart(trendResult) {
    const rows = trendResult.rows;
    const windowText = `${trendResult.startDate} → ${trendResult.endDate}${
      trendResult.clamped ? ' (clamped ≥ 2022-08-01)' : ''
    }`;
    dom.trendWindowLabel.textContent = windowText;

    if (!rows || rows.length === 0) {
      dom.chartEmptyMsg.textContent = `No CAMS archive data available for ${trendResult.startDate} to ${trendResult.endDate}.`;
      dom.chartEmpty.classList.remove('hidden');
      dom.trendStatusPill.textContent = '0 months';
      dom.btnExportTrend.disabled = true;
      dom.btnMapExportTrend.disabled = true;
      if (state.trendChart) {
        state.trendChart.destroy();
        state.trendChart = null;
      }
      return;
    }

    dom.chartEmpty.classList.add('hidden');
    dom.trendStatusPill.textContent = `${rows.length} mo`;
    dom.btnExportTrend.disabled = false;
    dom.btnMapExportTrend.disabled = false;

    const labels = rows.map((r) => r.label);
    const aqiSeries = rows.map((r) => r.india_aqi);
    const pm25Series = rows.map((r) => (isFiniteNum(r.pm2_5) ? Number(r.pm2_5.toFixed(1)) : null));

    if (state.trendChart) {
      state.trendChart.destroy();
    }

    const ctx = dom.trendCanvas.getContext('2d');
    state.trendChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'India AQI',
            data: aqiSeries,
            yAxisID: 'yAqi',
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56, 189, 248, 0.16)',
            borderWidth: 2.2,
            pointRadius: 3.5,
            pointHoverRadius: 5.5,
            pointBackgroundColor: rows.map((r) => getCpcbCategory(r.india_aqi).color),
            pointBorderColor: '#0b1120',
            pointBorderWidth: 1.5,
            tension: 0.28,
            fill: true,
          },
          {
            label: 'PM2.5 (µg/m³)',
            data: pm25Series,
            yAxisID: 'yPm',
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245, 158, 11, 0.08)',
            borderWidth: 1.8,
            borderDash: [4, 3],
            pointRadius: 2.5,
            pointHoverRadius: 4.5,
            pointBackgroundColor: '#f59e0b',
            tension: 0.28,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        // Animation 3: Progressive left-to-right staggered Chart.js trend draw
        animation: {
          duration: 850,
          easing: 'easeOutQuart',
          delay: (ctx) =>
            ctx.type === 'data' && ctx.mode === 'default' ? ctx.dataIndex * 45 : 0,
        },
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            display: true,
            labels: {
              color: '#cbd5e1',
              boxWidth: 11,
              boxHeight: 11,
              font: { family: 'Inter, sans-serif', size: 11 },
            },
          },
          tooltip: {
            backgroundColor: 'rgba(11, 17, 32, 0.96)',
            borderColor: 'rgba(148, 163, 184, 0.35)',
            borderWidth: 1,
            titleColor: '#f8fafc',
            bodyColor: '#cbd5e1',
            padding: 9,
            callbacks: {
              afterBody: (items) => {
                const idx = items[0]?.dataIndex;
                if (idx === undefined) return '';
                const row = rows[idx];
                return `Category: ${row.cpcb_category} (${row.valid_days}d)`;
              },
            },
          },
        },
        scales: {
          x: {
            ticks: {
              color: '#94a3b8',
              maxRotation: 35,
              autoSkip: true,
              font: { family: 'JetBrains Mono, monospace', size: 10 },
            },
            grid: {
              color: 'rgba(148, 163, 184, 0.08)',
            },
          },
          yAqi: {
            type: 'linear',
            position: 'left',
            beginAtZero: true,
            title: {
              display: true,
              text: 'India AQI',
              color: '#38bdf8',
              font: { size: 10 },
            },
            ticks: {
              color: '#94a3b8',
              font: { family: 'JetBrains Mono, monospace', size: 10 },
            },
            grid: {
              color: 'rgba(148, 163, 184, 0.08)',
            },
          },
          yPm: {
            type: 'linear',
            position: 'right',
            beginAtZero: true,
            title: {
              display: true,
              text: 'PM2.5 (µg/m³)',
              color: '#f59e0b',
              font: { size: 10 },
            },
            ticks: {
              color: '#94a3b8',
              font: { family: 'JetBrains Mono, monospace', size: 10 },
            },
            grid: {
              drawOnChartArea: false,
            },
          },
        },
      },
    });
  }

  // =========================================================================
  // District Selection & Controllers
  // =========================================================================

  async function selectDistrict(distName) {
    const district = state.districts.find((d) => d.dist_name === distName);
    if (!district) return;

    const isSwitching = Boolean(state.selectedDistrict);
    state.selectedDistrict = district;
    dom.districtSelect.value = distName;
    refreshChoroplethStyles();
    renderDistrictInspectorSnapshot();
    openMapTrendPanel(isSwitching);
    focusDistrictWithPulse(district);

    await loadTrendForSelectedDistrict();
  }

  async function loadTrendForSelectedDistrict() {
    if (!state.selectedDistrict) return;

    const endDate = state.mode === 'live' ? getTodayIST() : state.viewingDate;
    const { startDate, clamped } = computeTrailing12MonthWindow(endDate);
    dom.trendWindowLabel.textContent = `${startDate} → ${endDate}${clamped ? ' (clamped ≥ 2022-08-01)' : ''}`;
    dom.trendStatusPill.textContent = 'Loading...';
    dom.chartEmpty.classList.add('hidden');
    dom.chartLoading.classList.remove('hidden');
    dom.btnExportTrend.disabled = true;
    dom.btnMapExportTrend.disabled = true;
    state.selectedTrend = null;

    try {
      const trendResult = await fetchDistrictTrailingTrend(state.selectedDistrict, endDate);
      // Verify selection hasn't changed while awaiting
      if (!state.selectedDistrict || state.selectedDistrict.dist_name !== trendResult.district.dist_name) {
        return;
      }
      state.selectedTrend = trendResult;
      dom.chartLoading.classList.add('hidden');
      renderTrendChart(trendResult);
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error('Failed to load trailing 12-month trend:', err);
      dom.chartLoading.classList.add('hidden');
      dom.chartEmptyMsg.textContent = 'Failed to fetch 12-month archive from Open-Meteo. Click district again to retry.';
      dom.chartEmpty.classList.remove('hidden');
      dom.trendStatusPill.textContent = 'Error';
    }
  }

  async function loadLiveView({ isAutoRefresh = false } = {}) {
    state.mode = 'live';
    state.viewingDate = getTodayIST();
    dom.datePicker.value = state.viewingDate;
    updateModeUI();

    try {
      const { map } = await fetchLiveSnapshot();
      // Ignore if user switched to historical while fetch was running
      if (state.mode !== 'live') return;

      state.districtData = map;
      state.lastUpdatedDate = new Date();
      if (!state.nextRefreshAt || state.nextRefreshAt <= Date.now()) {
        state.nextRefreshAt = getNextQuarterHourTimestamp(Date.now() + 50);
      }

      dom.lastUpdatedIst.textContent = formatTimestampIST(state.lastUpdatedDate);
      dom.exportSnapshotTag.textContent = `Live (${state.viewingDate})`;
      dom.btnExportAll.disabled = false;
      updateCountdownDisplay();

      setMapStatus('live', `Live IST • 38 Districts Updated`);
      refreshChoroplethStyles();
      renderStateKpis();

      if (state.selectedDistrict) {
        renderDistrictInspectorSnapshot();
        if (!isAutoRefresh || state.selectedTrend?.endDate !== state.viewingDate) {
          await loadTrendForSelectedDistrict();
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error('Live snapshot error:', err);
      setMapStatus('error', 'Live fetch failed');
      showBanner(`Unable to fetch live data from Open-Meteo: ${err.message}`, true);
    }
  }

  async function loadHistoricalView(dateStr) {
    const today = getTodayIST();
    if (!dateStr) return;

    let normalizedDate = dateStr;
    if (normalizedDate < MIN_ARCHIVE_DATE) normalizedDate = MIN_ARCHIVE_DATE;
    if (normalizedDate > today) normalizedDate = today;

    state.mode = 'historical';
    state.viewingDate = normalizedDate;
    dom.datePicker.value = normalizedDate;
    updateModeUI();

    try {
      const map = await fetchHistoricalSnapshot(normalizedDate);
      if (state.mode !== 'historical' || state.viewingDate !== normalizedDate) return;

      state.districtData = map;
      const validDistricts = Array.from(map.values()).filter((r) => r.india_aqi !== null).length;

      dom.lastUpdatedIst.textContent = `${normalizedDate} (24h Mean)`;
      dom.exportSnapshotTag.textContent = `Archive: ${normalizedDate}`;
      dom.btnExportAll.disabled = false;

      if (validDistricts === 0) {
        setMapStatus('archive', `Archive ${normalizedDate} • No data`);
        showBanner(
          `No CAMS archive records exist for ${normalizedDate} (Open-Meteo CAMS historical values begin 2022-08-04 IST).`,
          false
        );
      } else {
        setMapStatus('archive', `Archive ${normalizedDate} • ${validDistricts}/38 Districts`);
      }

      refreshChoroplethStyles();
      renderStateKpis();

      if (state.selectedDistrict) {
        renderDistrictInspectorSnapshot();
        await loadTrendForSelectedDistrict();
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error('Historical snapshot error:', err);
      setMapStatus('error', 'Archive fetch failed');
      showBanner(`Unable to fetch historical data for ${normalizedDate}: ${err.message}`, true);
    }
  }

  function updateModeUI() {
    const isLive = state.mode === 'live';
    dom.btnModeLive.classList.toggle('active', isLive);
    dom.btnModeLive.setAttribute('aria-selected', String(isLive));
    dom.btnModeHistorical.classList.toggle('active', !isLive);
    dom.btnModeHistorical.setAttribute('aria-selected', String(!isLive));

    dom.liveIndicatorDot.classList.toggle('historical', !isLive);
    dom.headerModeBadge.textContent = isLive
      ? 'LIVE • TAMIL NADU (38)'
      : `ARCHIVE ${state.viewingDate} • TN (38)`;
    dom.btnRefreshNow.disabled = !isLive;
    dom.countdownLabel.textContent = isLive ? '15m Clock Sync' : 'Viewing Mode';

    if (!isLive) {
      dom.refreshCountdown.textContent = 'Historical';
    } else {
      updateCountdownDisplay();
    }
  }

  function updateCountdownDisplay() {
    if (state.mode !== 'live' || !state.nextRefreshAt) return;
    const remainingSec = Math.max(0, Math.floor((state.nextRefreshAt - Date.now()) / 1000));
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;
    const clockSlot = formatTimeOnlyIST(state.nextRefreshAt);
    dom.refreshCountdown.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} @ ${clockSlot}`;
  }

  function scheduleNextQuarterHourRefresh() {
    if (state.liveTimerId) {
      clearTimeout(state.liveTimerId);
    }
    const targetMs = getNextQuarterHourTimestamp(Date.now() + 50);
    state.nextRefreshAt = targetMs;
    updateCountdownDisplay();

    const delayMs = Math.max(250, targetMs - Date.now());
    state.liveTimerId = setTimeout(async () => {
      if (targetMs - Date.now() > 50) {
        scheduleNextQuarterHourRefresh();
        return;
      }
      if (state.mode === 'live') {
        await loadLiveView({ isAutoRefresh: true });
      }
      scheduleNextQuarterHourRefresh();
    }, delayMs);
  }

  function setMapStatus(kind, text) {
    dom.mapStatusDot.className = `status-dot ${kind}`;
    dom.mapStatusText.textContent = text;
  }

  function showBanner(msg, isError = false) {
    dom.statusBanner.textContent = msg;
    dom.statusBanner.classList.remove('hidden', 'error');
    if (isError) dom.statusBanner.classList.add('error');
  }

  function hideBanner() {
    dom.statusBanner.classList.add('hidden');
    dom.statusBanner.textContent = '';
  }

  // =========================================================================
  // CSV Export Builders
  // =========================================================================

  function csvCell(val) {
    if (val === null || val === undefined || (typeof val === 'number' && !Number.isFinite(val))) {
      return '';
    }
    const str = String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function downloadCsvFile(filename, headers, rows) {
    const lines = [headers.map(csvCell).join(',')];
    for (const row of rows) {
      lines.push(row.map(csvCell).join(','));
    }
    const bom = '\uFEFF';
    const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportAllDistrictsCsv() {
    if (state.districtData.size === 0) return;

    const headers = [
      'district',
      'latitude',
      'longitude',
      'mode',
      'observation_ist',
      'india_aqi',
      'cpcb_category',
      'dominant_pollutant',
      'us_aqi',
      'pm2_5_ugm3',
      'pm10_ugm3',
      'no2_ugm3',
      'so2_ugm3',
      'o3_ugm3',
      'co_mgm3',
      'co_ugm3',
      'valid_hours',
    ];

    const sortedDistricts = [...state.districts].sort((a, b) =>
      a.dist_name.localeCompare(b.dist_name)
    );

    const rows = sortedDistricts.map((d) => {
      const r = state.districtData.get(d.dist_name) || {};
      const fmt = (v, dec) => (isFiniteNum(v) ? v.toFixed(dec) : '');
      return [
        d.dist_name,
        d.lat,
        d.lon,
        state.mode,
        r.timestamp || '',
        isFiniteNum(r.india_aqi) ? r.india_aqi : '',
        r.category || '',
        r.dominantPollutant || '',
        isFiniteNum(r.us_aqi) ? r.us_aqi : '',
        fmt(r.pm2_5, 2),
        fmt(r.pm10, 2),
        fmt(r.nitrogen_dioxide, 2),
        fmt(r.sulphur_dioxide, 2),
        fmt(r.ozone, 2),
        fmt(r.co_mg, 4),
        fmt(r.carbon_monoxide, 2),
        r.validHours ?? '',
      ];
    });

    const dateTag = state.viewingDate || getTodayIST();
    const filename =
      state.mode === 'live'
        ? `tn_38_districts_aqi_live_${dateTag}.csv`
        : `tn_38_districts_aqi_${dateTag}.csv`;
    downloadCsvFile(filename, headers, rows);
  }

  function exportSelectedTrendCsv() {
    const trend = state.selectedTrend;
    if (!trend || !trend.rows || trend.rows.length === 0) return;

    const headers = [
      'district',
      'latitude',
      'longitude',
      'month',
      'india_aqi_mean',
      'cpcb_category',
      'dominant_pollutant',
      'pm2_5_ugm3_mean',
      'pm10_ugm3_mean',
      'no2_ugm3_mean',
      'so2_ugm3_mean',
      'o3_ugm3_mean',
      'co_mgm3_mean',
      'us_aqi_mean',
      'valid_days',
    ];

    const fmt = (v, dec) => (isFiniteNum(v) ? v.toFixed(dec) : '');
    const rows = trend.rows.map((r) => [
      trend.district.dist_name,
      trend.district.lat,
      trend.district.lon,
      r.month,
      isFiniteNum(r.india_aqi) ? r.india_aqi.toFixed(1) : '',
      r.cpcb_category,
      r.dominant_pollutant,
      fmt(r.pm2_5, 2),
      fmt(r.pm10, 2),
      fmt(r.nitrogen_dioxide, 2),
      fmt(r.sulphur_dioxide, 2),
      fmt(r.ozone, 2),
      fmt(r.co_mg, 4),
      isFiniteNum(r.us_aqi) ? r.us_aqi.toFixed(1) : '',
      r.valid_days,
    ]);

    const slug = trend.district.dist_name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const filename = `tn_trend_${slug}_${trend.startDate}_to_${trend.endDate}.csv`;
    downloadCsvFile(filename, headers, rows);
  }

  // =========================================================================
  // Utilities & Event Wiring
  // =========================================================================

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function populateDistrictSelect() {
    const sorted = [...state.districts].sort((a, b) => a.dist_name.localeCompare(b.dist_name));
    const options = ['<option value="">Select a district...</option>'].concat(
      sorted.map((d) => `<option value="${escapeHtml(d.dist_name)}">${escapeHtml(d.dist_name)}</option>`)
    );
    dom.districtSelect.innerHTML = options.join('');
  }

  function bindEvents() {
    dom.btnModeLive.addEventListener('click', () => {
      if (state.mode !== 'live') {
        loadLiveView();
      }
    });

    dom.btnModeHistorical.addEventListener('click', () => {
      const picked = dom.datePicker.value || getTodayIST();
      loadHistoricalView(picked);
    });

    dom.btnApplyDate.addEventListener('click', () => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(dom.datePicker.value)) {
        loadHistoricalView(dom.datePicker.value);
      }
    });

    dom.datePicker.addEventListener('change', () => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(dom.datePicker.value)) {
        loadHistoricalView(dom.datePicker.value);
      }
    });

    dom.btnRefreshNow.addEventListener('click', () => {
      if (state.mode === 'live') {
        loadLiveView();
      }
    });

    dom.metricSwitcher.addEventListener('click', (e) => {
      const btn = e.target.closest('.metric-btn');
      if (!btn) return;
      const metric = btn.dataset.metric;
      if (!metric || !METRIC_CONFIGS[metric] || metric === state.activeMetric) return;

      state.activeMetric = metric;
      dom.metricSwitcher.querySelectorAll('.metric-btn').forEach((el) => {
        el.classList.toggle('active', el.dataset.metric === metric);
      });
      renderLegend();
      refreshChoroplethStyles();
    });

    dom.districtSelect.addEventListener('change', () => {
      const name = dom.districtSelect.value;
      if (name) selectDistrict(name);
    });

    dom.kpiCleanestBtn.addEventListener('click', () => {
      const dist = dom.kpiCleanestBtn.dataset.dist;
      if (dist) selectDistrict(dist);
    });

    dom.kpiWorstBtn.addEventListener('click', () => {
      const dist = dom.kpiWorstBtn.dataset.dist;
      if (dist) selectDistrict(dist);
    });

    dom.btnExportAll.addEventListener('click', exportAllDistrictsCsv);
    dom.btnExportTrend.addEventListener('click', exportSelectedTrendCsv);
    dom.btnMapExportTrend.addEventListener('click', exportSelectedTrendCsv);
    dom.btnCloseMapTrend.addEventListener('click', closeMapTrendPanel);
    dom.btnReopenMapTrend.addEventListener('click', () => openMapTrendPanel(false));
    dom.btnFitBounds.addEventListener('click', () => fitTamilNaduBounds(true));

    dom.btnToggleMap.addEventListener('click', () => {
      dom.appShell.classList.add('map-expanded');
      setTimeout(() => state.map && state.map.invalidateSize(), 150);
    });

    dom.btnOpenPanel.addEventListener('click', () => {
      dom.appShell.classList.remove('map-expanded');
      setTimeout(() => state.map && state.map.invalidateSize(), 150);
    });

    dom.btnOpenCredits.addEventListener('click', () => {
      dom.creditsModal.classList.remove('hidden');
    });

    dom.btnCloseCredits.addEventListener('click', () => {
      dom.creditsModal.classList.add('hidden');
    });

    dom.creditsModal.addEventListener('click', (e) => {
      if (e.target === dom.creditsModal) {
        dom.creditsModal.classList.add('hidden');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dom.creditsModal.classList.contains('hidden')) {
        dom.creditsModal.classList.add('hidden');
      }
    });

    dom.btnCopyCitation.addEventListener('click', async () => {
      const text = dom.citationText.textContent.trim();
      try {
        await navigator.clipboard.writeText(text);
        dom.btnCopyCitation.textContent = 'Copied!';
      } catch {
        dom.btnCopyCitation.textContent = 'Copy manually';
      }
      setTimeout(() => {
        dom.btnCopyCitation.textContent = 'Copy BibTeX & APA';
      }, 2000);
    });
  }

  // =========================================================================
  // Bootstrap
  // =========================================================================

  async function fetchDistrictGeoJson() {
    let lastError = 'HTTP error';
    for (const candidatePath of GEOJSON_CANDIDATES) {
      try {
        const resp = await fetch(candidatePath);
        if (resp.ok) {
          return await resp.json();
        }
        lastError = `${resp.status}`;
      } catch (err) {
        lastError = err.message;
      }
    }
    throw new Error(`Could not load ${GEOJSON_CANDIDATES.join(' or ')} (${lastError})`);
  }

  async function init() {
    const todayIst = getTodayIST();
    state.viewingDate = todayIst;
    dom.datePicker.min = MIN_ARCHIVE_DATE;
    dom.datePicker.max = todayIst;
    dom.datePicker.value = todayIst;

    initMap();
    renderLegend();
    bindEvents();

    try {
      const geojson = await fetchDistrictGeoJson();
      state.districts = (geojson.features || []).map((feature) => ({
        dist_name: feature.properties.dist_name,
        lat: Number(feature.properties.lat),
        lon: Number(feature.properties.lon),
        feature,
      }));

      populateDistrictSelect();
      renderGeoJsonLayer(geojson);

      // Initial live batch load
      await loadLiveView();

      // Wall-clock 15-minute synchronized auto-refresh (:00, :15, :30, :45 IST)
      scheduleNextQuarterHourRefresh();

      // 1-second UI countdown ticker
      state.countdownTimerId = setInterval(updateCountdownDisplay, 1000);
    } catch (err) {
      console.error('Portal initialization failed:', err);
      setMapStatus('error', 'Failed to initialize GeoJSON');
      showBanner(`Initialization error: ${err.message}`, true);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
