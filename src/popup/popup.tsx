import React, { useState, useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { loadSettings, saveSettings } from '../utils/storage'
import type { ExtensionSettings } from '../utils/storage'
import './Popup.css'

export default function Popup() {
  const [settings, setSettings] = useState<ExtensionSettings>({
    enabled: true,
    scrollAmount: 75,
    sensitivity: 0.3,
    debounceTime: 500
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadSettings().then((loaded) => {
      setSettings(loaded)
      setLoading(false)
    })
  }, [])

  const handleEnabledChange = async (enabled: boolean) => {
    // 権限リクエスト (ONにする場合のみ)
    if (enabled) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // 許可が得られたらすぐにストリームを閉じる (Offscreenで使うため)
        stream.getTracks().forEach(track => track.stop());
      } catch (err) {
        console.error('Microphone permission denied:', err);
        // ユーザーに通知するか、ONにするのをキャンセルする
        // 今回は強制的にONにはしないが、エラーログは出す
        // alert('マイク権限が必要です。許可してください。');
      }
    }

    const newSettings = { ...settings, enabled }
    setSettings(newSettings)
    await saveSettings({ enabled })

    // Background Service Workerにバッジ更新を通知
    chrome.runtime.sendMessage({ action: 'updateBadge', enabled })
  }

  const handleScrollAmountChange = async (value: number) => {
    const newSettings = { ...settings, scrollAmount: value }
    setSettings(newSettings)
    await saveSettings({ scrollAmount: value })
  }

  const handleSensitivityChange = async (value: number) => {
    const newSettings = { ...settings, sensitivity: value }
    setSettings(newSettings)
    await saveSettings({ sensitivity: value })
  }

  const openPdfViewer = () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/pdf-viewer/pdf-viewer.html') })
  }

  if (loading) {
    return (
      <div className="popup">
        <div className="loading">読み込み中...</div>
      </div>
    )
  }

  return (
    <div className="popup">
      <header className="popup-header">
        <h1>👏 クラップレシピリーダー</h1>
      </header>

      <main className="popup-main">
        <div className="setting-group">
          <div className="setting-row">
            <label className="setting-label">機能</label>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => handleEnabledChange(e.target.checked)}
              />
              <span className="toggle-slider"></span>
            </label>
            <span className={`status-text ${settings.enabled ? 'active' : ''}`}>
              {settings.enabled ? '有効' : '無効'}
            </span>
          </div>
        </div>

        <div className="setting-group">
          <div className="setting-row">
            <label className="setting-label">スクロール量</label>
            <span className="setting-value">{settings.scrollAmount}%</span>
          </div>
          <input
            type="range"
            min="25"
            max="100"
            step="5"
            value={settings.scrollAmount}
            onChange={(e) => handleScrollAmountChange(Number(e.target.value))}
            className="slider"
          />
          <div className="slider-labels">
            <span>少ない</span>
            <span>多い</span>
          </div>
        </div>

        <div className="setting-group">
          <div className="setting-row">
            <label className="setting-label">検知感度</label>
            <span className="setting-value">
              {settings.sensitivity <= 0.1 ? '高' :
                settings.sensitivity <= 0.2 ? '中高' :
                  settings.sensitivity <= 0.3 ? '中' :
                    settings.sensitivity <= 0.4 ? '中低' : '低'}
            </span>
          </div>
          <input
            type="range"
            min="1"
            max="5"
            step="1"
            // Threshold 0.1 (High Sens) -> Slider 5
            // Threshold 0.5 (Low Sens) -> Slider 1
            // Value = 6 - (Threshold * 10)
            value={isNaN(settings.sensitivity) ? 3 : Math.round(6 - (settings.sensitivity * 10))}
            onChange={(e) => {
              const sliderVal = Number(e.target.value);
              // Slider 5 -> Threshold 0.1
              // Threshold = (6 - Slider) / 10
              const threshold = (6 - sliderVal) / 10;
              handleSensitivityChange(threshold).catch(err => console.error(err));
            }}
            className="slider"
          />
          <div className="slider-labels">
            <span>低</span>
            <span>高</span>
          </div>
        </div>

        <div className="button-group">
          <button onClick={() => chrome.tabs.create({ url: 'src/setup/setup.html' })} className="btn btn-secondary" style={{ marginBottom: '8px', backgroundColor: '#2196F3' }}>
            🎙️ マイク設定を開く
          </button>
          <button onClick={openPdfViewer} className="btn btn-primary">
            📄 PDFビューアーを開く
          </button>
        </div>

        <div className="info-box">
          <p className="info-text">
            料理中に手を叩くと、ページが自動的にスクロールします。
          </p>
          <p className="info-text">
            マイクの許可が必要です。初回はブラウザで許可してください。
          </p>
        </div>
      </main>

      <footer className="popup-footer">
        <p>v1.0.0</p>
      </footer>
    </div>
  )
}

// Reactアプリをマウント
const root = document.getElementById('root')
if (root) {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <Popup />
    </React.StrictMode>
  )
}
