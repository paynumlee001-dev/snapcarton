/**
 * Clipboard and drag helpers.
 *
 * A screenshot copied to the clipboard arrives as a File, but each browser
 * exposes it slightly differently: some set the MIME type on the clipboard item,
 * some only on the file itself, and a few leave both empty and rely on the
 * filename. These helpers keep that guesswork out of the React component and
 * under unit test.
 */

/** The part of ClipboardItem/DataTransferItem this module needs. */
export interface TransferItemLike {
  type: string
  getAsFile(): File | null
}

const IMAGE_NAME = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i

function looksLikeImage(file: File, itemType: string): boolean {
  const type = (file.type || itemType || '').toLowerCase()
  if (type) return type.startsWith('image/')
  return IMAGE_NAME.test(file.name ?? '')
}

/**
 * Returns the first image in a paste or drop payload, or null when the payload
 * carries no image (plain text, a URL, a PDF…). Unsupported image types are
 * still returned: `prepareImage` rejects them with a readable error.
 */
export function imageFromTransferItems(
  items: ArrayLike<TransferItemLike> | null | undefined,
): File | null {
  if (!items) return null
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]
    if (!item || typeof item.getAsFile !== 'function') continue
    const file = item.getAsFile()
    if (!file) continue
    if (looksLikeImage(file, item.type)) return file
  }
  return null
}

/**
 * True when a paste should stay with the field the user is typing in, so that
 * Ctrl+V inside the API-key box or a cart item name does not replace the scan.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false
  const element = target as HTMLElement
  if (typeof element.tagName !== 'string') return false
  const tag = element.tagName.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  return element.isContentEditable === true
}
