import { useEffect, useRef, useState, useCallback } from 'react'
import { ClapDetector } from '../utils/audioAnalysis'
import type { AudioAnalysisConfig } from '../utils/audioAnalysis'

export interface UseClapDetectionOptions {
  enabled?: boolean
  onClap?: () => void
  config?: Partial<AudioAnalysisConfig>
}

export interface UseClapDetectionReturn {
  isActive: boolean
  volume: number
  error: string | null
  startDetection: () => Promise<void>
  stopDetection: () => void
}

/**
 * クラップ検知カスタムフック
 * マイクアクセスを管理し、クラップ音を検知する
 */
export function useClapDetection(
  options: UseClapDetectionOptions = {}
): UseClapDetectionReturn {
  const { enabled = true, onClap, config } = options

  const [isActive, setIsActive] = useState(false)
  const [volume, setVolume] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const detectorRef = useRef<ClapDetector | null>(null)

  const startDetection = useCallback(async () => {
    if (isActive) return

    try {
      setError(null)

      if (!detectorRef.current) {
        detectorRef.current = new ClapDetector(config)
      }

      await detectorRef.current.start(
        () => {
          if (onClap) {
            onClap()
          }
        },
        () => {
          // Double clap not currently used in this hook
          // If needed, we can add 'onDoubleClap' to options
        },
        (vol) => {
          setVolume(vol)
        }
      )

      setIsActive(true)
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'マイクアクセスに失敗しました'
      setError(errorMessage)
      setIsActive(false)
    }
  }, [isActive, onClap, config])

  const stopDetection = useCallback(() => {
    if (detectorRef.current) {
      detectorRef.current.stop()
      setIsActive(false)
      setVolume(0)
    }
  }, [])

  // enabled が変更されたら、検知を開始/停止
  useEffect(() => {
    if (enabled && !isActive) {
      startDetection()
    } else if (!enabled && isActive) {
      stopDetection()
    }
  }, [enabled, isActive, startDetection, stopDetection])

  // configが変更されたら、detectorの設定を更新
  useEffect(() => {
    if (detectorRef.current && config) {
      detectorRef.current.updateConfig(config)
    }
  }, [config])

  // クリーンアップ
  useEffect(() => {
    return () => {
      if (detectorRef.current) {
        detectorRef.current.stop()
      }
    }
  }, [])

  return {
    isActive,
    volume,
    error,
    startDetection,
    stopDetection
  }
}
