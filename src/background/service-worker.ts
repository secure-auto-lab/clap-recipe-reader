/**
 * Background Service Worker
 * 拡張機能全体の状態管理とメッセージング
 */

import { DEFAULT_SETTINGS } from '../utils/storage'

/**
 * インストール時の処理
 */
chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    // 初回インストール時にデフォルト設定を保存
    await chrome.storage.sync.set(DEFAULT_SETTINGS)
    console.log('[Clap Recipe Reader] 拡張機能がインストールされました')

    // ウェルカムページを開く（オプション）
    // chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') })
  } else if (details.reason === 'update') {
    console.log('[Clap Recipe Reader] 拡張機能が更新されました')
    // Migration: Force update debounceTime to 150ms if it is still 500ms (legacy)
    chrome.storage.sync.get(['debounceTime']).then((result) => {
      if (!result.debounceTime || result.debounceTime === 500) {
        console.log('[Migration] Updating debounceTime to 150ms');
        chrome.storage.sync.set({ debounceTime: 150 });
      }
    });
  }
})

const OFFSCREEN_DOCUMENT_PATH = '/src/offscreen/offscreen.html';
let pendingConfig: any = null;

async function sendStartCommand(settings: any) {
  if (!settings) return;
  chrome.runtime.sendMessage({
    action: 'START_RECORDING',
    config: {
      threshold: settings.sensitivity,
      debounceTime: settings.debounceTime
    }
  }).catch((e) => console.log('Start command failed (retry?):', e));
}

/**
 * オフスクリーンドキュメントのセットアップ
 */
async function setupOffscreenDocument(path: string) {
  // すでにあるか確認
  if (await chrome.offscreen.hasDocument()) {
    return;
  }

  // 作成
  await chrome.offscreen.createDocument({
    url: path,
    reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK, chrome.offscreen.Reason.USER_MEDIA],
    justification: 'To access microphone for clap detection',
  });
}

/**
 * メッセージハンドラー
 */
chrome.runtime.onMessage.addListener(async (message, _sender, sendResponse) => {
  if (message.action === 'updateBadge') {
    updateBadge(message.enabled)
    sendResponse({ success: true })
  } else if (message.action === 'ENABLE_DETECTION') {
    pendingConfig = message.settings;

    const hasDoc = await chrome.offscreen.hasDocument();
    if (!hasDoc) {
      await setupOffscreenDocument(OFFSCREEN_DOCUMENT_PATH);
      // Wait for OFFSCREEN_LOADED event to send command
      console.log('[Background] Created offscreen, waiting for handshake...');
    } else {
      // Already exists, send command immediately
      console.log('[Background] Offscreen exists, sending start command...');
      sendStartCommand(pendingConfig);
    }
  } else if (message.action === 'OFFSCREEN_LOADED') {
    console.log('[Background] Handshake received: OFFSCREEN_LOADED');
    if (pendingConfig) {
      sendStartCommand(pendingConfig);
    }
  } else if (message.action === 'DISABLE_DETECTION') {
    chrome.runtime.sendMessage({ action: 'STOP_RECORDING' });
    // オフスクリーンを閉じるべき？ AudioContextの解放はSTOPでされる。
    // ドキュメント自体は閉じてもいいが、再生成のコストを考慮して維持でもOK。
    // closeOffscreenDocument(); 
  } else if (message.action === 'CLAP_DETECTED_DOWN' || message.action === 'CLAP_DETECTED') { // Support legacy action just in case
    // オフスクリーン -> バックグラウンド -> アクティブなタブへ転送 (Down)
    const tabs = await chrome.tabs.query({ active: true });
    if (tabs.length > 0) {
      for (const tab of tabs) {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, { action: 'SCROLL_REQUEST' }).catch(() => { });
        }
      }
    }
  } else if (message.action === 'CLAP_DETECTED_UP') {
    // オフスクリーン -> バックグラウンド -> アクティブなタブへ転送 (Up)
    const tabs = await chrome.tabs.query({ active: true });
    if (tabs.length > 0) {
      for (const tab of tabs) {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, { action: 'SCROLL_UP_REQUEST' }).catch(() => { });
        }
      }
    }
  } else if (message.action === 'FORWARD_LOG') {
    // オフスクリーンからのログを表示
    if (message.type === 'error') {
      console.error(message.message);
    } else {
      console.log(message.message);
    }
  }

  return true
})

/**
 * バッジの更新
 */
async function updateBadge(enabled: boolean): Promise<void> {
  if (enabled) {
    await chrome.action.setBadgeText({ text: 'ON' })
    await chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' })
  } else {
    await chrome.action.setBadgeText({ text: 'OFF' })
    await chrome.action.setBadgeBackgroundColor({ color: '#9E9E9E' })
  }
}

/**
 * 設定変更の監視
 */
chrome.storage.onChanged.addListener(async (changes, areaName) => {
  if (areaName === 'sync' && changes.enabled) {
    const enabled = changes.enabled.newValue as boolean;
    await updateBadge(enabled);

    if (enabled) {
      // 設定のみ読み込んで開始は難しいので、アクティブタブにリロードを促すか、
      // 全タブに通知する等が理想だが、まずはシンプルにバッジ更新のみ。
      // ※コンテンツスクリプト側でstorage変更検知して ENABLE_DETECTION を投げる設計にする。
    } else {
      chrome.runtime.sendMessage({ action: 'STOP_RECORDING' });
    }
  }

  // 感度変更などを転送
  if (areaName === 'sync' && (changes.sensitivity || changes.debounceTime)) {
    const sensitivity = changes.sensitivity ? changes.sensitivity.newValue : (await chrome.storage.sync.get('sensitivity')).sensitivity;
    const debounceTime = changes.debounceTime ? changes.debounceTime.newValue : (await chrome.storage.sync.get('debounceTime')).debounceTime;

    chrome.runtime.sendMessage({
      action: 'UPDATE_CONFIG',
      config: {
        threshold: sensitivity,
        debounceTime: debounceTime
      }
    }).catch(() => {
      // Offscreen might not be ready
    });
  }
})

/**
 * 初期バッジの設定
 */
async function initializeBadge(): Promise<void> {
  const result = await chrome.storage.sync.get(['enabled'])
  const enabled = result.enabled as boolean | undefined
  await updateBadge(enabled ?? DEFAULT_SETTINGS.enabled)
}

// サービスワーカー起動時にバッジを初期化
initializeBadge()

console.log('[Clap Recipe Reader] Background Service Worker (Offscreen aware) Started')
