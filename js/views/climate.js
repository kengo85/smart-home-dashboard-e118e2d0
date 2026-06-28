// js/views/climate.js
// Climate (HVAC) detail view – temperature setting and mode switching

import { getStates, callService } from '../api.js';

const CLIMATE_MODES = ['off', 'heat', 'cool', 'heat_cool', 'auto', 'dry', 'fan_only'];

const MODE_LABELS = {
  off: 'オフ',
  heat: '暖房',
  cool: '冷房',
  heat_cool: '自動冷暖房',
  auto: 'オート',
  dry: '除湿',
  fan_only: '送風',
};

const MODE_ICONS = {
  off: '⏹',
  heat: '🔥',
  cool: '❄️',
  heat_cool: '🔄',
  auto: '♻️',
  dry: '💧',
  fan_only: '💨',
};

const FAN_MODES = ['auto', 'low', 'medium', 'high', 'turbo'];

const FAN_LABELS = {
  auto: 'オート',
  low: '弱',
  medium: '中',
  high: '強',
  turbo: 'ターボ',
};

// ------------------------------------------------------------------ rendering

function buildCard(entity) {
  const { entity_id, state, attributes } = entity;
  const friendlyName = attributes.friendly_name || entity_id;
  const currentTemp = attributes.current_temperature ?? '–';
  const targetTemp = attributes.temperature ?? attributes.target_temp_low ?? '–';
  const minTemp = attributes.min_temp ?? 16;
  const maxTemp = attributes.max_temp ?? 30;
  const tempStep = attributes.target_temp_step ?? 0.5;
  const currentMode = state; // e.g. "heat", "cool", "off"
  const hvacModes = attributes.hvac_modes || CLIMATE_MODES;
  const fanMode = attributes.fan_mode ?? null;
  const fanModes = attributes.fan_modes || [];
  const humidity = attributes.current_humidity ?? null;

  const isOff = currentMode === 'off';

  // Mode buttons HTML
  const modeButtons = hvacModes
    .map((mode) => {
      const icon = MODE_ICONS[mode] || '❓';
      const label = MODE_LABELS[mode] || mode;
      const active = mode === currentMode ? 'active' : '';
      return `
        <button
          class="mode-btn ${active}"
          data-entity="${entity_id}"
          data-mode="${mode}"
          title="${label}"
          aria-label="${label}"
          aria-pressed="${mode === currentMode}"
        >
          <span class="mode-icon">${icon}</span>
          <span class="mode-label">${label}</span>
        </button>`;
    })
    .join('');

  // Fan mode selector HTML
  const fanSection =
    fanModes.length > 0
      ? `
      <div class="fan-section">
        <label class="section-label">風量</label>
        <div class="fan-buttons">
          ${fanModes
            .map((fm) => {
              const label = FAN_LABELS[fm] || fm;
              const active = fm === fanMode ? 'active' : '';
              return `
              <button
                class="fan-btn ${active}"
                data-entity="${entity_id}"
                data-fan="${fm}"
                aria-label="風量: ${label}"
                aria-pressed="${fm === fanMode}"
              >${label}</button>`;
            })
            .join('')}
        </div>
      </div>`
      : '';

  // Humidity display
  const humidityBadge =
    humidity !== null
      ? `<span class="humidity-badge" title="現在の湿度">💧 ${humidity}%</span>`
      : '';

  return `
    <div class="climate-card ${isOff ? 'is-off' : ''}" id="card-${entity_id.replace('.', '-')}">
      <div class="climate-card__header">
        <div class="climate-card__title">
          <span class="climate-icon">🌡️</span>
          <span class="entity-name">${friendlyName}</span>
        </div>
        <div class="climate-card__badges">
          <span class="state-badge state-${currentMode}">${MODE_LABELS[currentMode] || currentMode}</span>
          ${humidityBadge}
        </div>
      </div>

      <div class="climate-card__temps">
        <div class="temp-display">
          <span class="temp-label">現在</span>
          <span class="temp-value current-temp">${currentTemp}°C</span>
        </div>
        <div class="temp-display target">
          <span class="temp-label">設定</span>
          <span class="temp-value target-temp">${targetTemp}°C</span>
        </div>
      </div>

      <div class="temp-control ${isOff ? 'disabled' : ''}">
        <button
          class="temp-btn temp-down"
          data-entity="${entity_id}"
          data-delta="-${tempStep}"
          data-min="${minTemp}"
          data-max="${maxTemp}"
          data-current="${targetTemp}"
          aria-label="温度を下げる"
          ${isOff ? 'disabled' : ''}
        >－</button>
        <div class="temp-slider-wrap">
          <input
            type="range"
            class="temp-slider"
            data-entity="${entity_id}"
            min="${minTemp}"
            max="${maxTemp}"
            step="${tempStep}"
            value="${targetTemp !== '–' ? targetTemp : minTemp}"
            aria-label="設定温度"
            ${isOff ? 'disabled' : ''}
          />
          <div class="temp-range-labels">
            <span>${minTemp}°C</span>
            <span>${maxTemp}°C</span>
          </div>
        </div>
        <button
          class="temp-btn temp-up"
          data-entity="${entity_id}"
          data-delta="${tempStep}"
          data-min="${minTemp}"
          data-max="${maxTemp}"
          data-current="${targetTemp}"
          aria-label="温度を上げる"
          ${isOff ? 'disabled' : ''}
        >＋</button>
      </div>

      <div class="mode-section">
        <label class="section-label">運転モード</label>
        <div class="mode-buttons">${modeButtons}</div>
      </div>

      ${fanSection}
    </div>`;
}

function renderView(entities) {
  if (entities.length === 0) {
    return `
      <div class="empty-state">
        <span class="empty-icon">🌡️</span>
        <p>空調デバイスが見つかりません。</p>
        <p class="empty-hint">Home Assistantにclimate.エンティティを追加してください。</p>
      </div>`;
  }

  const cards = entities.map(buildCard).join('');
  return `
    <section class="climate-view">
      <header class="view-header">
        <h2 class="view-title">🌡️ 空調・温度管理</h2>
        <span class="device-count">${entities.length} 台</span>
      </header>
      <div class="climate-grid">${cards}</div>
    </section>`;
}

// ------------------------------------------------------------------ event handlers

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

async function setTemperature(entityId, temperature) {
  try {
    await callService('climate', 'set_temperature', {
      entity_id: entityId,
      temperature,
    });
  } catch (err) {
    console.error('[climate] set_temperature failed', err);
    showToast(`温度設定に失敗しました: ${err.message}`, 'error');
  }
}

async function setHvacMode(entityId, hvacMode) {
  try {
    await callService('climate', 'set_hvac_mode', {
      entity_id: entityId,
      hvac_mode: hvacMode,
    });
  } catch (err) {
    console.error('[climate] set_hvac_mode failed', err);
    showToast(`モード変更に失敗しました: ${err.message}`, 'error');
  }
}

async function setFanMode(entityId, fanMode) {
  try {
    await callService('climate', 'set_fan_mode', {
      entity_id: entityId,
      fan_mode: fanMode,
    });
  } catch (err) {
    console.error('[climate] set_fan_mode failed', err);
    showToast(`風量変更に失敗しました: ${err.message}`, 'error');
  }
}

// Debounce helper to avoid flooding the API while dragging slider
function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

const debouncedSetTemp = debounce(setTemperature, 400);

function showToast(message, type = 'info') {
  const existing = document.querySelector('.climate-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `climate-toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  // Animate in
  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function updateCardTempDisplay(card, newTemp) {
  const display = card.querySelector('.target-temp');
  if (display) display.textContent = `${newTemp}°C`;
}

function attachEvents(container) {
  // ---- temperature step buttons ----
  container.querySelectorAll('.temp-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const entityId = btn.dataset.entity;
      const delta = parseFloat(btn.dataset.delta);
      const min = parseFloat(btn.dataset.min);
      const max = parseFloat(btn.dataset.max);

      const slider = container.querySelector(`.temp-slider[data-entity="${entityId}"]`);
      const currentVal = slider ? parseFloat(slider.value) : parseFloat(btn.dataset.current);
      const newTemp = clamp(Math.round((currentVal + delta) * 2) / 2, min, max);

      if (slider) slider.value = newTemp;

      // Update +/- buttons' current value attribute
      container
        .querySelectorAll(`.temp-btn[data-entity="${entityId}"]`)
        .forEach((b) => (b.dataset.current = newTemp));

      const card = container.querySelector(`#card-${entityId.replace('.', '-')}`);
      if (card) updateCardTempDisplay(card, newTemp);

      await setTemperature(entityId, newTemp);
    });
  });

  // ---- temperature slider ----
  container.querySelectorAll('.temp-slider').forEach((slider) => {
    slider.addEventListener('input', () => {
      const entityId = slider.dataset.entity;
      const newTemp = parseFloat(slider.value);
      const card = container.querySelector(`#card-${entityId.replace('.', '-')}`);
      if (card) updateCardTempDisplay(card, newTemp);
    });

    slider.addEventListener('change', async () => {
      const entityId = slider.dataset.entity;
      const newTemp = parseFloat(slider.value);
      await debouncedSetTemp(entityId, newTemp);
    });
  });

  // ---- mode buttons ----
  container.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const entityId = btn.dataset.entity;
      const mode = btn.dataset.mode;

      // Optimistic UI: highlight selected mode
      const card = btn.closest('.climate-card');
      if (card) {
        card.querySelectorAll('.mode-btn').forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');

        // Update state badge
        const badge = card.querySelector('.state-badge');
        if (badge) {
          badge.textContent = MODE_LABELS[mode] || mode;
          badge.className = `state-badge state-${mode}`;
        }

        // Toggle disabled state for temp controls
        const isOff = mode === 'off';
        card.classList.toggle('is-off', isOff);
        card.querySelectorAll('.temp-slider, .temp-btn').forEach((el) => {
          el.disabled = isOff;
        });
        card.querySelector('.temp-control')?.classList.toggle('disabled', isOff);
      }

      await setHvacMode(entityId, mode);
    });
  });

  // ---- fan mode buttons ----
  container.querySelectorAll('.fan-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const entityId = btn.dataset.entity;
      const fanMode = btn.dataset.fan;

      // Optimistic UI
      const card = btn.closest('.climate-card');
      if (card) {
        card.querySelectorAll('.fan-btn').forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
      }

      await setFanMode(entityId, fanMode);
    });
  });
}

// ------------------------------------------------------------------ public API

/**
 * Mount the climate view into the given container element.
 * Fetches all climate.* entities and renders cards with interactive controls.
 *
 * @param {HTMLElement} container - DOM element to render into
 */
export async function mount(container) {
  container.innerHTML = `
    <div class="loading-state">
      <span class="loading-spinner"></span>
      <p>空調情報を読み込み中…</p>
    </div>`;

  let entities = [];
  try {
    const states = await getStates();
    entities = states.filter((s) => s.entity_id.startsWith('climate.'));
  } catch (err) {
    console.error('[climate] Failed to load states', err);
    container.innerHTML = `
      <div class="error-state">
        <span class="error-icon">⚠️</span>
        <p>データの取得に失敗しました。</p>
        <p class="error-detail">${err.message}</p>
        <button class="retry-btn" id="climate-retry">再試行</button>
      </div>`;
    container.querySelector('#climate-retry')?.addEventListener('click', () => mount(container));
    return;
  }

  container.innerHTML = renderView(entities);
  attachEvents(container);
}

/**
 * Unmount / cleanup hook (called by router when navigating away).
 * Currently no persistent subscriptions to tear down, but reserved for
 * future WebSocket state-change subscriptions.
 */
export function unmount() {
  // Future: unsubscribe from WebSocket state_changed events
}