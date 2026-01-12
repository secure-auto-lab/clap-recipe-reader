/**
 * Content Script
 * Webページに注入され、クラップ検知とスクロールを実行
 */

// import { ClapDetector } from '../utils/audioAnalysis' // Removed
import { loadSettings, onSettingsChanged } from '../utils/storage'
import type { ExtensionSettings } from '../utils/storage'
import './content-script.css'

// let detector: ClapDetector | null = null // Removed
console.log('[Clap Recipe Reader] Content Script Loaded!');
let settings: ExtensionSettings
let indicator: HTMLDivElement | null = null
// let volumeBar: HTMLDivElement | null = null // Unused for now


/**
 * インジケーター要素を作成
 */
function createIndicator(): void {
  indicator = document.createElement('div')
  indicator.id = 'clap-recipe-reader-indicator'
  indicator.className = 'crr-indicator'

  const icon = document.createElement('div')
  icon.className = 'crr-icon'
  icon.textContent = '👏'

  const statusText = document.createElement('div')
  statusText.className = 'crr-status'
  statusText.textContent = 'リスニング中...'

  /*
  volumeBar = document.createElement('div')
  volumeBar.className = 'crr-volume-bar'

  const volumeFill = document.createElement('div')
  volumeFill.className = 'crr-volume-fill'
  volumeBar.appendChild(volumeFill)
  */

  indicator.appendChild(icon)
  indicator.appendChild(statusText)
  // indicator.appendChild(volumeBar)

  document.body.appendChild(indicator)
}

/**
 * インジケーターを削除
 */
function removeIndicator(): void {
  if (indicator) {
    indicator.remove()
    indicator = null
    // volumeBar = null
  }
}

/**
 * 音量インジケーターを更新 (現在未使用 - Offscreenからのメッセージで実装予定)
 */
/*
function updateVolumeIndicator(volume: number): void {
  if (volumeBar) {
    const fill = volumeBar.querySelector('.crr-volume-fill') as HTMLDivElement
    if (fill) {
      const percentage = Math.min(volume * 100, 100)
      fill.style.width = `${percentage}%`
    }
  }
}
*/

/**
 * クラップ検知時のフィードバック
 */
function showClapFeedback(): void {
  if (indicator) {
    indicator.classList.add('crr-clap-detected')
    setTimeout(() => {
      indicator?.classList.remove('crr-clap-detected')
    }, 300)
  }
}

/**
 * ページをスクロール
 */
function scrollPage(): void {
  const viewportHeight = window.innerHeight
  const currentScroll = window.scrollY
  const scrollDistance = (viewportHeight * settings.scrollAmount) / 100

  window.scrollTo({
    top: currentScroll + scrollDistance,
    behavior: 'smooth'
  })

  console.log(`[Clap Recipe Reader] スクロールしました: ${scrollDistance}px`)
}

/**
 * クラップ検知を開始
 */
/**
 * クラップ検知を開始（バックグラウンドへ依頼）
 */
async function startDetection(): Promise<void> {
  console.log('[Clap Recipe Reader] クラップ検知開始を要求します');
  createIndicator();

  // バックグラウンドに依頼
  chrome.runtime.sendMessage({
    action: 'ENABLE_DETECTION',
    settings: settings
  });
}

/**
 * クラップ検知を停止
 */
function stopDetection(): void {
  console.log('[Clap Recipe Reader] クラップ検知停止を要求します');
  removeIndicator();
  chrome.runtime.sendMessage({ action: 'DISABLE_DETECTION' });
}

// メッセージリスナー (スクロール命令を受信)
chrome.runtime.onMessage.addListener((message, _sender, _sendResponse) => {
  if (message.action === 'SCROLL_REQUEST') {
    showClapFeedback();
    scrollPage(); // Default (Down)
  } else if (message.action === 'SCROLL_UP_REQUEST') {
    // Scroll Up logic
    const viewportHeight = window.innerHeight
    const scrollDistance = (viewportHeight * settings.scrollAmount) / 100

    // Add visual feedback for Up
    if (indicator) {
      // Reuse visual feedback but maybe could differentiate later
      indicator.classList.add('crr-clap-detected')
      setTimeout(() => indicator?.classList.remove('crr-clap-detected'), 300)
    }

    window.scrollBy({
      top: -scrollDistance, // Negative for UP
      behavior: 'smooth'
    })
    console.log(`[Clap Recipe Reader] 上スクロール: -${scrollDistance}px`)
  }
});

/**
 * 初期化
 */
async function initialize(): Promise<void> {
  settings = await loadSettings()

  if (settings.enabled) {
    await startDetection()
  }

  // 設定変更をリッスン
  onSettingsChanged((changes) => {
    if (changes.enabled) {
      settings.enabled = changes.enabled.newValue as boolean
      if (settings.enabled) {
        startDetection()
      } else {
        stopDetection()
      }
    }

    if (changes.sensitivity) {
      settings.sensitivity = changes.sensitivity.newValue as number
      // 感度変更をバックグラウンドへ通知 (OFFSCREEN再起動 or 設定更新)
      // 簡易的に再起動させる
      if (settings.enabled) {
        startDetection();
      }
    }

    if (changes.debounceTime) {
      settings.debounceTime = changes.debounceTime.newValue as number
      if (settings.enabled) {
        startDetection();
      }
    }

    if (changes.scrollAmount) {
      settings.scrollAmount = changes.scrollAmount.newValue as number
    }
  })

  // Background Service Workerからのメッセージをリッスン
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.action === 'getStatus') {
      sendResponse({
        isActive: settings.enabled,
        settings
      })
    }
  })
}

// ページロード時に初期化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize)
} else {
  initialize()
}

// クリーンアップ
window.addEventListener('beforeunload', () => {
  stopDetection()
})
