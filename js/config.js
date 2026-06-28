/**
 * js/config.js
 * Home Assistant 接続設定
 *
 * 使い方:
 *   1. HA_BASE_URL を Home Assistant が動いているアドレスに変更してください。
 *      例: "http://192.168.1.100:8123"
 *   2. HA_TOKEN を HA の「長期アクセストークン」に変更してください。
 *      トークン取得: HA UI → プロフィール → 長期アクセストークン → 作成
 *   3. 本番運用では .env や Secrets 管理ツールでトークンを注入するか、
 *      HA の OAuth2 / Auth Code フローに切り替えてください。
 */

const CONFIG = Object.freeze({
  /**
   * Home Assistant インスタンスのベース URL（末尾スラッシュなし）
   * 開発中は同一ホスト上の HA を想定してプレースホルダーを置いています。
   */
  HA_BASE_URL: window.HA_BASE_URL || "http://homeassistant.local:8123",

  /**
   * 長期アクセストークン (Long-Lived Access Token)
   * 環境変数相当の値を index.html 側で window.HA_TOKEN に差し込む運用も可能。
   */
  HA_TOKEN: window.HA_TOKEN || "YOUR_LONG_LIVED_ACCESS_TOKEN_HERE",

  /**
   * REST API エンドポイントのベースパス
   */
  API_BASE_PATH: "/api",

  /**
   * WebSocket エンドポイントのパス
   */
  WS_PATH: "/api/websocket",

  /**
   * ポーリング間隔（ミリ秒）
   * WebSocket が切断した場合の REST フォールバック用
   */
  POLLING_INTERVAL_MS: 5000,

  /**
   * WebSocket 再接続の最大試行回数
   */
  WS_MAX_RETRY: 5,

  /**
   * WebSocket 再接続インターバル（ミリ秒）
   */
  WS_RETRY_INTERVAL_MS: 3000,

  /**
   * ダッシュボードに表示するエンティティドメインとそのラベル
   * 必要に応じてドメインを追加・削除してください。
   */
  DOMAINS: {
    light: {
      label: "照明",
      icon: "💡",
      route: "#/lights",
    },
    climate: {
      label: "空調",
      icon: "❄️",
      route: "#/climate",
    },
    sensor: {
      label: "センサー",
      icon: "📡",
      route: "#/sensors",
    },
    binary_sensor: {
      label: "バイナリセンサー",
      icon: "🔔",
      route: "#/sensors",
    },
    switch: {
      label: "スイッチ",
      icon: "🔌",
      route: "#/lights",
    },
  },

  /**
   * デバッグログを有効にするか
   * 本番環境では false にしてください。
   */
  DEBUG: true,
});

/**
 * REST API の完全な URL を組み立てるユーティリティ
 * @param {string} path - "/states" や "/services/light/turn_on" など
 * @returns {string} 完全な URL
 */
CONFIG.buildApiUrl = function buildApiUrl(path) {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${CONFIG.HA_BASE_URL}${CONFIG.API_BASE_PATH}${cleanPath}`;
};

/**
 * WebSocket の完全な URL を組み立てるユーティリティ
 * @returns {string} ws:// または wss:// の URL
 */
CONFIG.buildWsUrl = function buildWsUrl() {
  const baseUrl = CONFIG.HA_BASE_URL.replace(/^http/, "ws");
  return `${baseUrl}${CONFIG.WS_PATH}`;
};

/**
 * デバッグログ出力ユーティリティ
 * CONFIG.DEBUG が false のときは何も出力しない
 * @param {...any} args
 */
CONFIG.log = function log(...args) {
  if (CONFIG.DEBUG) {
    console.log("[SmartHome]", ...args);
  }
};

/**
 * エラーログ出力ユーティリティ（DEBUG フラグに関わらず出力）
 * @param {...any} args
 */
CONFIG.error = function error(...args) {
  console.error("[SmartHome]", ...args);
};

// 設定内容をデバッグ出力（トークンはマスク）
CONFIG.log("設定を読み込みました", {
  HA_BASE_URL: CONFIG.HA_BASE_URL,
  HA_TOKEN: CONFIG.HA_TOKEN
    ? `${CONFIG.HA_TOKEN.slice(0, 6)}${"*".repeat(10)}`
    : "(未設定)",
  WS_URL: CONFIG.buildWsUrl(),
});