// @vitest-environment happy-dom

import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useChunkVirtualizer } from './useChunkVirtualizer'

const mockResizeObserver = vi.fn().mockImplementation((callback) => ({
  observe: vi.fn(() => {
    callback([
      {
        borderBoxSize: [{ blockSize: 500, inlineSize: 500 }],
        contentRect: { height: 500, width: 500 },
      },
    ])
  }),
  disconnect: vi.fn(),
}))
vi.stubGlobal('ResizeObserver', mockResizeObserver)

describe('useChunkVirtualizer', () => {
  let scrollContainerRef: React.RefObject<HTMLElement>

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()

    // Эмулируем асинхронный rAF с шагом 16мс (60fps), чтобы избежать бесконечной рекурсии в smooth-аниматоре
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      return window.setTimeout(() => cb(performance.now()), 16)
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      clearTimeout(id)
    })

    const element = document.createElement('div')
    Object.defineProperty(element, 'clientHeight', { value: 500, writable: true })
    Object.defineProperty(element, 'clientWidth', { value: 500, writable: true })
    Object.defineProperty(element, 'scrollTop', { value: 0, writable: true })
    Object.defineProperty(element, 'scrollLeft', { value: 0, writable: true })
    scrollContainerRef = { current: element }
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // --- Твои базовые тесты ---

  it('should initialize geometry state with proper default configurations', () => {
    const { result } = renderHook(() =>
      useChunkVirtualizer({
        itemCount: 100,
        itemSize: 50,
        scrollContainerRef,
      })
    )

    expect(result.current.virtualItems.length).toBe(16)
    expect(result.current.totalSize).toBe(1500)
    expect(result.current.loadedCount).toBe(30)
  })

  it('should fallback to 1px size if itemSize is invalid (<= 0) to avoid division by zero', () => {
    const { result } = renderHook(() =>
      useChunkVirtualizer({
        itemCount: 100,
        itemSize: 0,
        scrollContainerRef,
      })
    )

    expect(result.current.virtualItems[0].size).toBe(1)
  })

  it('should reset loadedCount and scroll position back to 0 on calling reset()', () => {
    const { result } = renderHook(() =>
      useChunkVirtualizer({
        itemCount: 100,
        itemSize: 50,
        scrollContainerRef,
      })
    )

    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 300
    }

    act(() => {
      result.current.reset()
    })

    expect(result.current.loadedCount).toBe(30)
    expect(scrollContainerRef.current?.scrollTop).toBe(0)
  })

  // --- Новые тесты на чанкинг и scrollToIndex ---

  it('should progressively load next chunk when scrolling near the threshold', () => {
    const { result } = renderHook(() =>
      useChunkVirtualizer({
        itemCount: 100,
        itemSize: 50,
        initialCount: 30,
        step: 20,
        scrollContainerRef,
      })
    )

    // totalSize = 1500px, containerSize = 500px. Порог = 3 * 50 = 150px.
    // Скроллим до 900px (остаток: 1500 - (900 + 500) = 100px <= 150px)
    act(() => {
      scrollContainerRef.current!.scrollTop = 900
      scrollContainerRef.current!.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(16)
    })

    expect(result.current.loadedCount).toBe(50)
    expect(result.current.totalSize).toBe(2500)
  })

  it('should expand loadedCount and scroll to unloaded index with scrollToIndex', () => {
    const { result } = renderHook(() =>
      useChunkVirtualizer({
        itemCount: 200,
        itemSize: 50,
        initialCount: 30,
        overscan: 5,
        scrollContainerRef,
      })
    )

    // Индекс 80 находится за пределами initialCount (30)
    act(() => {
      result.current.scrollToIndex(80, { align: 'start', behavior: 'auto' })
    })

    // 1. scrollToIndex расширяет до 86 (80 + overscan 5 + 1) и скроллит к 3800px
    // 2. Т.к. скролл достиг края 4300px, прогрессивный чанкинг сразу докидывает еще один step (+20) -> 106
    expect(result.current.loadedCount).toBe(106)
    expect(scrollContainerRef.current?.scrollTop).toBe(3800)

  })

  it('should align item properly for start, center, end, and auto', () => {
    const { result } = renderHook(() =>
      useChunkVirtualizer({
        itemCount: 100,
        itemSize: 50,
        initialCount: 50,
        scrollContainerRef,
      })
    )

    // center: index 10 (start = 500) -> 500 - 500/2 + 50/2 = 275
    act(() => {
      result.current.scrollToIndex(10, { align: 'center', behavior: 'auto' })
    })
    expect(scrollContainerRef.current?.scrollTop).toBe(275)

    // end: index 15 (end = 800) -> 800 - 500 = 300
    act(() => {
      result.current.scrollToIndex(15, { align: 'end', behavior: 'auto' })
    })
    expect(scrollContainerRef.current?.scrollTop).toBe(300)

    // auto: элемент 12 (600..650) уже внутри вьюпорта (300..800) -> скролл не должен меняться
    act(() => {
      result.current.scrollToIndex(12, { align: 'auto', behavior: 'auto' })
    })
    expect(scrollContainerRef.current?.scrollTop).toBe(300)
  })

  it('should animate smoothly and stop when interrupted by user wheel event', () => {
    const { result } = renderHook(() =>
      useChunkVirtualizer({
        itemCount: 100,
        itemSize: 50,
        initialCount: 50,
        scrollContainerRef,
      })
    )

    // Запускаем плавный скролл к индексу 20 (target = 1000px) на 300мс
    act(() => {
      result.current.scrollToIndex(20, { align: 'start', behavior: 'smooth', duration: 300 })
    })

    // Проматываем половину времени (150мс) -> анимация в процессе
    act(() => {
      vi.advanceTimersByTime(150)
    })
    const midScroll = scrollContainerRef.current!.scrollTop
    expect(midScroll).toBeGreaterThan(0)
    expect(midScroll).toBeLessThan(1000)

    // Пользователь крутит колесико -> анимация должна мгновенно остановиться
    act(() => {
      scrollContainerRef.current!.dispatchEvent(new Event('wheel'))
      vi.advanceTimersByTime(300)
    })
    expect(scrollContainerRef.current!.scrollTop).toBe(midScroll)
  })
})
