/**
 * Chrome Storage API ラッパー
 * 拡張機能の設定を保存・読み込み
 */

export interface ExtensionSettings {
  enabled: boolean // 機能の有効/無効
  scrollAmount: number // スクロール量（%）
  sensitivity: number // 検知感度（0.1 - 0.5）
  debounceTime: number // デバウンス時間（ミリ秒）
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  scrollAmount: 75,
  sensitivity: 0.3,
  debounceTime: 150
}

/**
 * 設定を保存
 */
export async function saveSettings(
  settings: Partial<ExtensionSettings>
): Promise<void> {
  try {
    await chrome.storage.sync.set(settings)
  } catch (error) {
    console.error('設定の保存に失敗しました:', error)
    throw error
  }
}

/**
 * 設定を読み込み
 */
export async function loadSettings(): Promise<ExtensionSettings> {
  try {
    const keys = Object.keys(DEFAULT_SETTINGS) as (keyof ExtensionSettings)[]
    const result = await chrome.storage.sync.get(keys)
    return {
      enabled: result.enabled !== undefined ? result.enabled as boolean : DEFAULT_SETTINGS.enabled,
      scrollAmount: result.scrollAmount !== undefined ? result.scrollAmount as number : DEFAULT_SETTINGS.scrollAmount,
      sensitivity: result.sensitivity !== undefined ? result.sensitivity as number : DEFAULT_SETTINGS.sensitivity,
      debounceTime: result.debounceTime !== undefined ? result.debounceTime as number : DEFAULT_SETTINGS.debounceTime
    }
  } catch (error) {
    console.error('設定の読み込みに失敗しました:', error)
    return DEFAULT_SETTINGS
  }
}

/**
 * 特定の設定値を取得
 */
export async function getSetting<K extends keyof ExtensionSettings>(
  key: K
): Promise<ExtensionSettings[K]> {
  try {
    const result = await chrome.storage.sync.get([key as string])
    return result[key] !== undefined ? result[key] as ExtensionSettings[K] : DEFAULT_SETTINGS[key]
  } catch (error) {
    console.error(`設定 "${key}" の読み込みに失敗しました:`, error)
    return DEFAULT_SETTINGS[key]
  }
}

/**
 * 設定の変更をリッスン
 */
export function onSettingsChanged(
  callback: (changes: { [key: string]: chrome.storage.StorageChange }) => void
): void {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'sync') {
      callback(changes)
    }
  })
}

/**
 * 設定をデフォルト値にリセット
 */
export async function resetSettings(): Promise<void> {
  try {
    await chrome.storage.sync.set(DEFAULT_SETTINGS)
  } catch (error) {
    console.error('設定のリセットに失敗しました:', error)
    throw error
  }
}
