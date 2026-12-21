import { DEFAULT_SCROLL_DURATION } from './math'

export interface AnimateScrollParams {
  container: HTMLElement
  targetOffset: number
  isVertical: boolean
  behavior: ScrollBehavior
  duration?: number
  onStep: (offset: number) => void
}

export interface ScrollAnimator {
  scrollTo: (params: AnimateScrollParams) => void
  cancel: () => void
}

const easeOutCubic = (progress: number): number => 1 - Math.pow(1 - progress, 3)

export const createScrollAnimator = (): ScrollAnimator => {
  let animationFrameId: number | null = null

  const cancel = () => {
    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId)
      animationFrameId = null
    }
  }

  const applyOffset = (
    container: HTMLElement,
    offset: number,
    isVertical: boolean,
    onStep: (offset: number) => void
  ) => {
    if (isVertical) {
      container.scrollTop = offset
    } else {
      container.scrollLeft = offset
    }
    onStep(offset)
  }

  const scrollTo = ({
    container,
    targetOffset,
    isVertical,
    behavior,
    duration = DEFAULT_SCROLL_DURATION,
    onStep,
  }: AnimateScrollParams) => {
    cancel()

    const startOffset = isVertical ? container.scrollTop : container.scrollLeft
    const distance = targetOffset - startOffset

    if (behavior !== 'smooth' || Math.abs(distance) < 1 || duration <= 0) {
      applyOffset(container, targetOffset, isVertical, onStep)
      return
    }

    const startTime = performance.now()

    const step = (now: number) => {
      const elapsed = now - startTime
      const progress = Math.min(elapsed / duration, 1)
      const nextOffset = startOffset + distance * easeOutCubic(progress)

      applyOffset(container, nextOffset, isVertical, onStep)

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step)
      } else {
        animationFrameId = null
      }
    }

    animationFrameId = requestAnimationFrame(step)
  }

  return {
    scrollTo,
    cancel,
  }
}
