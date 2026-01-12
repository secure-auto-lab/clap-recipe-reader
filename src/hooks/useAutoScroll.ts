import { useCallback } from 'react'
import type { RefObject } from 'react'

export interface UseAutoScrollOptions {
  scrollAmount?: number // スクロール量（%）
  containerRef?: RefObject<HTMLElement> // スクロール対象要素（未指定の場合はwindow）
}

export interface UseAutoScrollReturn {
  scroll: () => void
  scrollToTop: () => void
  scrollToBottom: () => void
}

/**
 * 自動スクロールカスタムフック
 * 指定された割合でページをスムーズスクロール
 */
export function useAutoScroll(
  options: UseAutoScrollOptions = {}
): UseAutoScrollReturn {
  const { scrollAmount = 75, containerRef } = options

  const scroll = useCallback(() => {
    const container = containerRef?.current

    if (container) {
      // 特定の要素をスクロール
      const scrollHeight = container.scrollHeight
      const clientHeight = container.clientHeight
      const currentScroll = container.scrollTop
      const scrollDistance = (clientHeight * scrollAmount) / 100

      const newScrollTop = Math.min(
        currentScroll + scrollDistance,
        scrollHeight - clientHeight
      )

      container.scrollTo({
        top: newScrollTop,
        behavior: 'smooth'
      })
    } else {
      // window をスクロール
      const viewportHeight = window.innerHeight
      const currentScroll = window.scrollY
      const scrollDistance = (viewportHeight * scrollAmount) / 100

      window.scrollTo({
        top: currentScroll + scrollDistance,
        behavior: 'smooth'
      })
    }
  }, [scrollAmount, containerRef])

  const scrollToTop = useCallback(() => {
    const container = containerRef?.current

    if (container) {
      container.scrollTo({
        top: 0,
        behavior: 'smooth'
      })
    } else {
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      })
    }
  }, [containerRef])

  const scrollToBottom = useCallback(() => {
    const container = containerRef?.current

    if (container) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth'
      })
    } else {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: 'smooth'
      })
    }
  }, [containerRef])

  return {
    scroll,
    scrollToTop,
    scrollToBottom
  }
}
