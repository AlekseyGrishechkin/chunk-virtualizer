import { useCallback, useRef, useState, useEffect, useMemo } from 'react'
import type {
  PendingScroll,
  ScrollAlignment,
  ScrollToIndexOptions,
  UseChunkVirtualizerOptions,
  UseChunkVirtualizerReturn,
} from './types'
import {
  DEFAULT_INITIAL_COUNT,
  DEFAULT_OVERSCAN,
  DEFAULT_STEP,
  calculateNextLoadedCount,
  calculateTargetScrollOffset,
  calculateVirtualWindow,
  sanitizeOptions,
} from './math'
import { createScrollAnimator } from './scrollAnimator'

export const useChunkVirtualizer = ({
  itemCount,
  itemSize,
  initialCount = DEFAULT_INITIAL_COUNT,
  step = DEFAULT_STEP,
  direction = 'vertical',
  overscan = DEFAULT_OVERSCAN,
  scrollContainerRef,
  resetTrigger,
}: UseChunkVirtualizerOptions): UseChunkVirtualizerReturn => {
  const {
    safeItemSize,
    safeStep,
    safeOverscan,
    safeItemCount,
    safeInitialCount,
  } = sanitizeOptions({
    itemCount,
    itemSize,
    initialCount,
    step,
    overscan,
  })

  const [loadedCount, setLoadedCount] = useState(safeInitialCount)
  const [scrollOffset, setScrollOffset] = useState(0)
  const [containerSize, setContainerSize] = useState(0)

  const pendingScrollRef = useRef<PendingScroll | null>(null)
  const animatorRef = useRef<ReturnType<typeof createScrollAnimator> | null>(null)

  if (!animatorRef.current) {
    animatorRef.current = createScrollAnimator()
  }

  const isVertical = direction === 'vertical'
  const effectiveLoadedCount = Math.min(loadedCount, safeItemCount)

  if (loadedCount > safeItemCount) {
    setLoadedCount(safeItemCount)
  }

  const executeScroll = useCallback(
    (index: number, align: ScrollAlignment, behavior: ScrollBehavior, duration?: number) => {
      const container = scrollContainerRef.current
      if (!container) return

      const currentContainerSize =
        containerSize || (isVertical ? container.clientHeight : container.clientWidth)
      const startOffset = isVertical ? container.scrollTop : container.scrollLeft

      const targetOffset = calculateTargetScrollOffset({
        index,
        align,
        startOffset,
        containerSize: currentContainerSize,
        effectiveLoadedCount,
        safeItemSize,
      })

      if (targetOffset === null) return

      animatorRef.current?.scrollTo({
        container,
        targetOffset,
        isVertical,
        behavior,
        duration,
        onStep: setScrollOffset,
      })
    },
    [scrollContainerRef, containerSize, isVertical, effectiveLoadedCount, safeItemSize]
  )

  const scrollToIndex = useCallback(
    (index: number, options?: ScrollToIndexOptions) => {
      if (safeItemCount === 0 || !Number.isFinite(index)) return

      const clampedIndex = Math.max(0, Math.min(Math.floor(index), safeItemCount - 1))
      const align = options?.align ?? 'auto'
      const behavior = options?.behavior ?? 'auto'
      const duration = options?.duration
      const requiredCount = Math.min(safeItemCount, clampedIndex + safeOverscan + 1)

      if (requiredCount > effectiveLoadedCount) {
        pendingScrollRef.current = { index: clampedIndex, align, behavior, duration }
        setLoadedCount(requiredCount)
      } else {
        pendingScrollRef.current = null
        executeScroll(clampedIndex, align, behavior, duration)
      }
    },
    [safeItemCount, safeOverscan, effectiveLoadedCount, executeScroll]
  )

  useEffect(() => {
    const pending = pendingScrollRef.current
    if (!pending) return

    if (effectiveLoadedCount > pending.index) {
      pendingScrollRef.current = null
      executeScroll(pending.index, pending.align, pending.behavior, pending.duration)
    }
  }, [effectiveLoadedCount, executeScroll])

  const reset = useCallback(() => {
    pendingScrollRef.current = null
    animatorRef.current?.cancel()
    setLoadedCount(safeInitialCount)
    setScrollOffset(0)
    const container = scrollContainerRef.current
    if (container) {
      if (isVertical) container.scrollTop = 0
      else container.scrollLeft = 0
    }
  }, [safeInitialCount, isVertical, scrollContainerRef])

  useEffect(() => {
    reset()
  }, [resetTrigger, reset])

  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries?.length) return
      const entry = entries[0]
      const borderBox = entry.borderBoxSize?.[0] ?? entry.borderBoxSize

      const size = isVertical
        ? borderBox?.blockSize ?? entry.contentRect.height
        : borderBox?.inlineSize ?? entry.contentRect.width

      setContainerSize(size)
    })

    resizeObserver.observe(container)
    setScrollOffset(isVertical ? Math.max(0, container.scrollTop) : Math.max(0, container.scrollLeft))

    return () => resizeObserver.disconnect()
  }, [scrollContainerRef, isVertical])

  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return

    let animationFrameId: number

    const cancelManualInterruption = () => {
      animatorRef.current?.cancel()
    }

    const handleScroll = () => {
      cancelAnimationFrame(animationFrameId)
      animationFrameId = requestAnimationFrame(() => {
        const currentOffset = isVertical ? container.scrollTop : container.scrollLeft
        setScrollOffset(Math.max(0, currentOffset))
      })
    }

    container.addEventListener('scroll', handleScroll, { passive: true })
    container.addEventListener('wheel', cancelManualInterruption, { passive: true })
    container.addEventListener('touchstart', cancelManualInterruption, { passive: true })

    return () => {
      container.removeEventListener('scroll', handleScroll)
      container.removeEventListener('wheel', cancelManualInterruption)
      container.removeEventListener('touchstart', cancelManualInterruption)
      cancelAnimationFrame(animationFrameId)
      animatorRef.current?.cancel()
    }
  }, [scrollContainerRef, isVertical])

  useEffect(() => {
    if (effectiveLoadedCount >= safeItemCount) return

    setLoadedCount((prev) =>
      calculateNextLoadedCount({
        currentLoadedCount: prev,
        scrollOffset,
        containerSize,
        safeItemCount,
        safeItemSize,
        safeStep,
        safeOverscan,
      })
    )
  }, [scrollOffset, containerSize, effectiveLoadedCount, safeItemCount, safeStep, safeItemSize, safeOverscan])

  const { virtualItems, totalSize } = useMemo(
    () =>
      calculateVirtualWindow({
        effectiveLoadedCount,
        safeItemSize,
        scrollOffset,
        containerSize,
        safeOverscan,
      }),
    [effectiveLoadedCount, safeItemSize, scrollOffset, containerSize, safeOverscan]
  )

  return {
    virtualItems,
    totalSize,
    loadedCount: effectiveLoadedCount,
    reset,
    scrollToIndex,
  }
}
