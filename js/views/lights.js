import { getStates, callService } from '../api.js';

const DOMAIN = 'light';

function getBrightnessPercent(attributes) {
  if (attributes.brightness == null) return 0;
  return Math.round((attributes.brightness / 255) * 100);
}

function getColorTemp(attributes) {
  if (attributes.color_temp == null) return null;
  return attributes.color_temp;
}

function renderColorSwatch(attributes) {
  if (attributes.rgb_color) {
    const [r, g, b] = attributes.rgb_color;
    return `rgb(${r},${g},${b})`;
  }
  return null;
}

function createLightCard(entity) {
  const { entity_id, state, attributes } = entity;
  const friendlyName = attributes.friendly_name || entity_id;
  const isOn = state === 'on';
  const brightness = getBrightnessPercent(attributes);
  const colorTemp = getColorTemp(attributes);
  const swatchColor = renderColorSwatch(attributes);

  const card = document.createElement('div');
  card.className = `light-card ${isOn ? 'light-card--on' : 'light-card--off'}`;
  card.dataset.entityId = entity_id;

  card.innerHTML = `
    <div class="light-card__header">
      <div class="light-card__icon">
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 2C8.13 2 5 5.13 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.87-3.13-7-7-7z" fill="currentColor"/>
          <path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1z" fill="currentColor"/>
        </svg>
      </div>
      <div class="light-card__info">
        <span class="light-card__name">${friendlyName}</span>
        <span class="light-card__state">${isOn ? 'オン' : 'オフ'}</span>
      </div>
      ${swatchColor ? `<div class="light-card__color-swatch" style="background:${swatchColor}"></div>` : ''}
    </div>

    <div class="light-card__controls">
      <div class="light-card__toggle-row">
        <button class="btn btn--on ${isOn ? 'btn--active' : ''}" data-action="turn_on" data-entity="${entity_id}">
          <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 7a5 5 0 1 0 0 10A5 5 0 0 0 12 7zm0-5v2M12 20v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M2 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>
          点灯
        </button>
        <button class="btn btn--off ${!isOn ? 'btn--active' : ''}" data-action="turn_off" data-entity="${entity_id}">
          <svg viewBox="0 0 24 24" width="16" height="16"><path d="M17 12h3M4.2 4.2l1.4 1.4M12 2v3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="12" cy="12" r="5" stroke="currentColor" stroke-width="2" fill="none"/></svg>
          消灯
        </button>
      </div>

      ${isOn ? `
      <div class="light-card__slider-row">
        <label class="light-card__slider-label">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>
          明るさ: <span class="brightness-value">${brightness}%</span>
        </label>
        <input
          type="range"
          class="light-card__range"
          min="1"
          max="100"
          value="${brightness}"
          data-entity="${entity_id}"
          data-type="brightness"
        />
      </div>

      ${colorTemp != null ? `
      <div class="light-card__slider-row">
        <label class="light-card__slider-label">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none"><circle cx="12" cy="12" r="5" stroke="currentColor" stroke-width="2"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" stroke="currentColor" stroke-width="2"/></svg>
          色温度: <span class="colortemp-value">${colorTemp} mired</span>
        </label>
        <input
          type="range"
          class="light-card__range light-card__range--colortemp"
          min="153"
          max="500"
          value="${colorTemp}"
          data-entity="${entity_id}"
          data-type="color_temp"
        />
      </div>
      ` : ''}
      ` : ''}
    </div>
  `;

  return card;
}

function bindCardEvents(card, onUpdate) {
  card.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action;
      const entityId = btn.dataset.entity;
      try {
        btn.disabled = true;
        await callService(DOMAIN, action, { entity_id: entityId });
        await onUpdate();
      } catch (err) {
        console.error('照明操作エラー:', err);
        showNotification('操作に失敗しました: ' + err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });

  card.querySelectorAll('.light-card__range').forEach(range => {
    let debounceTimer = null;
    const valueDisplay = range.dataset.type === 'brightness'
      ? card.querySelector('.brightness-value')
      : card.querySelector('.colortemp-value');

    range.addEventListener('input', () => {
      const val = parseInt(range.value, 10);
      if (range.dataset.type === 'brightness') {
        if (valueDisplay) valueDisplay.textContent = val + '%';
      } else {
        if (valueDisplay) valueDisplay.textContent = val + ' mired';
      }

      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(async () => {
        const entityId = range.dataset.entity;
        try {
          const serviceData = { entity_id: entityId };
          if (range.dataset.type === 'brightness') {
            serviceData.brightness_pct = val;
          } else {
            serviceData.color_temp = val;
          }
          await callService(DOMAIN, 'turn_on', serviceData);
        } catch (err) {
          console.error('スライダー操作エラー:', err);
          showNotification('操作に失敗しました: ' + err.message, 'error');
        }
      }, 300);
    });
  });
}

function showNotification(message, type = 'info') {
  const existing = document.querySelector('.lights-notification');
  if (existing) existing.remove();

  const notif = document.createElement('div');
  notif.className = `lights-notification lights-notification--${type}`;
  notif.textContent = message;
  document.querySelector('#lights-view')?.prepend(notif);

  setTimeout(() => notif.remove(), 4000);
}

function showLoading(container) {
  container.innerHTML = `
    <div class="lights-loading">
      <div class="spinner"></div>
      <p>照明デバイスを読み込み中...</p>
    </div>
  `;
}

function showEmpty(container) {
  container.innerHTML = `
    <div class="lights-empty">
      <svg viewBox="0 0 24 24" width="64" height="64" fill="none">
        <path d="M12 2C8.13 2 5 5.13 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.87-3.13-7-7-7z" stroke="currentColor" stroke-width="1.5" fill="none"/>
        <path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1z" stroke="currentColor" stroke-width="1.5" fill="none"/>
      </svg>
      <p>照明デバイスが見つかりません</p>
      <small>Home Assistantに照明エンティティが登録されているか確認してください</small>
    </div>
  `;
}

function showError(container, err) {
  container.innerHTML = `
    <div class="lights-error">
      <svg viewBox="0 0 24 24" width="48" height="48" fill="none">
        <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/>
        <path d="M12 8v4M12 16h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>
      <p>照明データの取得に失敗しました</p>
      <small>${err.message}</small>
      <button class="btn btn--primary retry-btn">再試行</button>
    </div>
  `;
  container.querySelector('.retry-btn')?.addEventListener('click', () => {
    renderLightsView();
  });
}

async function renderLightsView() {
  const view = document.getElementById('lights-view');
  if (!view) return;

  view.innerHTML = `
    <div class="view-header">
      <button class="btn btn--back" id="lights-back-btn">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
          <path d="M19 12H5M12 5l-7 7 7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        戻る
      </button>
      <h1 class="view-title">
        <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
          <path d="M12 2C8.13 2 5 5.13 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.87-3.13-7-7-7z"/>
          <path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1z"/>
        </svg>
        照明コントロール
      </h1>
      <button class="btn btn--icon refresh-btn" id="lights-refresh-btn" title="更新">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
          <path d="M23 4v6h-6M1 20v-6h6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
    </div>
    <div class="lights-summary" id="lights-summary"></div>
    <div class="lights-grid" id="lights-grid"></div>
  `;

  view.querySelector('#lights-back-btn')?.addEventListener('click', () => {
    window.location.hash = '#/';
  });

  view.querySelector('#lights-refresh-btn')?.addEventListener('click', async () => {
    const btn = view.querySelector('#lights-refresh-btn');
    btn.classList.add('spinning');
    await loadAndRender();
    btn.classList.remove('spinning');
  });

  const grid = view.querySelector('#lights-grid');
  const summary = view.querySelector('#lights-summary');

  async function loadAndRender() {
    showLoading(grid);
    try {
      const states = await getStates();
      const lights = states.filter(e => e.entity_id.startsWith('light.'));

      if (lights.length === 0) {
        showEmpty(grid);
        summary.innerHTML = '';
        return;
      }

      const onCount = lights.filter(l => l.state === 'on').length;
      summary.innerHTML = `
        <div class="lights-summary__stats">
          <div class="stat-badge stat-badge--total">
            <span class="stat-badge__num">${lights.length}</span>
            <span class="stat-badge__label">合計</span>
          </div>
          <div class="stat-badge stat-badge--on">
            <span class="stat-badge__num">${onCount}</span>
            <span class="stat-badge__label">点灯中</span>
          </div>
          <div class="stat-badge stat-badge--off">
            <span class="stat-badge__num">${lights.length - onCount}</span>
            <span class="stat-badge__label">消灯中</span>
          </div>
        </div>
        <div class="lights-summary__bulk">
          <button class="btn btn--all-on" id="all-on-btn">全て点灯</button>
          <button class="btn btn--all-off" id="all-off-btn">全て消灯</button>
        </div>
      `;

      summary.querySelector('#all-on-btn')?.addEventListener('click', async () => {
        try {
          await Promise.all(lights.map(l => callService(DOMAIN, 'turn_on', { entity_id: l.entity_id })));
          await loadAndRender();
        } catch (err) {
          showNotification('全点灯に失敗しました: ' + err.message, 'error');
        }
      });

      summary.querySelector('#all-off-btn')?.addEventListener('click', async () => {
        try {
          await Promise.all(lights.map(l => callService(DOMAIN, 'turn_off', { entity_id: l.entity_id })));
          await loadAndRender();
        } catch (err) {
          showNotification('全消灯に失敗しました: ' + err.message, 'error');
        }
      });

      grid.innerHTML = '';
      lights
        .sort((a, b) => {
          if (a.state === b.state) {
            return (a.attributes.friendly_name || a.entity_id)
              .localeCompare(b.attributes.friendly_name || b.entity_id, 'ja');
          }
          return a.state === 'on' ? -1 : 1;
        })
        .forEach(entity => {
          const card = createLightCard(entity);
          bindCardEvents(card, loadAndRender);
          grid.appendChild(card);
        });

    } catch (err) {
      console.error('照明データ取得エラー:', err);
      showError(grid, err);
      summary.innerHTML = '';
    }
  }

  await loadAndRender();
}

export { renderLightsView };