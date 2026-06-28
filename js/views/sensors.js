import { getStates } from '../api.js';

const SENSOR_DOMAINS = ['sensor', 'binary_sensor'];

const SENSOR_ICONS = {
  temperature: '🌡️',
  humidity: '💧',
  motion: '🚶',
  occupancy: '👤',
  door: '🚪',
  window: '🪟',
  smoke: '🔥',
  co2: '💨',
  pressure: '🌀',
  illuminance: '☀️',
  voltage: '⚡',
  current: '🔌',
  power: '💡',
  energy: '🔋',
  battery: '🔋',
  default: '📡',
};

const DEVICE_CLASS_UNITS = {
  temperature: '°C',
  humidity: '%',
  pressure: 'hPa',
  illuminance: 'lx',
  co2: 'ppm',
  voltage: 'V',
  current: 'A',
  power: 'W',
  energy: 'kWh',
  battery: '%',
};

function getSensorIcon(entity) {
  const deviceClass = entity.attributes?.device_class || '';
  const entityId = entity.entity_id || '';

  for (const [key, icon] of Object.entries(SENSOR_ICONS)) {
    if (deviceClass.includes(key) || entityId.includes(key)) {
      return icon;
    }
  }
  return SENSOR_ICONS.default;
}

function formatState(entity) {
  const state = entity.state;
  const deviceClass = entity.attributes?.device_class || '';
  const unit = entity.attributes?.unit_of_measurement || DEVICE_CLASS_UNITS[deviceClass] || '';

  if (entity.entity_id.startsWith('binary_sensor.')) {
    return formatBinaryState(state, deviceClass);
  }

  if (state === 'unavailable') return '利用不可';
  if (state === 'unknown') return '不明';

  const numVal = parseFloat(state);
  if (!isNaN(numVal)) {
    return `${numVal.toLocaleString('ja-JP', { maximumFractionDigits: 1 })} ${unit}`.trim();
  }

  return `${state} ${unit}`.trim();
}

function formatBinaryState(state, deviceClass) {
  const stateMap = {
    motion: { 'on': '検知中', 'off': '検知なし' },
    occupancy: { 'on': '在室中', 'off': '不在' },
    door: { 'on': '開いている', 'off': '閉まっている' },
    window: { 'on': '開いている', 'off': '閉まっている' },
    smoke: { 'on': '警報中', 'off': '正常' },
    battery: { 'on': '低残量', 'off': '正常' },
    default: { 'on': 'オン', 'off': 'オフ' },
  };

  const map = stateMap[deviceClass] || stateMap.default;
  return map[state] || state;
}

function getBinaryStateClass(entity) {
  const state = entity.state;
  const deviceClass = entity.attributes?.device_class || '';

  if (state === 'on') {
    if (['smoke', 'battery'].includes(deviceClass)) return 'state-alert';
    return 'state-active';
  }
  return 'state-inactive';
}

function getStateClass(entity) {
  if (entity.entity_id.startsWith('binary_sensor.')) {
    return getBinaryStateClass(entity);
  }
  if (entity.state === 'unavailable' || entity.state === 'unknown') {
    return 'state-unavailable';
  }
  return 'state-normal';
}

function formatLastUpdated(dateStr) {
  if (!dateStr) return '';
  try {
    const date = new Date(dateStr);
    return date.toLocaleString('ja-JP', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

function groupSensorsByDomain(entities) {
  return {
    sensors: entities.filter(e => e.entity_id.startsWith('sensor.')),
    binarySensors: entities.filter(e => e.entity_id.startsWith('binary_sensor.')),
  };
}

function groupByDeviceClass(entities) {
  const groups = {};
  entities.forEach(entity => {
    const deviceClass = entity.attributes?.device_class || 'その他';
    if (!groups[deviceClass]) {
      groups[deviceClass] = [];
    }
    groups[deviceClass].push(entity);
  });
  return groups;
}

function deviceClassLabel(deviceClass) {
  const labels = {
    temperature: '温度',
    humidity: '湿度',
    motion: '人感センサー',
    occupancy: '在室センサー',
    door: 'ドアセンサー',
    window: '窓センサー',
    smoke: '煙感知器',
    co2: 'CO2センサー',
    pressure: '気圧センサー',
    illuminance: '照度センサー',
    voltage: '電圧センサー',
    current: '電流センサー',
    power: '電力センサー',
    energy: '消費電力量センサー',
    battery: 'バッテリーセンサー',
    'その他': 'その他のセンサー',
  };
  return labels[deviceClass] || deviceClass;
}

function renderSensorCard(entity) {
  const icon = getSensorIcon(entity);
  const stateText = formatState(entity);
  const stateClass = getStateClass(entity);
  const lastUpdated = formatLastUpdated(entity.last_updated);
  const friendlyName = entity.attributes?.friendly_name || entity.entity_id;

  return `
    <div class="sensor-card ${stateClass}" data-entity-id="${entity.entity_id}">
      <div class="sensor-icon">${icon}</div>
      <div class="sensor-info">
        <div class="sensor-name">${escapeHtml(friendlyName)}</div>
        <div class="sensor-state ${stateClass}">${escapeHtml(stateText)}</div>
        <div class="sensor-entity-id">${escapeHtml(entity.entity_id)}</div>
        ${lastUpdated ? `<div class="sensor-updated">更新: ${lastUpdated}</div>` : ''}
      </div>
    </div>
  `;
}

function renderGroupedSensors(title, entities) {
  if (!entities || entities.length === 0) return '';

  const groups = groupByDeviceClass(entities);
  let html = `<section class="sensor-section">
    <h2 class="section-title">${escapeHtml(title)}</h2>`;

  for (const [deviceClass, groupEntities] of Object.entries(groups)) {
    html += `
      <div class="sensor-group">
        <h3 class="group-title">${escapeHtml(deviceClassLabel(deviceClass))}</h3>
        <div class="sensor-grid">
          ${groupEntities.map(renderSensorCard).join('')}
        </div>
      </div>
    `;
  }

  html += `</section>`;
  return html;
}

function renderSummaryBar(entities) {
  const total = entities.length;
  const unavailable = entities.filter(e => e.state === 'unavailable').length;
  const alerting = entities.filter(e => {
    const dc = e.attributes?.device_class || '';
    return e.state === 'on' && ['smoke', 'battery'].includes(dc);
  }).length;
  const active = entities.filter(e => e.entity_id.startsWith('binary_sensor.') && e.state === 'on').length;

  return `
    <div class="sensors-summary">
      <div class="summary-item">
        <span class="summary-label">総センサー数</span>
        <span class="summary-value">${total}</span>
      </div>
      <div class="summary-item">
        <span class="summary-label">アクティブ</span>
        <span class="summary-value state-active">${active}</span>
      </div>
      ${alerting > 0 ? `
      <div class="summary-item">
        <span class="summary-label">⚠️ 警告</span>
        <span class="summary-value state-alert">${alerting}</span>
      </div>` : ''}
      ${unavailable > 0 ? `
      <div class="summary-item">
        <span class="summary-label">利用不可</span>
        <span class="summary-value state-unavailable">${unavailable}</span>
      </div>` : ''}
    </div>
  `;
}

function escapeHtml(str) {
  if (typeof str !== 'string') return String(str ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderError(message) {
  return `
    <div class="view-error">
      <div class="error-icon">⚠️</div>
      <div class="error-message">${escapeHtml(message)}</div>
      <button class="btn btn-primary" id="sensors-retry-btn">再試行</button>
    </div>
  `;
}

function renderLoading() {
  return `
    <div class="view-loading">
      <div class="loading-spinner"></div>
      <div class="loading-text">センサーデータを読み込み中...</div>
    </div>
  `;
}

function renderEmpty() {
  return `
    <div class="view-empty">
      <div class="empty-icon">📡</div>
      <div class="empty-message">センサーデバイスが見つかりませんでした。</div>
      <p class="empty-hint">Home Assistantにセンサーエンティティが登録されているか確認してください。</p>
    </div>
  `;
}

let refreshTimer = null;
let isRefreshing = false;
const REFRESH_INTERVAL_MS = 10000;

async function fetchAndRender(container) {
  if (isRefreshing) return;
  isRefreshing = true;

  try {
    const states = await getStates();
    const sensorEntities = states.filter(e =>
      SENSOR_DOMAINS.some(domain => e.entity_id.startsWith(`${domain}.`))
    );

    if (sensorEntities.length === 0) {
      container.innerHTML = `
        <div class="view-header">
          <h1 class="view-title">📡 センサー</h1>
        </div>
        ${renderEmpty()}
      `;
      return;
    }

    const { sensors, binarySensors } = groupSensorsByDomain(sensorEntities);

    container.innerHTML = `
      <div class="view-header">
        <h1 class="view-title">📡 センサー</h1>
        <button class="btn btn-secondary btn-icon" id="sensors-refresh-btn" title="更新">🔄 更新</button>
      </div>
      ${renderSummaryBar(sensorEntities)}
      ${renderGroupedSensors('計測センサー', sensors)}
      ${renderGroupedSensors('バイナリセンサー', binarySensors)}
    `;

    const refreshBtn = container.querySelector('#sensors-refresh-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        clearAutoRefresh();
        fetchAndRender(container);
        startAutoRefresh(container);
      });
    }
  } catch (err) {
    console.error('[SensorsView] データ取得エラー:', err);
    container.innerHTML = `
      <div class="view-header">
        <h1 class="view-title">📡 センサー</h1>
      </div>
      ${renderError('センサーデータの取得に失敗しました。接続設定を確認してください。')}
    `;

    const retryBtn = container.querySelector('#sensors-retry-btn');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        clearAutoRefresh();
        fetchAndRender(container);
        startAutoRefresh(container);
      });
    }
  } finally {
    isRefreshing = false;
  }
}

function startAutoRefresh(container) {
  clearAutoRefresh();
  refreshTimer = setInterval(() => {
    fetchAndRender(container);
  }, REFRESH_INTERVAL_MS);
}

function clearAutoRefresh() {
  if (refreshTimer !== null) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

export function mount(container) {
  container.innerHTML = renderLoading();
  fetchAndRender(container);
  startAutoRefresh(container);
}

export function unmount() {
  clearAutoRefresh();
  isRefreshing = false;
}