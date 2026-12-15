import { useEffect, useRef, useState } from 'react'
import { t, type Lang } from '../lib/i18n'
import {
  BACKUP_STORAGE_KEY,
  backupFileContents,
  backupFileName,
  type CartLoadResult,
} from '../lib/storage'
import { downloadTextFile } from '../lib/download'
import { DownloadIcon, TrashIcon, WarningIcon, XIcon } from './icons'

/** Raw text longer than this is cut in the preview; the download still has all of it. */
const PREVIEW_LIMIT = 1600

interface StorageNoticeProps {
  lang: Lang
  load: CartLoadResult
  onDismiss: () => void
  onClear: () => void
}

/**
 * The banner a shopper sees when the cart this browser held had to be repaired,
 * or when the original of an earlier repair is still waiting to be cleared.
 * It never claims more than happened: what was skipped, and where the raw text is.
 */
export function StorageNotice({ lang, load, onDismiss, onClear }: StorageNoticeProps) {
  const { issue, backup } = load
  const [open, setOpen] = useState(false)
  const [clearArmed, setClearArmed] = useState(false)
  const [downloadFailed, setDownloadFailed] = useState(false)
  const clearTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (clearTimer.current) window.clearTimeout(clearTimer.current)
    }
  }, [])

  // A backup kept because a restore was about to replace the cart is not a
  // repair, and the banner should not call it one.
  const replacedByImport =
    !issue && backup ? backup.entries.some((entry) => entry.reason === 'replaced_by_import') : false

  const title = issue
    ? issue.recovered
      ? t(lang, 'storage.recovered.title')
      : t(lang, 'storage.lost.title')
    : replacedByImport
      ? t(lang, 'storage.imported.title')
      : t(lang, 'storage.backup.title')

  let body: string
  if (!issue) {
    body = replacedByImport ? t(lang, 'storage.imported.body') : t(lang, 'storage.backup.body')
  } else if (issue.code === 'newer_schema' && !issue.recovered) {
    body = t(lang, 'storage.newer.body')
  } else if (!issue.recovered) {
    body = t(lang, 'storage.lost.body')
  } else if (issue.viaLegacy) {
    body = t(lang, 'storage.recovered.legacy')
  } else if (issue.droppedItems > 0) {
    body = t(lang, 'storage.recovered.dropped', {
      count: issue.droppedItems,
      total: Math.max(issue.totalItems, issue.droppedItems),
    })
  } else {
    body = t(lang, 'storage.recovered.body')
  }

  const newest = backup?.entries[backup.entries.length - 1] ?? null
  const preview =
    newest && newest.raw.length > PREVIEW_LIMIT
      ? `${newest.raw.slice(0, PREVIEW_LIMIT)}…`
      : (newest?.raw ?? '')

  const download = () => {
    if (!backup) return
    try {
      downloadTextFile(backupFileName(), backupFileContents(backup), 'application/json;charset=utf-8')
      setDownloadFailed(false)
    } catch {
      setDownloadFailed(true)
    }
  }

  const handleClear = () => {
    if (!clearArmed) {
      setClearArmed(true)
      clearTimer.current = window.setTimeout(() => setClearArmed(false), 4000)
      return
    }
    if (clearTimer.current) window.clearTimeout(clearTimer.current)
    setClearArmed(false)
    onClear()
  }

  return (
    <div
      className="storage-notice"
      role={issue ? 'alert' : 'status'}
      aria-live="polite"
      aria-labelledby="storage-notice-title"
    >
      <span className="storage-notice-icon" aria-hidden>
        <WarningIcon size={17} />
      </span>
      <div className="storage-notice-body">
        <p className="storage-notice-title" id="storage-notice-title">
          {title}
        </p>
        <p className="storage-notice-text">{body}</p>
        {backup ? (
          <p className="storage-notice-meta">
            {t(lang, 'storage.meta', {
              key: BACKUP_STORAGE_KEY,
              time: formatSavedAt(backup.savedAt, lang),
            })}
          </p>
        ) : (
          <p className="storage-notice-meta">{t(lang, 'storage.notSaved')}</p>
        )}

        <div className="storage-notice-actions">
          {backup ? (
            <>
              <button type="button" className="btn btn-soft btn-sm" onClick={download}>
                <DownloadIcon size={13} /> {t(lang, 'storage.download')}
              </button>
              <button
                type="button"
                className="mini-link"
                aria-expanded={open}
                aria-controls="storage-backup-preview"
                onClick={() => setOpen((value) => !value)}
              >
                {open ? t(lang, 'storage.previewHide') : t(lang, 'storage.preview')}
              </button>
              <button
                type="button"
                className="mini-link danger"
                onClick={handleClear}
                title={t(lang, 'storage.clearHint')}
              >
                <TrashIcon size={12} />{' '}
                {clearArmed ? t(lang, 'storage.clearConfirm') : t(lang, 'storage.clear')}
              </button>
            </>
          ) : null}
          <span className="spacer" />
          <button type="button" className="mini-link" onClick={onDismiss}>
            <XIcon size={12} /> {t(lang, 'storage.dismiss')}
          </button>
        </div>

        {downloadFailed ? (
          <p className="storage-notice-error" role="alert">
            {t(lang, 'storage.downloadFailed')}
          </p>
        ) : null}

        {open && newest ? (
          <div className="storage-backup-preview-wrap">
            <p className="storage-backup-label">
              <span className="mono">{newest.key}</span>
              <span className="dot-sep" aria-hidden>
                ·
              </span>
              <span>{newest.reason}</span>
            </p>
            <pre
              id="storage-backup-preview"
              className="storage-backup-preview"
              tabIndex={0}
              aria-label={t(lang, 'storage.previewAria')}
            >
              {preview}
            </pre>
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** "12 Dec 2026, 16:04" — the moment the original was copied aside. */
function formatSavedAt(iso: string, lang: Lang): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  try {
    return date.toLocaleString(lang === 'ko' ? 'ko-KR' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  } catch {
    return date.toISOString()
  }
}
