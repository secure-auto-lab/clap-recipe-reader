/**
 * 音響解析ユーティリティ
 * クラップ音の検知とRMS（二乗平均平方根）計算
 */

export interface AudioAnalysisConfig {
  threshold: number // 検知閾値（0.0 - 1.0）
  debounceTime: number // デバウンス時間（ミリ秒）
  fftSize: number // FFTサイズ
}

export const DEFAULT_CONFIG: AudioAnalysisConfig = {
  threshold: 0.3,
  debounceTime: 150, // Reduced from 500 to allow double clap (which happens ~200-300ms)
  fftSize: 2048
}

/**
 * RMS（二乗平均平方根）を計算
 * @param dataArray 時間領域データ
 * @returns RMS値（0.0 - 1.0）
 */
export function calculateRMS(dataArray: ArrayLike<number>): number {
  let sum = 0
  for (let i = 0; i < dataArray.length; i++) {
    const normalized = (dataArray[i] - 128) / 128 // -1 to 1 に正規化
    sum += normalized * normalized
  }
  return Math.sqrt(sum / dataArray.length)
}

/**
 * クラップ音検知器クラス
 */
export class ClapDetector {
  private audioContext: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private microphone: MediaStreamAudioSourceNode | null = null
  private dataArray: Uint8Array | null = null
  private rafId: number | null = null
  private lastClapTime: number = 0
  private config: AudioAnalysisConfig
  private waitForDoubleClap: number | null = null
  private onDoubleClapCallback: (() => void) | null = null
  private onClapCallback: (() => void) | null = null
  private onVolumeCallback: ((volume: number) => void) | null = null

  constructor(config: Partial<AudioAnalysisConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * マイクアクセスを開始してクラップ検知を開始
   */
  async start(
    onClap: () => void,
    onDoubleClap: () => void,
    onVolume?: (volume: number) => void
  ): Promise<void> {
    try {
      console.log('[ClapDetector] Starting detection...');
      // マイクアクセスの取得
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      console.log('[ClapDetector] Microphone access granted');

      // AudioContextとAnalyserNodeのセットアップ
      this.audioContext = new AudioContext()

      // Explicitly resume AudioContext if suspended (Policy fix)
      if (this.audioContext.state === 'suspended') {
        console.log('[ClapDetector] Resuming suspended AudioContext...');
        await this.audioContext.resume();
      }
      console.log(`[ClapDetector] AudioContext state: ${this.audioContext.state}`);

      this.analyser = this.audioContext.createAnalyser()
      this.analyser.fftSize = this.config.fftSize
      this.analyser.smoothingTimeConstant = 0.3

      this.microphone = this.audioContext.createMediaStreamSource(stream)

      // High-pass filter to reduce speech interference
      const filter = this.audioContext.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 800; // Cutoff at 800Hz

      // Connect: Mic -> Filter -> Analyser
      this.microphone.connect(filter);
      filter.connect(this.analyser);

      this.dataArray = new Uint8Array(this.analyser.frequencyBinCount)
      this.onClapCallback = onClap
      this.onDoubleClapCallback = onDoubleClap
      this.onVolumeCallback = onVolume || null

      // 解析ループを開始
      this.analyze()
      console.log('[ClapDetector] Analysis loop started (using setTimeout)');
    } catch (error) {
      console.error('[ClapDetector] マイクアクセスエラー:', error)
      throw new Error('マイクへのアクセスが拒否されました: ' + error)
    }
  }

  /**
   * 音響解析ループ
   */
  private analyze = (): void => {
    if (!this.analyser || !this.dataArray) return

    // 時間領域データを取得
    this.analyser.getByteTimeDomainData(this.dataArray as Uint8Array<ArrayBuffer>)

    // RMSを計算
    const rms = calculateRMS(this.dataArray)

    // 音量コールバックを実行
    if (this.onVolumeCallback) {
      this.onVolumeCallback(rms)
    }

    // クラップ検知
    const now = Date.now()
    const timeSinceLastClap = now - this.lastClapTime

    if (rms > 0.05) {
      console.log(`[ClapDetector] Peak RMS: ${rms.toFixed(4)} (Threshold: ${this.config.threshold})`);
    }

    if (rms > this.config.threshold) {
      // console.log(`[ClapDetector] Threshold passed (RMS: ${rms.toFixed(4)} > ${this.config.threshold})`);
      if (timeSinceLastClap > this.config.debounceTime) {
        console.log(`[ClapDetector] CLAP DETECTED! RMS: ${rms.toFixed(4)}`);
        this.lastClapTime = now

        // Double Clap Logic
        if (this.waitForDoubleClap) {
          // Second clap within window! -> Double Clap
          clearTimeout(this.waitForDoubleClap);
          this.waitForDoubleClap = null;
          console.log('[ClapDetector] DOUBLE CLAP CONFIRMED!');
          if (this.onDoubleClapCallback) {
            this.onDoubleClapCallback();
          }
        } else {
          // First clap -> Wait for potential second clap
          this.waitForDoubleClap = window.setTimeout(() => {
            // No second clap arrived -> Single Clap
            this.waitForDoubleClap = null;
            // console.log('[ClapDetector] SINGLE CLAP CONFIRMED');
            if (this.onClapCallback) {
              this.onClapCallback();
            }
          }, 600); // 600ms window for double clap
        }
      }
    }

    // 解析ループを開始
    // Offscreen DocumentではrequestAnimationFrameが動かない可能性があるためsetTimeoutを使用
    // 20ms = 50Hz
    this.rafId = window.setTimeout(this.analyze, 20);
  }

  stop(): void {
    if (this.rafId !== null) {
      clearTimeout(this.rafId)
      this.rafId = null
    }

    if (this.microphone) {
      this.microphone.disconnect()
      this.microphone = null
    }

    if (this.analyser) {
      this.analyser.disconnect()
      this.analyser = null
    }

    if (this.audioContext) {
      this.audioContext.close()
      this.audioContext = null
    }

    this.dataArray = null
    this.onClapCallback = null
    this.onVolumeCallback = null
  }

  /**
   * 設定を更新
   */
  updateConfig(config: Partial<AudioAnalysisConfig>): void {
    this.config = { ...this.config, ...config }
    if (this.analyser && config.fftSize !== undefined) {
      this.analyser.fftSize = config.fftSize
      this.dataArray = new Uint8Array(this.analyser.frequencyBinCount)
    }
  }

  /**
   * 現在の設定を取得
   */
  getConfig(): AudioAnalysisConfig {
    return { ...this.config }
  }
}
