/**
 * Keyboard focus helpers for dialogs and confirm panels. The tab-wrapping rule
 * is a plain function so it can be tested without a DOM; the DOM helpers only
 * read what the browser already knows about focusable elements.
 */

/** Elements a dialog lets the keyboard reach, in document order. */
export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * Where focus should go when Tab (or Shift+Tab) is pressed inside a ring of
 * `count` focusable elements. Returns null when the browser's own next step
 * stays inside the ring and needs no help.
 */
export function nextTrapIndex(current: number, count: number, shiftKey: boolean): number | null {
  if (count <= 0) return null
  if (current < 0 || current >= count) return shiftKey ? count - 1 : 0
  if (shiftKey) return current === 0 ? count - 1 : null
  return current === count - 1 ? 0 : null
}

/** True when an element is actually rendered, not hidden from the keyboard. */
export function isFocusableElement(element: HTMLElement): boolean {
  if (element.hidden) return false
  return !element.closest('[hidden], [aria-hidden="true"], [inert]')
}

/** The focusable elements inside a container, in tab order. */
export function focusableWithin(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isFocusableElement)
}

/**
 * Keeps Tab and Shift+Tab inside `container`. Returns true when it moved focus
 * itself (so the caller should prevent the browser's default move).
 */
export function handleTabTrap(container: HTMLElement, active: Element | null, shiftKey: boolean): boolean {
  const items = focusableWithin(container)
  const index = active ? items.indexOf(active as HTMLElement) : -1
  const next = nextTrapIndex(index, items.length, shiftKey)
  if (next === null) return false
  items[next]?.focus()
  return true
}
