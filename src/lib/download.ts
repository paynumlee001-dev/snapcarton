/**
 * Turning a string into a file the shopper's browser saves.
 *
 * The DOM work lives behind a small injectable scope so the behaviour that
 * matters — the blob's MIME type, the download name, the click, and releasing
 * the object URL even when the click fails — is unit-tested without a browser.
 */

export interface DownloadScope {
  document: Pick<Document, 'createElement' | 'body'>
  url: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>
}

function browserScope(): DownloadScope {
  return { document: document, url: URL }
}

/**
 * Saves `content` as `filename` with `mimeType`. The object URL is revoked and
 * the anchor removed in `finally`, so a blocked click cannot leak the blob.
 */
export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
  scope?: DownloadScope,
): void {
  const env = scope ?? browserScope()
  const blob = new Blob([content], { type: mimeType })
  const href = env.url.createObjectURL(blob)
  const anchor = env.document.createElement('a')
  anchor.href = href
  anchor.download = filename
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  env.document.body.appendChild(anchor)
  try {
    anchor.click()
  } finally {
    anchor.remove()
    env.url.revokeObjectURL(href)
  }
}
