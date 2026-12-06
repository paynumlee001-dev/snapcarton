import { describe, expect, it } from 'vitest'
import { imageFromTransferItems, isEditableTarget, type TransferItemLike } from '../src/lib/clipboard'

function item(type: string, file: File | null): TransferItemLike {
  return { type, getAsFile: () => file }
}

function file(type: string, name = 'photo') {
  return new File(['x'], name, { type })
}

describe('imageFromTransferItems', () => {
  it('returns the image a screenshot paste carries', () => {
    const png = file('image/png', 'image.png')
    expect(imageFromTransferItems([item('image/png', png)])).toBe(png)
  })

  it('skips text items and finds the image next to them', () => {
    const jpeg = file('image/jpeg', 'image.jpg')
    const items = [item('text/plain', file('text/plain', 'note.txt')), item('image/jpeg', jpeg)]
    expect(imageFromTransferItems(items)).toBe(jpeg)
  })

  it('accepts an image whose type only lives on the file', () => {
    const webp = file('image/webp', 'image.webp')
    expect(imageFromTransferItems([item('', webp)])).toBe(webp)
  })

  it('falls back to the file name when no MIME type is set', () => {
    const png = file('', 'screenshot.PNG')
    expect(imageFromTransferItems([item('', png)])).toBe(png)
  })

  it('returns an unsupported image type so the decoder can report it', () => {
    const gif = file('image/gif', 'anim.gif')
    expect(imageFromTransferItems([item('image/gif', gif)])).toBe(gif)
  })

  it('ignores text, PDFs and empty payloads', () => {
    expect(imageFromTransferItems([item('text/plain', file('text/plain', 'note.txt'))])).toBeNull()
    expect(imageFromTransferItems([item('application/pdf', file('application/pdf', 'receipt.pdf'))])).toBeNull()
    expect(imageFromTransferItems([item('image/png', null)])).toBeNull()
    expect(imageFromTransferItems([])).toBeNull()
    expect(imageFromTransferItems(null)).toBeNull()
  })
})

describe('isEditableTarget', () => {
  it('protects text fields so a paste stays in them', () => {
    expect(isEditableTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true)
    expect(isEditableTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true)
    expect(isEditableTarget({ tagName: 'input' } as unknown as EventTarget)).toBe(true)
  })

  it('lets a paste on the page replace the scan', () => {
    expect(isEditableTarget({ tagName: 'DIV' } as unknown as EventTarget)).toBe(false)
    expect(isEditableTarget({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false)
    expect(isEditableTarget(null)).toBe(false)
  })

  it('treats contenteditable regions as text fields', () => {
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true)
  })
})
