// js/dashboard.js
// Dashboard view: fetches all HA entities and renders summary cards

import { getStates, callService } from './api.js';
import { navigate } from './router.js';

const DOMAIN_CONFIG = {
  light: {
    label: '照明',
    icon: '💡',
    view: 'lights',
    color: '#f59e0b',
    toggleable: true,
  },
  climate: {
    label: '空調',
    icon: '🌡️',
    view: 'climate',
    color: '#3b82f6',
    toggleable: false,
  },
  sensor: {
    label: 'センサー',
    icon: '📡',
    view: 'sensors',
    color: '#10b981',
    toggleable: false,
  },
  binary_sensor: {
    label: '人感センサー',
    icon: '👁️',
    view: 'sensors',
    color: '#8b5cf6',
    toggleable: false,
  },
  switch: {
    label: 'スイッチ',
    icon: '🔌',
    view: null,
    color: '#ef4444',
    toggleable: true,
  },
};

const SUPPORTED_DOMAINS = Object.keys(DOMAIN_CONFIG);

let refreshTimer = null;
let wsUnsubscribe = null;

// ----------------------------------------------------------------
// Entry point called by the router
// ----------------------------------------------------------------
export async function renderDashboard(container) {
  container.innerHTML = buildSkeletonHTML();
  attachHeaderListeners(container);

  try {
    const states = await getStates();
    renderAll(container, states);
    startAutoRefresh(container);
    subscribeWebSocket(container);
  } catch (err) {
    showError(container, err);
  }
}

// ----------------------------------------------------------------
// Cleanup called by the router when navigating away
// ----------------------------------------------------------------
export function destroyDashboard() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
  if (typeof wsUnsubscribe === 'function') {
    wsUnsubscribe();
    wsUnsubscribe = null;
  }
}

// ----------------------------------------------------------------
// HTML skeleton while loading
// ----------------------------------------------------------------
function buildSkeletonHTML() {
  return `
    <div class="dashboard-wrapper">
      <header class="dashboard-header">
        <div class="header-left">
          <span class="header-logo">🏠</span>
          <h1 class="header-title">Smart Home Dashboard</h1>
        </div>
        <div class="header-right">
          <span class="last-updated" id="lastUpdated">読み込み中…</span>
          <button class="btn-icon" id="refreshBtn" title="更新">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
              <path d="M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/>
            </svg>
          </button>
        </div>
      </header>

      <section class="summary-bar" id="summaryBar">
        <div class="summary-skeleton"></div>
        <div class="summary-skeleton"></div>
        <div class="summary-skeleton"></div>
        <div class="summary-skeleton"></div>
      </section>

      <section class="domain-sections" id="domainSections">
        <div class="loading-grid">
          ${Array.from({ length: 6 }).map(() => '<div class="card-skeleton"></div>').join('')}
        </div>
      </section>
    </div>
  `;
}

// ----------------------------------------------------------------
// Header button listeners
// ----------------------------------------------------------------
function attachHeaderListeners(container) {
  const refreshBtn = container.querySelector('#refreshBtn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
      refreshBtn.classList.add('spinning');
      try {
        const states = await getStates();
        renderAll(container, states);
      } catch (err) {
        showError(container, err);
      } finally {
        refreshBtn.classList.remove('spinning');
      }
    });
  }
}

// ----------------------------------------------------------------
// Main render
// ----------------------------------------------------------------
function renderAll(container, states) {
  const grouped = groupByDomain(states);
  renderSummaryBar(container, grouped);
  renderDomainSections(container, grouped);
  updateTimestamp(container);
}

// ----------------------------------------------------------------
// Summary bar (counts per domain)
// ----------------------------------------------------------------
function renderSummaryBar(container, grouped) {
  const bar = container.querySelector('#summaryBar');
  if (!bar) return;

  const tiles = SUPPORTED_DOMAINS.map(domain => {
    const cfg = DOMAIN_CONFIG[domain];
    const entities = grouped[domain] || [];
    const activeCount = entities.filter(e => isActive(e)).length;
    return `
      <button class="summary-tile" data-view="${cfg.view || domain}" style="--tile-color:${cfg.color}">
        <span class="summary-icon">${cfg.icon}</span>
        <div class="summary-info">
          <span class="summary-count">${entities.length}</span>
          <span class="summary-label">${cfg.label}</span>
        </div>
        ${cfg.toggleable ? `<span class="summary-active">${activeCount} ON</span>` : ''}
      </button>
    `;
  }).join('');

  bar.innerHTML = tiles;

  bar.querySelectorAll('.summary-tile[data-view]').forEach(tile => {
    tile.addEventListener('click', () => {
      const view = tile.dataset.view;
      if (view) navigate(view);
    });
  });
}

// ----------------------------------------------------------------
// Domain sections with entity cards
// ----------------------------------------------------------------
function renderDomainSections(container, grouped) {
  const sectionsEl = container.querySelector('#domainSections');
  if (!sectionsEl) return;

  const html = SUPPORTED_DOMAINS.map(domain => {
    const entities = grouped[domain];
    if (!entities || entities.length === 0) return '';
    const cfg = DOMAIN_CONFIG[domain];
    return `
      <section class="entity-section">
        <div class="section-header">
          <span class="section-icon">${cfg.icon}</span>
          <h2 class="section-title">${cfg.label}</h2>
          ${cfg.view ? `<button class="btn-link" data-view="${cfg.view}">すべて表示 →</button>` : ''}
        </div>
        <div class="card-grid">
          ${entities.map(entity => buildEntityCard(entity, cfg)).join('')}
        </div>
      </section>
    `;
  }).join('');

  sectionsEl.innerHTML = html || '<p class="no-entities">エンティティが見つかりません。<br>js/config.js のサーバー設定を確認してください。</p>';

  attachCardListeners(sectionsEl);
}

// ----------------------------------------------------------------
// Entity card HTML
// ----------------------------------------------------------------
function buildEntityCard(entity, cfg) {
  const { entity_id, state, attributes } = entity;
  const name = attributes.friendly_name || entity_id;
  const active = isActive(entity);
  const stateLabel = formatState(entity);
  const detail = buildDetailLine(entity);

  return `
    <div class="entity-card ${active ? 'active' : 'inactive'}"
         data-entity-id="${entity_id}"
         data-domain="${entity_id.split('.')[0]}"
         style="--card-color:${cfg.color}">
      <div class="card-header">
        <span class="card-icon">${cfg.icon}</span>
        <span class="card-name" title="${entity_id}">${escapeHtml(name)}</span>
        ${cfg.toggleable
          ? `<button class="toggle-btn ${active ? 'on' : 'off'}"
                     data-entity-id="${entity_id}"
                     data-domain="${entity_id.split('.')[0]}"
                     data-active="${active}"
                     aria-label="${active ? 'オフにする' : 'オンにする'}">
               <span class="toggle-thumb"></span>
             </button>`
          : ''}
      </div>
      <div class="card-body">
        <span class="card-state ${active ? 'state-on' : 'state-off'}">${stateLabel}</span>
        ${detail ? `<span class="card-detail">${detail}</span>` : ''}
      </div>
      ${cfg.view
        ? `<button class="card-detail-btn" data-view="${cfg.view}" aria-label="詳細を見る">詳細</button>`
        : ''}
    </div>
  `;
}

// ----------------------------------------------------------------
// Card event listeners (toggle & navigate)
// ----------------------------------------------------------------
function attachCardListeners(container) {
  // Navigate to detail view
  container.querySelectorAll('.btn-link[data-view], .card-detail-btn[data-view]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      navigate(btn.dataset.view);
    });
  });

  // Toggle switch / light
  container.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      const { entityId, domain, active } = btn.dataset;
      const service = active === 'true' ? 'turn_off' : 'turn_on';
      btn.disabled = true;
      try {
        await callService(domain, service, { entity_id: entityId });
        // Optimistic UI update
        const isNowActive = active !== 'true';
        btn.dataset.active = String(isNowActive);
        btn.classList.toggle('on', isNowActive);
        btn.classList.toggle('off', !isNowActive);
        const card = btn.closest('.entity-card');
        if (card) {
          card.classList.toggle('active', isNowActive);
          card.classList.toggle('inactive', !isNowActive);
          const stateEl = card.querySelector('.card-state');
          if (stateEl) {
            stateEl.textContent = isNowActive ? 'オン' : 'オフ';
            stateEl.className = `card-state ${isNowActive ? 'state-on' : 'state-off'}`;
          }
        }
      } catch (err) {
        console.error('Toggle failed:', err);
        showToast(`操作に失敗しました: ${err.message}`);
      } finally {
        btn.disabled = false;
      }
    });
  });
}

// ----------------------------------------------------------------
// Auto refresh (every 30 seconds)
// ----------------------------------------------------------------
function startAutoRefresh(container) {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(async () => {
    try {
      const states = await getStates();
      renderAll(container, states);
    } catch (_) {
      // silent fail on background refresh
    }
  }, 30000);
}

// ----------------------------------------------------------------
// WebSocket subscription for real-time state changes
// ----------------------------------------------------------------
function subscribeWebSocket(container) {
  // api.js exposes subscribeStateChanged if WebSocket is available
  try {
    import('./api.js').then(({ subscribeStateChanged }) => {
      if (typeof subscribeStateChanged !== 'function') return;
      wsUnsubscribe = subscribeStateChanged(event => {
        const card = container.querySelector(`[data-entity-id="${event.entity_id}"]`);
        if (!card) return;
        const domain = event.entity_id.split('.')[0];
        const cfg = DOMAIN_CONFIG[domain];
        if (!cfg) return;
        const fakeEntity = {
          entity_id: event.entity_id,
          state: event.new_state?.state ?? 'unknown',
          attributes: event.new_state?.attributes ?? {},
        };
        card.outerHTML = buildEntityCard(fakeEntity, cfg);
        // Re-attach listeners for the replaced card
        const newCard = container.querySelector(`[data-entity-id="${event.entity_id}"]`);
        if (newCard) attachCardListeners(newCard.parentElement);
      });
    });
  } catch (_) {
    // WebSocket not available — polling only
  }
}

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------
function groupByDomain(states) {
  return states.reduce((acc, entity) => {
    const domain = entity.entity_id.split('.')[0];
    if (!SUPPORTED_DOMAINS.includes(domain)) return acc;
    (acc[domain] = acc[domain] || []).push(entity);
    return acc;
  }, {});
}

function isActive(entity) {
  const { state } = entity;
  return ['on', 'home', 'open', 'unlocked', 'playing', 'heat', 'cool', 'auto', 'fan_only'].includes(
    (state || '').toLowerCase()
  );
}

function formatState(entity) {
  const { state, attributes } = entity;
  const domain = entity.entity_id.split('.')[0];
  switch (domain) {
    case 'light':
      return state === 'on' ? 'オン' : 'オフ';
    case 'switch':
      return state === 'on' ? 'オン' : 'オフ';
    case 'climate':
      return state === 'off' ? 'オフ' : state;
    case 'sensor':
      return `${state}${attributes.unit_of_measurement ? ' ' + attributes.unit_of_measurement : ''}`;
    case 'binary_sensor':
      return state === 'on' ? '検知中' : '未検知';
    default:
      return state;
  }
}

function buildDetailLine(entity) {
  const { attributes } = entity;
  const parts = [];
  if (attributes.brightness != null) {
    parts.push(`明るさ: ${Math.round((attributes.brightness / 255) * 100)}%`);
  }
  if (attributes.current_temperature != null) {
    parts.push(`現在: ${attributes.current_temperature}°C`);
  }
  if (attributes.temperature != null) {
    parts.push(`設定: ${attributes.temperature}°C`);
  }
  if (attributes.humidity != null) {
    parts.push(`湿度: ${attributes.humidity}%`);
  }
  return parts.join(' / ');
}

function updateTimestamp(container) {
  const el = container.querySelector('#lastUpdated');
  if (el) {
    const now = new Date();
    el.textContent = `最終更新: ${now.toLocaleTimeString('ja-JP')}`;
  }
}

function showError(container, err) {
  const sectionsEl = container.querySelector('#domainSections');
  if (sectionsEl) {
    sectionsEl.innerHTML = `
      <div class="error-card">
        <span class="error-icon">⚠️</span>
        <p class="error-title">接続できませんでした</p>
        <p class="error-message">${escapeHtml(err.message)}</p>
        <p class="error-hint">js/config.js の HA_BASE_URL と HA_TOKEN を確認してください。</p>
      </div>
    `;
  }
  const bar = container.querySelector('#summaryBar');
  if (bar) bar.innerHTML = '';
}

function showToast(message) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}