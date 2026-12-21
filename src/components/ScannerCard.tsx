import { useEffect, useRef, useState, type DragEvent } from 'react'
import { t, type Lang } from '../lib/i18n'
import { imageFromTransferItems, isEditableTarget } from '../lib/clipboard'
import { cartTotals } from '../lib/cart'
import { formatMoney, formatPercent } from '../lib/format'
import type { ScanItem, Currency } from '../lib/parse'
import type { ScanState } from '../lib/scan'
import type { ExportFormat } from '../lib/export'
import { DEMO_SAMPLES, type DemoSample } from '../data/demoSamples'
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  ImageIcon,
  InfoIcon,
  PlusIcon,
  ScanIcon,
  SparkIcon,
  UploadIcon,
  XIcon,
} from './icons'

interface ScannerCardProps {
  lang: Lang
  scan: ScanState
  currency: Currency
  keyReady: boolean
  serverKey: boolean
  added: Record<string, boolean>
  onFile: (file: File) => void
  onPaste: (file: File) => void
  onCopySummary: () => void
  onExport: (format: ExportFormat) => void
  onDemo: (id: DemoSample['id']) => void
  onAnalyze: () => void
  onAdd: (items: ScanItem[]) => void
  onAddOne: (item: ScanItem, key: string) => void
  onOpenSettings: () => void
  onReset: () => void
}

function errorMessageKey(code: string | null) {
  switch (code) {
    case 'missing_key':
      return 'scan.errNoKey' as const
    case 'invalid_key':
      return 'scan.errInvalidKey' as const
    case 'no_items':
      return 'scan.errNoItems' as const
    case 'bad_json':
    case 'parse':
    case 'empty_response':
      return 'scan.errParse' as const
    case 'rate_limited':
    case 'rate_limit':
      return 'scan.errRate' as const
    case 'image_too_large':
      return 'scan.errTooLarge' as const
    case 'missing_image':
    case 'unsupported':
      return 'scan.errUnsupported' as const
    case 'network':
    case 'timeout':
    case 'bad_response':
    case 'scan_failed':
      return 'scan.errNetwork' as const
    default:
      return 'scan.errGeneric' as const
  }
}

export function ScannerCard(props: ScannerCardProps) {
  const { lang, scan, currency, keyReady, serverKey, added, onFile, onPaste, onCopySummary, onExport, onDemo, onAnalyze, onAdd, onAddOne, onOpenSettings, onReset } = props
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  // Ctrl/⌘+V on the page (a copied screenshot) starts a scan, but a paste into
  // a text field — the API-key box, a cart item name — is left alone.
  const pasteRef = useRef(onPaste)
  pasteRef.current = onPaste
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (isEditableTarget(event.target)) return
      const file = imageFromTransferItems(event.clipboardData?.items)
      if (!file) return
      event.preventDefault()
      pasteRef.current(file)
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [])

  const analyzing = scan.status === 'analyzing'
  const result = scan.result
  const totals = result ? cartTotals(result.items, result.currency) : null
  const allAdded = result !== null && result.items.every((_, index) => added[String(index)] === true)

  // A screen reader hears when a photo is ready, while it is being read, and
  // when the items are back. Errors go through the alert box below instead.
  const announcement =
    scan.status === 'analyzing'
      ? t(lang, 'scan.analyzing')
      : scan.status === 'done' && result && totals
        ? t(lang, 'scan.announceDone', {
            count: totals.rows,
            total: formatMoney(totals.paid, result.currency),
          })
        : scan.status === 'ready'
          ? t(lang, 'scan.announceReady')
          : ''

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file) onFile(file)
  }

  return (
    <section className="card" id="scanner" aria-labelledby="scanner-title">
      <div className="card-head">
        <span className="step-badge" aria-hidden>
          1
        </span>
        <div>
          <h2 id="scanner-title">{t(lang, 'scan.title')}</h2>
          <p className="card-sub">{t(lang, 'scan.sub')}</p>
        </div>
        <div className="spacer" />
        {scan.simulated ? <span className="badge badge-sim">{t(lang, 'scan.simulated')}</span> : null}
        {result && !scan.simulated ? (
          <span className="badge badge-new" title={scan.endpoint ?? undefined}>
            <SparkIcon size={11} /> {scan.model ?? 'Grok'}
          </span>
        ) : null}
      </div>

      <div className="card-body">
        <div className="sr-only" role="status" aria-live="polite">
          {announcement}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onFile(file)
            event.target.value = ''
          }}
          tabIndex={-1}
          aria-hidden
        />

        {!scan.image ? (
          <div
            className={`dropzone${dragging ? ' is-drag' : ''}`}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <div className="dropzone-inner">
              <span className="dropzone-icon">
                <UploadIcon size={22} />
              </span>
              <div className="dropzone-title">{t(lang, 'scan.dropTitle')}</div>
              <p className="dropzone-hint">{t(lang, 'scan.dropHint')}</p>
              <button type="button" className="btn btn-ghost" onClick={() => inputRef.current?.click()}>
                <ImageIcon size={16} />
                {t(lang, 'scan.choose')}
              </button>
              <p className="dropzone-paste">{t(lang, 'scan.pasteHint')}</p>
            </div>
          </div>
        ) : (
          <div className={`preview${result ? ' is-compact' : ''}`}>
            <img className="preview-img" src={scan.image} alt={scan.fileName ?? 'scan preview'} />
            <div className="preview-bar">
              <span className="preview-name">{scan.fileName}</span>
              <span className="spacer" />
              <button type="button" className="mini-link" onClick={() => inputRef.current?.click()}>
                {t(lang, 'scan.replace')}
              </button>
              <button type="button" className="mini-link danger" onClick={onReset} aria-label={t(lang, 'scan.remove')}>
                <XIcon size={13} />
              </button>
            </div>
          </div>
        )}

        {!result ? (
          <div className="samples">
            <div className="samples-label">{t(lang, 'scan.samples')}</div>
            <div className="sample-row">
              {DEMO_SAMPLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  className="sample-btn"
                  onClick={() => onDemo(sample.id)}
                  disabled={analyzing}
                >
                  <img src={sample.image} alt="" aria-hidden />
                  <span>{t(lang, `scan.sample.${sample.id}` as 'scan.sample.receipt')}</span>
                </button>
              ))}
            </div>
            <p className="demo-note">
              <InfoIcon size={13} />
              <span>{t(lang, 'scan.demoNote')}</span>
            </p>
          </div>
        ) : null}

        {scan.image && !result ? (
          <div className="scan-actions">
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={onAnalyze}
              disabled={analyzing || !keyReady || Boolean(result) || scan.demoId !== null}
            >
              {analyzing ? (
                <>
                  <span className="spinner" aria-hidden />
                  {t(lang, 'scan.analyzing')}
                </>
              ) : (
                <>
                  <ScanIcon size={17} />
                  {t(lang, 'scan.analyze')}
                </>
              )}
            </button>
          </div>
        ) : null}

        {scan.image && !result ? (
          <p className="key-hint">
            <InfoIcon size={13} />
            {t(lang, 'scan.currencyHint', { currency })}
          </p>
        ) : null}

        {scan.image && !keyReady && !result ? (
          <p className="key-hint">
            <SparkIcon size={13} />
            {t(lang, 'scan.keyMissing')}
            <button type="button" onClick={onOpenSettings}>
              {t(lang, 'scan.addKey')}
            </button>
          </p>
        ) : null}

        {scan.image && keyReady && serverKey && !result ? (
          <p className="key-hint">
            <CheckIcon size={13} />
            {t(lang, 'scan.serverKey')}
          </p>
        ) : null}

        {scan.status === 'error' ? (
          <div className="alertbox" role="alert">
            <b>{t(lang, errorMessageKey(scan.errorCode))}</b>
            {scan.errorCode === 'missing_key' || scan.errorCode === 'invalid_key' ? (
              <>
                {' '}
                <button type="button" className="mini-link" onClick={onOpenSettings} style={{ color: 'inherit' }}>
                  → {t(lang, 'scan.addKey')}
                </button>
              </>
            ) : null}
            {scan.errorDetail ? (
              <div style={{ marginTop: 4, opacity: 0.8, fontSize: 11.5 }}>{scan.errorDetail}</div>
            ) : null}
          </div>
        ) : null}

        {result && totals ? (
          <div className="results">
            <div className="results-head">
              <h3>{t(lang, 'scan.results')}</h3>
              <span className="muted">
                {t(lang, 'scan.summary', {
                  count: String(totals.rows),
                  total: formatMoney(totals.paid, result.currency),
                })}
              </span>
            </div>

            <ul className="result-list">
              {result.items.map((item, index) => {
                const key = String(index)
                const isAdded = added[key] === true
                return (
                  <li className="result-row" key={key}>
                    <div>
                      <div className="result-name">{item.name}</div>
                      <div className="result-meta">
                        {item.unit ? <span>{item.unit}</span> : null}
                        <span>
                          {item.qty > 1 ? `${item.qty} × ` : ''}
                          {formatMoney(item.price, result.currency)}
                        </span>
                        {item.discountPercent > 0 ? (
                          <span className="badge badge-save">−{formatPercent(item.discountPercent)}</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="result-price">
                      <div className="now">{formatMoney(item.price * item.qty, result.currency)}</div>
                      {item.discountPercent > 0 ? (
                        <div className="was">{formatMoney(item.listPrice * item.qty, result.currency)}</div>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className={`add-btn${isAdded ? ' is-added' : ''}`}
                      onClick={() => onAddOne(item, key)}
                      disabled={isAdded}
                      aria-label={`${isAdded ? t(lang, 'scan.added') : t(lang, 'scan.add')} ${item.name}`}
                      title={isAdded ? t(lang, 'scan.added') : t(lang, 'scan.add')}
                    >
                      {isAdded ? <CheckIcon size={14} /> : <PlusIcon size={14} />}
                    </button>
                  </li>
                )
              })}
            </ul>

            <div className="results-foot">
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => onAdd(result.items)}
                disabled={allAdded}
              >
                {allAdded ? <CheckIcon size={13} /> : <PlusIcon size={13} />}
                {allAdded ? t(lang, 'scan.addAllDone') : t(lang, 'scan.addAll')}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onCopySummary}>
                <CopyIcon size={13} />
                {t(lang, 'scan.copy')}
              </button>
              <span className="export-group" role="group" aria-label={t(lang, 'export.label')}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onExport('csv')}
                  aria-label={t(lang, 'export.csvAria')}
                  title={t(lang, 'export.csvAria')}
                >
                  <DownloadIcon size={13} /> CSV
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onExport('json')}
                  aria-label={t(lang, 'export.jsonAria')}
                  title={t(lang, 'export.jsonAria')}
                >
                  <DownloadIcon size={13} /> JSON
                </button>
              </span>
              <span className="muted">{t(lang, 'scan.oneMore')}</span>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
