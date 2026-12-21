import type { RefObject } from 'react'

export type ScrollDirection = 'horizontal' | 'vertical'

export type ScrollAlignment = 'start' | 'center' | 'end' | 'auto'

export interface ScrollToIndexOptions {
  align?: ScrollAlignment
  behavior?: ScrollBehavior
  duration?: number
}

export interface UseChunkVirtualizerOptions {
  itemCount: number
  itemSize: number
  initialCount?: number
  step?: number
  direction?: ScrollDirection
  overscan?: number
  scrollContainerRef: RefObject<HTMLElement | null>
  resetTrigger?: string | number | boolean
}

export interface VirtualItem {
  index: number
  size: number
  start: number
}

export interface UseChunkVirtualizerReturn {
  virtualItems: VirtualItem[]
  totalSize: number
  loadedCount: number
  reset: () => void
  scrollToIndex: (index: number, options?: ScrollToIndexOptions) => void
}

export interface PendingScroll {
  index: number
  align: ScrollAlignment
  behavior: ScrollBehavior
  duration?: number
}
