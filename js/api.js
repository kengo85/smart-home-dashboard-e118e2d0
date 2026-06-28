/**
 * js/api.js
 * Home Assistant REST / WebSocket API wrapper
 */

import { HA_CONFIG } from './config.js';

/* ------------------------------------------------------------------ */
/*  Utilities                                                           */
/* ------------------------------------------------------------------ */

function buildHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${HA_CONFIG.token}`,
  };
}

async function request(method, path, body = undefined) {
  const url = `${HA_CONFIG.baseUrl}/api${path}`;
  const options = {
    method,
    headers: buildHeaders(),
  };
  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      `HA API error [${response.status}] ${method} ${path}: ${text}`
    );
  }

  // 204 No Content など body が空の場合を考慮
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }
  return null;
}

/* ------------------------------------------------------------------ */
/*  REST API                                                            */
/* ------------------------------------------------------------------ */

/**
 * HA 接続確認
 * @returns {Promise<{message: string}>}
 */
export async function checkApi() {
  return request('GET', '/');
}

/**
 * 全エンティティの状態を取得
 * @returns {Promise<Array>}
 */
export async function getStates() {
  return request('GET', '/states');
}

/**
 * 単一エンティティの状態を取得
 * @param {string} entityId  例: "light.living_room"
 * @returns {Promise<Object>}
 */
export async function getState(entityId) {
  return request('GET', `/states/${entityId}`);
}

/**
 * エンティティの状態を直接セット（主にテスト用途）
 * @param {string} entityId
 * @param {string} state
 * @param {Object} attributes
 * @returns {Promise<Object>}
 */
export async function setState(entityId, state, attributes = {}) {
  return request('POST', `/states/${entityId}`, { state, attributes });
}

/**
 * サービスを呼び出す汎用関数
 * @param {string} domain      例: "light"
 * @param {string} service     例: "turn_on"
 * @param {Object} serviceData 例: { entity_id: "light.living_room", brightness: 128 }
 * @returns {Promise<Array>}
 */
export async function callService(domain, service, serviceData = {}) {
  return request('POST', `/services/${domain}/${service}`, serviceData);
}

/* ------------------------------------------------------------------ */
/*  Lights                                                              */
/* ------------------------------------------------------------------ */

/**
 * 照明を点灯させる
 * @param {string} entityId
 * @param {Object} params  brightness(0-255), color_temp, rgb_color など
 */
export function lightTurnOn(entityId, params = {}) {
  return callService('light', 'turn_on', { entity_id: entityId, ...params });
}

/**
 * 照明を消灯させる
 * @param {string} entityId
 */
export function lightTurnOff(entityId) {
  return callService('light', 'turn_off', { entity_id: entityId });
}

/**
 * 照明をトグルする
 * @param {string} entityId
 */
export function lightToggle(entityId) {
  return callService('light', 'toggle', { entity_id: entityId });
}

/* ------------------------------------------------------------------ */
/*  Climate                                                             */
/* ------------------------------------------------------------------ */

/**
 * 空調の目標温度を設定する
 * @param {string} entityId
 * @param {number} temperature
 */
export function climateSetTemperature(entityId, temperature) {
  return callService('climate', 'set_temperature', {
    entity_id: entityId,
    temperature,
  });
}

/**
 * 空調の運転モードを設定する
 * @param {string} entityId
 * @param {string} hvacMode  "heat" | "cool" | "auto" | "off" など
 */
export function climateSetHvacMode(entityId, hvacMode) {
  return callService('climate', 'set_hvac_mode', {
    entity_id: entityId,
    hvac_mode: hvacMode,
  });
}

/**
 * 空調のファンモードを設定する
 * @param {string} entityId
 * @param {string} fanMode
 */
export function climateSetFanMode(entityId, fanMode) {
  return callService('climate', 'set_fan_mode', {
    entity_id: entityId,
    fan_mode: fanMode,
  });
}

/**
 * 空調をオンにする
 * @param {string} entityId
 */
export function climateTurnOn(entityId) {
  return callService('climate', 'turn_on', { entity_id: entityId });
}

/**
 * 空調をオフにする
 * @param {string} entityId
 */
export function climateTurnOff(entityId) {
  return callService('climate', 'turn_off', { entity_id: entityId });
}

/* ------------------------------------------------------------------ */
/*  Generic switch / automation                                         */
/* ------------------------------------------------------------------ */

export function switchTurnOn(entityId) {
  return callService('switch', 'turn_on', { entity_id: entityId });
}

export function switchTurnOff(entityId) {
  return callService('switch', 'turn_off', { entity_id: entityId });
}

export function switchToggle(entityId) {
  return callService('switch', 'toggle', { entity_id: entityId });
}

export function automationTrigger(entityId) {
  return callService('automation', 'trigger', { entity_id: entityId });
}

/* ------------------------------------------------------------------ */
/*  WebSocket API                                                       */
/* ------------------------------------------------------------------ */

let _ws = null;
let _wsMessageId = 1;
const _pendingRequests = new Map(); // id -> { resolve, reject }
const _subscriptions = new Map();   // subscription_id -> callback
const _eventListeners = new Map();  // eventType -> Set<callback>

/**
 * WebSocket に接続し認証を完了させる
 * @returns {Promise<WebSocket>}
 */
export function connectWebSocket() {
  return new Promise((resolve, reject) => {
    if (_ws && _ws.readyState === WebSocket.OPEN) {
      resolve(_ws);
      return;
    }

    const wsUrl = HA_CONFIG.baseUrl
      .replace(/^http/, 'ws')
      .replace(/\/$/, '') + '/api/websocket';

    _ws = new WebSocket(wsUrl);

    _ws.addEventListener('open', () => {
      // HA は接続後 auth_required を送ってくる
    });

    _ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      // 認証フロー
      if (msg.type === 'auth_required') {
        _ws.send(JSON.stringify({ type: 'auth', access_token: HA_CONFIG.token }));
        return;
      }

      if (msg.type === 'auth_ok') {
        resolve(_ws);
        return;
      }

      if (msg.type === 'auth_invalid') {
        reject(new Error('WebSocket authentication failed: ' + msg.message));
        _ws.close();
        return;
      }

      // result / error
      if (msg.type === 'result') {
        const pending = _pendingRequests.get(msg.id);
        if (pending) {
          _pendingRequests.delete(msg.id);
          if (msg.success) {
            pending.resolve(msg.result);
          } else {
            pending.reject(new Error(msg.error?.message || 'WS call failed'));
          }
        }
        return;
      }

      // event (サブスクリプション)
      if (msg.type === 'event') {
        const cb = _subscriptions.get(msg.id);
        if (cb) {
          cb(msg.event);
        }
        // 汎用イベントリスナー
        const eventType = msg.event?.event_type;
        if (eventType && _eventListeners.has(eventType)) {
          _eventListeners.get(eventType).forEach((fn) => fn(msg.event));
        }
        return;
      }
    });

    _ws.addEventListener('error', (err) => {
      reject(err);
    });

    _ws.addEventListener('close', () => {
      _ws = null;
      _pendingRequests.forEach(({ reject: rej }) =>
        rej(new Error('WebSocket closed'))
      );
      _pendingRequests.clear();
    });
  });
}

/**
 * WebSocket 経由でコマンドを送信し Promise で結果を受け取る
 * @param {Object} payload  type フィールドを含む HA WS メッセージ
 * @returns {Promise<any>}
 */
export async function wsSend(payload) {
  const ws = await connectWebSocket();
  const id = _wsMessageId++;
  return new Promise((resolve, reject) => {
    _pendingRequests.set(id, { resolve, reject });
    ws.send(JSON.stringify({ ...payload, id }));
  });
}

/**
 * HA の state_changed イベントを購読する
 * @param {Function} callback  (event) => void
 * @returns {Promise<() => void>}  購読解除関数を返す
 */
export async function subscribeStateChanged(callback) {
  return subscribeEvents(callback, 'state_changed');
}

/**
 * 任意のイベントタイプを購読する
 * @param {Function} callback
 * @param {string} [eventType]  省略時は全イベント
 * @returns {Promise<() => void>}  購読解除関数を返す
 */
export async function subscribeEvents(callback, eventType) {
  const payload = { type: 'subscribe_events' };
  if (eventType) {
    payload.event_type = eventType;
  }

  const ws = await connectWebSocket();
  const id = _wsMessageId++;

  return new Promise((resolve, reject) => {
    _pendingRequests.set(id, {
      resolve: (result) => {
        _subscriptions.set(id, callback);
        // 購読解除関数を返す
        const unsubscribe = async () => {
          await wsSend({ type: 'unsubscribe_events', subscription: id });
          _subscriptions.delete(id);
        };
        resolve(unsubscribe);
      },
      reject,
    });
    ws.send(JSON.stringify({ ...payload, id }));
  });
}

/**
 * 汎用イベントリスナーを登録（WebSocket 購読とは独立した in-process バス）
 * @param {string} eventType
 * @param {Function} callback
 * @returns {() => void}  登録解除関数
 */
export function addEventListener(eventType, callback) {
  if (!_eventListeners.has(eventType)) {
    _eventListeners.set(eventType, new Set());
  }
  _eventListeners.get(eventType).add(callback);
  return () => {
    _eventListeners.get(eventType)?.delete(callback);
  };
}

/**
 * WebSocket を明示的に切断する
 */
export function disconnectWebSocket() {
  if (_ws) {
    _ws.close();
    _ws = null;
  }
}

/**
 * WebSocket 経由でサービスを呼び出す（REST の callService の WS 版）
 * @param {string} domain
 * @param {string} service
 * @param {Object} serviceData
 * @returns {Promise<any>}
 */
export function wsCallService(domain, service, serviceData = {}) {
  return wsSend({
    type: 'call_service',
    domain,
    service,
    service_data: serviceData,
  });
}

/**
 * WebSocket 経由で全エンティティの状態を取得
 * @returns {Promise<Array>}
 */
export function wsGetStates() {
  return wsSend({ type: 'get_states' });
}