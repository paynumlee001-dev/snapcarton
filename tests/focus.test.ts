import { describe, expect, it } from 'vitest'
import { FOCUSABLE_SELECTOR, nextTrapIndex } from '../src/lib/focus'

describe('nextTrapIndex', () => {
  it('lets the browser move focus while it stays inside the ring', () => {
    expect(nextTrapIndex(0, 4, false)).toBeNull()
    expect(nextTrapIndex(2, 4, false)).toBeNull()
    expect(nextTrapIndex(2, 4, true)).toBeNull()
  })

  it('wraps forward from the last element to the first', () => {
    expect(nextTrapIndex(3, 4, false)).toBe(0)
  })

  it('wraps backward from the first element to the last', () => {
    expect(nextTrapIndex(0, 4, true)).toBe(3)
  })

  it('stays on the only element of a one-control dialog', () => {
    expect(nextTrapIndex(0, 1, false)).toBe(0)
    expect(nextTrapIndex(0, 1, true)).toBe(0)
  })

  it('enters the ring when focus is outside it', () => {
    expect(nextTrapIndex(-1, 3, false)).toBe(0)
    expect(nextTrapIndex(-1, 3, true)).toBe(2)
    expect(nextTrapIndex(9, 3, false)).toBe(0)
    expect(nextTrapIndex(9, 3, true)).toBe(2)
  })

  it('gives up instead of throwing on an empty dialog', () => {
    expect(nextTrapIndex(0, 0, false)).toBeNull()
    expect(nextTrapIndex(-1, 0, true)).toBeNull()
  })

  it('selects controls a dialog actually offers, skipping hidden and disabled ones', () => {
    expect(FOCUSABLE_SELECTOR).toContain('a[href]')
    expect(FOCUSABLE_SELECTOR).toContain('button:not([disabled])')
    expect(FOCUSABLE_SELECTOR).toContain('input:not([disabled]):not([type="hidden"])')
    expect(FOCUSABLE_SELECTOR).toContain('select:not([disabled])')
    expect(FOCUSABLE_SELECTOR).toContain('textarea:not([disabled])')
    expect(FOCUSABLE_SELECTOR).toContain('[tabindex]:not([tabindex="-1"])')
  })
})
