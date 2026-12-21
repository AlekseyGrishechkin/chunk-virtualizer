import type { ScrollAlignment, UseChunkVirtualizerOptions, VirtualItem } from './types'

export const DEFAULT_INITIAL_COUNT = 30
export const DEFAULT_STEP = 20
export const DEFAULT_OVERSCAN = 5
export const DEFAULT_SCROLL_DURATION = 300

export const toPositiveNumber = (value: number, fallback: number): number =>
  Number.isFinite(value) && value > 0 ? value : fallback

export const sanitizeOptions = ({
  itemCount,
  itemSize,
  initialCount = DEFAULT_INITIAL_COUNT,
  step = DEFAULT_STEP,
  overscan = DEFAULT_OVERSCAN,
}: Pick<
  UseChunkVirtualizerOptions,
  'itemCount' | 'itemSize' | 'initialCount' | 'step' | 'overscan'
>) => {
  const safeItemSize = toPositiveNumber(itemSize, 1)
  const safeStep = toPositiveNumber(step, DEFAULT_STEP)
  const safeOverscan = Math.max(0, Number.isFinite(overscan) ? overscan : DEFAULT_OVERSCAN)
  const safeItemCount = Math.max(0, Number.isFinite(itemCount) ? itemCount : 0)
  const safeInitialCount = Math.min(
    toPositiveNumber(initialCount, DEFAULT_INITIAL_COUNT),
    safeItemCount
  )

  return {
    safeItemSize,
    safeStep,
    safeOverscan,
    safeItemCount,
    safeInitialCount,
  }
}

export const calculateNextLoadedCount = ({
  currentLoadedCount,
  scrollOffset,
  containerSize,
  safeItemCount,
  safeItemSize,
  safeStep,
  safeOverscan,
}: {
  currentLoadedCount: number
  scrollOffset: number
  containerSize: number
  safeItemCount: number
  safeItemSize: number
  safeStep: number
  safeOverscan: number
}): number => {
  if (currentLoadedCount >= safeItemCount) return currentLoadedCount

  const currentTotalSize = currentLoadedCount * safeItemSize
  const scrollRemaining = currentTotalSize - (scrollOffset + containerSize)
  const threshold = safeItemSize * 3

  if (scrollRemaining > threshold) return currentLoadedCount

  const visibleEnd = Math.ceil((scrollOffset + containerSize) / safeItemSize)
  const targetCount = visibleEnd + safeOverscan + 3
  const nextCount = Math.max(currentLoadedCount + safeStep, targetCount)

  return Math.min(safeItemCount, nextCount)
}

export const calculateVirtualWindow = ({
  effectiveLoadedCount,
  safeItemSize,
  scrollOffset,
  containerSize,
  safeOverscan,
}: {
  effectiveLoadedCount: number
  safeItemSize: number
  scrollOffset: number
  containerSize: number
  safeOverscan: number
}): { virtualItems: VirtualItem[]; totalSize: number } => {
  const totalSize = effectiveLoadedCount * safeItemSize
  const startIndex = Math.max(0, Math.floor(scrollOffset / safeItemSize) - safeOverscan)
  const endIndex = Math.min(
    effectiveLoadedCount - 1,
    Math.floor((scrollOffset + containerSize) / safeItemSize) + safeOverscan
  )

  const rangeSize = endIndex >= startIndex ? endIndex - startIndex + 1 : 0

  const virtualItems: VirtualItem[] = Array.from({ length: rangeSize }, (_, k) => {
    const index = startIndex + k
    return {
      index,
      size: safeItemSize,
      start: index * safeItemSize,
    }
  })

  return { virtualItems, totalSize }
}

export const calculateTargetScrollOffset = ({
  index,
  align,
  startOffset,
  containerSize,
  effectiveLoadedCount,
  safeItemSize,
}: {
  index: number
  align: ScrollAlignment
  startOffset: number
  containerSize: number
  effectiveLoadedCount: number
  safeItemSize: number
}): number | null => {
  const maxScroll = Math.max(0, effectiveLoadedCount * safeItemSize - containerSize)
  const itemStart = index * safeItemSize
  const itemEnd = itemStart + safeItemSize

  let targetOffset: number

  switch (align) {
    case 'center':
      targetOffset = itemStart - containerSize / 2 + safeItemSize / 2
      break
    case 'end':
      targetOffset = itemEnd - containerSize
      break
    case 'auto':
      if (itemStart < startOffset) {
        targetOffset = itemStart
      } else if (itemEnd > startOffset + containerSize) {
        targetOffset = itemEnd - containerSize
      } else {
        return null
      }
      break
    case 'start':
    default:
      targetOffset = itemStart
      break
  }

  return Math.max(0, Math.min(targetOffset, maxScroll))
}
