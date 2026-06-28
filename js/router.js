/**
 * js/router.js
 * Hash-based SPA router for Smart Home Dashboard
 */

import { renderDashboard } from './dashboard.js';
import { renderLights } from './views/lights.js';
import { renderClimate } from './views/climate.js';
import { renderSensors } from './views/sensors.js';

// ---------------------------------------------------------------------------
// Route definitions
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} Route
 * @property {RegExp} pattern        - Pattern matched against the hash fragment (without leading #)
 * @property {Function} render       - Async function that renders the view into #app
 * @property {string} title          - Document title shown when this route is active
 */

/** @type {Route[]} */
const ROUTES = [
  {
    pattern: /^(\/)?$/,
    render: renderDashboard,
    title: 'Dashboard — Smart Home',
  },
  {
    pattern: /^\/lights(\/.*)?$/,
    render: renderLights,
    title: 'Lights — Smart Home',
  },
  {
    pattern: /^\/climate(\/.*)?$/,
    render: renderClimate,
    title: 'Climate — Smart Home',
  },
  {
    pattern: /^\/sensors(\/.*)?$/,
    render: renderSensors,
    title: 'Sensors — Smart Home',
  },
];

// ---------------------------------------------------------------------------
// Internal state
// ---------------------------------------------------------------------------

let _currentPath = null;
let _appContainer = null;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Extract the path from the current location hash.
 * e.g.  "#/lights"  →  "/lights"
 *        ""           →  "/"
 * @returns {string}
 */
function getHashPath() {
  const hash = window.location.hash;
  if (!hash || hash === '#') return '/';
  // Strip the leading '#'
  return hash.slice(1) || '/';
}

/**
 * Find the first route that matches the given path.
 * @param {string} path
 * @returns {Route|undefined}
 */
function matchRoute(path) {
  return ROUTES.find((route) => route.pattern.test(path));
}

/**
 * Display a styled "404 – Page not found" message inside the app container.
 * @param {string} path
 */
function renderNotFound(path) {
  if (!_appContainer) return;
  _appContainer.innerHTML = `
    <div class="not-found">
      <div class="not-found__icon">🔍</div>
      <h2 class="not-found__title">404 — Page Not Found</h2>
      <p class="not-found__message">
        The path <code>${escapeHtml(path)}</code> does not match any known view.
      </p>
      <a class="btn btn--primary" href="#/">← Back to Dashboard</a>
    </div>
  `;
  document.title = '404 — Smart Home';
}

/**
 * Display a loading skeleton while a view is being fetched/rendered.
 */
function renderLoading() {
  if (!_appContainer) return;
  _appContainer.innerHTML = `
    <div class="loading-state" role="status" aria-live="polite">
      <div class="spinner"></div>
      <p class="loading-state__text">Loading…</p>
    </div>
  `;
}

/**
 * Display an error message inside the app container.
 * @param {Error} err
 */
function renderError(err) {
  if (!_appContainer) return;
  _appContainer.innerHTML = `
    <div class="error-state">
      <div class="error-state__icon">⚠️</div>
      <h2 class="error-state__title">Something went wrong</h2>
      <p class="error-state__message">${escapeHtml(err.message)}</p>
      <a class="btn btn--primary" href="#/">← Back to Dashboard</a>
    </div>
  `;
  document.title = 'Error — Smart Home';
  console.error('[Router] View render error:', err);
}

/**
 * Minimal HTML escaping to prevent XSS in interpolated strings.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Update the active state on navigation links so the current page is
 * visually highlighted.
 * @param {string} path
 */
function updateActiveLinks(path) {
  document.querySelectorAll('[data-nav-link]').forEach((link) => {
    const href = link.getAttribute('href') || '';
    // Strip leading '#'
    const linkPath = href.startsWith('#') ? href.slice(1) : href;
    if (linkPath && path.startsWith(linkPath)) {
      link.classList.add('nav__link--active');
      link.setAttribute('aria-current', 'page');
    } else {
      link.classList.remove('nav__link--active');
      link.removeAttribute('aria-current');
    }
  });
}

// ---------------------------------------------------------------------------
// Core routing logic
// ---------------------------------------------------------------------------

/**
 * Resolve the current hash path, match a route, and invoke its render function.
 * Manages loading / error / not-found states automatically.
 */
async function handleRouteChange() {
  const path = getHashPath();

  // Avoid unnecessary re-renders for the same path
  if (path === _currentPath) return;
  _currentPath = path;

  updateActiveLinks(path);

  const route = matchRoute(path);

  if (!route) {
    renderNotFound(path);
    return;
  }

  // Show loading indicator before async render
  renderLoading();

  try {
    document.title = route.title;
    await route.render(_appContainer, path);
  } catch (err) {
    renderError(err instanceof Error ? err : new Error(String(err)));
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Initialise the router.
 * Must be called once after the DOM is ready.
 *
 * @param {string|HTMLElement} [containerSelector='#app'] - CSS selector or
 *   HTMLElement that acts as the view mount point.
 */
export function initRouter(containerSelector = '#app') {
  if (typeof containerSelector === 'string') {
    _appContainer = document.querySelector(containerSelector);
  } else if (containerSelector instanceof HTMLElement) {
    _appContainer = containerSelector;
  }

  if (!_appContainer) {
    throw new Error(
      `[Router] Mount point "${containerSelector}" not found in the DOM.`
    );
  }

  // Listen for hash changes (user clicks a link or browser back/forward)
  window.addEventListener('hashchange', handleRouteChange);

  // Handle the initial URL on first load
  handleRouteChange();

  console.info('[Router] Initialised. Mount point:', _appContainer);
}

/**
 * Programmatically navigate to a given path.
 * The path should start with "/" (e.g. "/lights", "/climate").
 *
 * @param {string} path
 */
export function navigateTo(path) {
  const normalised = path.startsWith('/') ? path : `/${path}`;
  window.location.hash = `#${normalised}`;
  // hashchange event will fire and handleRouteChange will be called automatically.
}

/**
 * Return the current path without the leading "#".
 * @returns {string}
 */
export function getCurrentPath() {
  return getHashPath();
}

/**
 * Register an additional route at runtime (e.g. from a plugin or lazy module).
 *
 * @param {Route} route
 */
export function registerRoute(route) {
  if (
    !route ||
    !(route.pattern instanceof RegExp) ||
    typeof route.render !== 'function'
  ) {
    throw new TypeError('[Router] registerRoute: invalid route object.');
  }
  ROUTES.push(route);
}