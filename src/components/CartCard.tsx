import { useEffect, useRef, useState } from 'react'
import { t, type Lang, type MessageKey } from '../lib/i18n'
import {
  MAX_QTY,
  TARGET_PRESETS,
  cartTotals,
  displayCart,
  parseManualItem,
  previewManualPrice,
  targetProgress,
  type CartState,
  type ManualItemError,
} from '../lib/cart'
import { formatApproxMoney, formatMoney, formatMoneyShort, formatPercent, moneyInputValue } from '../lib/format'
import { toNumber, type Currency, type ScanItem } from '../lib/parse'
import { BASE_CURRENCY, MAX_KRW_PER_USD, MIN_KRW_PER_USD } from '../lib/currency'
import type { ExportFormat } from '../lib/export'
import { CartImportError, importCartJson, type CartImportErrorCode, type ImportedCart } from '../lib/import'
import { CheckIcon, DownloadIcon, MinusIcon, PencilIcon, PlusIcon, TrashIcon, UploadIcon } from './icons'

/** Each import failure as the sentence the shopper reads under the cart. */
const IMPORT_ERROR_KEYS: Record<CartImportErrorCode, MessageKey> = {
  empty: 'import.errEmpty',
  bad_json: 'import.errJson',
  not_a_cart: 'import.errShape',
  no_items: 'import.errNoItems',
  newer_version: 'import.errVersion',
  backup_unreadable: 'import.errBackup',
}

/** What the hand-entry form says when a field cannot be used. */
const MANUAL_ERROR_KEYS: Record<ManualItemError, MessageKey> = {
  name: 'cart.manual.errName',
  price: 'cart.manual.errPrice',
  percent: 'cart.manual.errPercent',
  qty: 'cart.manual.errQty',
}

interface CartCardProps {
  lang: Lang
  cart: CartState
  onCurrency: (currency: Currency) => void
  onTarget: (value: number) => void
  onRate: (rate: number) => void
  onQty: (id: string, qty: number) => void
  onRemove: (id: string) => void
  onUpdate: (id: string, patch: Partial<ScanItem>) => void
  onAddManual: (item: ScanItem) => void
  onExport: (format: ExportFormat) => void
  onImport: (cart: CartState) => void
  onClear: () => void
}

interface EditDraft {
  name: string
  list: string
  pct: string
  qty: string
}

export function CartCard(props: CartCardProps) {
  const { lang, cart, onCurrency, onTarget, onRate, onQty, onRemove, onUpdate, onAddManual, onExport, onImport, onClear } = props
  const currency = cart.currency
  const symbol = currency === 'KRW' ? '₩' : '$'

  // The cart stores won amounts; this is the same cart as it should be shown.
  const shown = displayCart(cart)
  const items = shown.items
  const target = shown.target
  const converted = shown.converted

  const [targetDraft, setTargetDraft] = useState(() => stringifyAmount(shown.target, currency))
  const [rateDraft, setRateDraft] = useState(() => String(Math.round(shown.rate)))
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<EditDraft>({ name: '', list: '', pct: '', qty: '1' })
  const [manual, setManual] = useState({ name: '', price: '', pct: '', qty: '' })
  const [manualError, setManualError] = useState<ManualItemError | null>(null)
  const [clearArmed, setClearArmed] = useState(false)
  const clearTimer = useRef<number | null>(null)
  // A file that was read and understood waits here until the shopper confirms
  // it: replacing a cart is not something a stray file pick should do.
  const [pendingImport, setPendingImport] = useState<ImportedCart | null>(null)
  const [importError, setImportError] = useState<MessageKey | null>(null)
  const importInput = useRef<HTMLInputElement | null>(null)
  const importConfirm = useRef<HTMLDivElement | null>(null)
  const importButton = useRef<HTMLButtonElement | null>(null)

  // A confirmation that just appeared takes focus so keyboard and screen
  // reader users land on it instead of staying on the file button.
  useEffect(() => {
    if (pendingImport) importConfirm.current?.focus()
  }, [pendingImport])

  useEffect(() => {
    setTargetDraft(stringifyAmount(target, currency))
  }, [target, currency])

  useEffect(() => {
    setRateDraft(String(Math.round(shown.rate)))
  }, [shown.rate])

  useEffect(() => {
    return () => {
      if (clearTimer.current) window.clearTimeout(clearTimer.current)
    }
  }, [])

  const totals = cartTotals(items, currency)
  const wonTotals = cartTotals(cart.items, BASE_CURRENCY)
  const progress = targetProgress(totals.paid, target)

  /** Money on screen; "≈" when the figure came from the reference rate. */
  const money = (value: number, approximate: boolean = converted) =>
    formatApproxMoney(value, currency, approximate)

  // The same progress sentence for assistive tech, which cannot see the bar.
  const progressText = !progress.active
    ? t(lang, 'cart.idle')
    : progress.reached
      ? progress.over > 0
        ? `${t(lang, 'cart.reached')} · ${t(lang, 'cart.over', { amount: money(progress.over) })}`
        : t(lang, 'cart.reached')
      : t(lang, 'cart.remaining', { amount: money(progress.remaining) })

  const commitTarget = () => {
    const parsed = toNumber(targetDraft)
    if (parsed !== null && parsed >= 0) onTarget(parsed)
    else setTargetDraft(stringifyAmount(target, currency))
  }

  const commitRate = () => {
    const parsed = toNumber(rateDraft)
    if (parsed !== null && parsed >= MIN_KRW_PER_USD && parsed <= MAX_KRW_PER_USD) onRate(parsed)
    else setRateDraft(String(Math.round(shown.rate)))
  }

  const startEdit = (id: string) => {
    const item = items.find((entry) => entry.id === id)
    if (!item) return
    setEditingId(id)
    setDraft({
      name: item.name,
      list: moneyInputValue(item.listPrice, currency),
      pct: item.discountPercent ? String(Math.round(item.discountPercent)) : '0',
      qty: String(item.qty),
    })
  }

  const saveEdit = (id: string) => {
    const item = items.find((entry) => entry.id === id)
    if (!item) return
    const list = toNumber(draft.list)
    const pct = toNumber(draft.pct)
    const qty = toNumber(draft.qty)
    const patch: Partial<ScanItem> = {}
    const name = draft.name.replace(/\s+/g, ' ').trim()
    if (name && name !== item.name) patch.name = name
    // Only a changed regular price or rate re-derives the paid price; an
    // untouched row keeps the amount the receipt actually printed.
    if (list !== null && list > 0 && Math.abs(list - item.listPrice) > 0.001) patch.listPrice = list
    if (pct !== null && Math.abs(pct - item.discountPercent) > 0.001) patch.discountPercent = pct
    if (qty !== null && qty > 0 && Math.round(qty) !== item.qty) patch.qty = qty
    onUpdate(id, patch)
    setEditingId(null)
  }

  const addManual = () => {
    const parsed = parseManualItem(manual, currency)
    if (!parsed.ok) {
      setManualError(parsed.error)
      return
    }
    onAddManual(parsed.item)
    setManualError(null)
    // The discount usually carries over to the next line; quantity goes back
    // to its empty (one) default so the next item is not doubled by accident.
    setManual({ name: '', price: '', pct: manual.pct, qty: '' })
  }

  const changeManual = (patch: Partial<typeof manual>) => {
    setManual((prev) => ({ ...prev, ...patch }))
    if (manualError) setManualError(null)
  }

  const manualPreview = previewManualPrice(manual.price, manual.pct, currency)
  const parsedQty = toNumber(manual.qty)
  const previewQty = parsedQty !== null && parsedQty >= 1 ? Math.min(MAX_QTY, Math.round(parsedQty)) : null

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

  const openImport = () => {
    setImportError(null)
    importInput.current?.click()
  }

  /** Reads the chosen file and asks before anything is replaced. */
  const readImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // Cleared so picking the same file again still fires a change event.
    event.target.value = ''
    if (!file) return
    setImportError(null)
    try {
      const imported = importCartJson(await file.text(), { fallbackCurrency: currency })
      setPendingImport(imported)
    } catch (error) {
      setPendingImport(null)
      setImportError(
        error instanceof CartImportError ? IMPORT_ERROR_KEYS[error.code] : 'import.errRead',
      )
    }
  }

  const cancelImport = () => {
    setPendingImport(null)
    setImportError(null)
    importButton.current?.focus()
  }

  const applyImport = () => {
    if (!pendingImport) return
    const next = pendingImport.cart
    setPendingImport(null)
    setImportError(null)
    onImport(next)
    importButton.current?.focus()
  }

  return (
    <section className="card" aria-labelledby="cart-title">
      <div className="card-head">
        <span className="step-badge" aria-hidden>
          2
        </span>
        <div>
          <h2 id="cart-title">{t(lang, 'cart.title')}</h2>
          <p className="card-sub">{t(lang, 'cart.sub')}</p>
        </div>
        <div className="spacer" />
        <div className="currency-toggle" role="group" aria-label={t(lang, 'cart.currencyGroup')}>
          <button type="button" aria-pressed={currency === 'KRW'} onClick={() => onCurrency('KRW')}>
            ₩ KRW
          </button>
          <button type="button" aria-pressed={currency === 'USD'} onClick={() => onCurrency('USD')}>
            $ USD
          </button>
        </div>
      </div>

      <div className="card-body">
        <div className="target-block">
          <div className="target-row">
            <div>
              <div className="field-label">{t(lang, 'cart.target')}</div>
              <div className="target-input-wrap">
                <span className="sym">{symbol}</span>
                <input
                  className="target-input"
                  value={targetDraft}
                  inputMode="decimal"
                  aria-label={t(lang, 'cart.target')}
                  onChange={(event) => setTargetDraft(event.target.value)}
                  onBlur={commitTarget}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.currentTarget.blur()
                    }
                  }}
                />
              </div>
            </div>
          </div>

          <div className="chips">
            {TARGET_PRESETS[currency].map((preset) => (
              <button
                key={preset}
                type="button"
                className="chip"
                aria-pressed={Math.abs(target - preset) < (currency === 'KRW' ? 1 : 0.01)}
                onClick={() => onTarget(preset)}
              >
                {formatMoneyShort(preset, currency)}
              </button>
            ))}
          </div>
        </div>

        <div className="progress">
          <div
            className="progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.percent}
            aria-valuetext={progressText}
            aria-label={t(lang, 'cart.target')}
          >
            <div
              className={`progress-fill${progress.over > 0 ? ' is-over' : ''}${progress.reached && progress.over === 0 ? ' is-full' : ''}`}
              style={{ width: `${progress.active ? Math.max(progress.percent, progress.percent > 0 ? 2 : 0) : 0}%` }}
            />
          </div>
          <div className="progress-meta">
            <span>
              {!progress.active
                ? t(lang, 'cart.idle')
                : progress.reached
                  ? t(lang, 'cart.reached')
                  : t(lang, 'cart.remaining', { amount: money(progress.remaining) })}
            </span>
            <span className={`pct${progress.over > 0 ? ' is-over' : ''}`}>{formatPercent(progress.percent)}</span>
          </div>
          {progress.active && progress.reached && progress.over > 0 ? (
            <p className="progress-note is-done">
              <CheckIcon size={13} />
              <span>{t(lang, 'cart.over', { amount: money(progress.over) })}</span>
            </p>
          ) : null}
        </div>

        <div className="totals">
          <div className="total-main">
            <div className="label">{t(lang, 'cart.total')}</div>
            <div className="value">{money(totals.paid)}</div>
            {currency !== BASE_CURRENCY ? (
              <div className="base-note">
                {t(lang, 'cart.base', { amount: formatMoney(wonTotals.paid, BASE_CURRENCY) })}
              </div>
            ) : null}
          </div>
          <div className="total-side">
            {totals.savings > 0 ? (
              <div className="saved">{t(lang, 'cart.saved', { amount: money(totals.savings) })}</div>
            ) : null}
            <div>{t(lang, 'cart.regular', { amount: money(totals.list) })}</div>
            <div>{t(lang, 'cart.rows', { rows: totals.rows, units: totals.units })}</div>
          </div>
        </div>

        {converted ? (
          <div className="rate-note">
            <span className="rate-mark" aria-hidden>
              ≈
            </span>
            <label className="rate-label" htmlFor="rate-input">
              {t(lang, 'cart.rate.label')}
            </label>
            <span className="rate-pair">$1 = ₩</span>
            <input
              id="rate-input"
              className="rate-input"
              inputMode="numeric"
              value={rateDraft}
              aria-label={t(lang, 'cart.rate.aria')}
              onChange={(event) => setRateDraft(event.target.value)}
              onBlur={commitRate}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
            />
            <span className="rate-caution">{t(lang, 'cart.rate.note')}</span>
          </div>
        ) : null}

        {cart.items.length === 0 ? (
          <div className="empty">
            <span className="empty-icon">
              <PlusIcon size={18} />
            </span>
            <b>{t(lang, 'cart.empty.title')}</b>
            <span>{t(lang, 'cart.empty.hint')}</span>
          </div>
        ) : (
          <ul className="cart-items">
            {items.map((item) => {
              const isEditing = editingId === item.id
              const rowApprox = currency !== BASE_CURRENCY || item.approx === true
              return (
                <li className="cart-item" key={item.id}>
                  <div>
                    <div className="item-name">{item.name}</div>
                    <div className="item-meta">
                      {item.unit ? <span>{item.unit}</span> : null}
                      <span>
                        {item.qty > 1 ? `${item.qty} × ` : ''}
                        {money(item.price, rowApprox)}
                      </span>
                      {item.discountPercent > 0 ? (
                        <span className="badge badge-save">−{formatPercent(item.discountPercent)}</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="item-line">
                    {money(item.price * item.qty, rowApprox)}
                    {item.discountPercent > 0 ? (
                      <small>{money(item.listPrice * item.qty, rowApprox)}</small>
                    ) : null}
                  </div>

                  <div className="item-controls">
                    <div className="qty">
                      <button
                        type="button"
                        onClick={() => onQty(item.id, item.qty - 1)}
                        aria-label={t(lang, 'cart.qtyDecAria', { name: item.name })}
                      >
                        <MinusIcon size={13} />
                      </button>
                      <span>{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => onQty(item.id, item.qty + 1)}
                        aria-label={t(lang, 'cart.qtyIncAria', { name: item.name })}
                      >
                        <PlusIcon size={13} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="mini-link"
                      onClick={() => startEdit(item.id)}
                      aria-label={t(lang, 'cart.editAria', { name: item.name })}
                    >
                      <PencilIcon size={12} /> {t(lang, 'cart.edit')}
                    </button>
                    <button
                      type="button"
                      className="mini-link danger"
                      onClick={() => onRemove(item.id)}
                      aria-label={t(lang, 'cart.deleteAria', { name: item.name })}
                    >
                      <TrashIcon size={12} /> {t(lang, 'cart.delete')}
                    </button>
                  </div>

                  {isEditing ? (
                    <div
                      className="edit-row"
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          event.preventDefault()
                          setEditingId(null)
                        } else if (
                          event.key === 'Enter' &&
                          (event.target as HTMLElement).tagName === 'INPUT'
                        ) {
                          event.preventDefault()
                          saveEdit(item.id)
                        }
                      }}
                    >
                      <div className="field">
                        <label htmlFor={`name-${item.id}`}>{t(lang, 'cart.field.name')}</label>
                        <input
                          id={`name-${item.id}`}
                          autoFocus
                          value={draft.name}
                          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`list-${item.id}`}>{t(lang, 'cart.field.list')}</label>
                        <input
                          id={`list-${item.id}`}
                          inputMode="decimal"
                          value={draft.list}
                          onChange={(event) => setDraft({ ...draft, list: event.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`pct-${item.id}`}>{t(lang, 'cart.field.percent')}</label>
                        <input
                          id={`pct-${item.id}`}
                          inputMode="numeric"
                          value={draft.pct}
                          onChange={(event) => setDraft({ ...draft, pct: event.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`qty-${item.id}`}>{t(lang, 'cart.field.qty')}</label>
                        <input
                          id={`qty-${item.id}`}
                          inputMode="numeric"
                          value={draft.qty}
                          onChange={(event) => setDraft({ ...draft, qty: event.target.value })}
                        />
                      </div>
                      <div className="edit-actions">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)}>
                          {t(lang, 'cart.cancel')}
                        </button>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => saveEdit(item.id)}>
                          {t(lang, 'cart.save')}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}

        <div className="manual-add">
          <div className="manual-form">
            <input
              className="manual-name"
              value={manual.name}
              placeholder={t(lang, 'cart.manual.name')}
              aria-label={t(lang, 'cart.manual.name')}
              aria-invalid={manualError === 'name'}
              aria-describedby={manualError ? 'manual-add-error' : undefined}
              onChange={(event) => changeManual({ name: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') addManual()
              }}
            />
            <input
              value={manual.price}
              inputMode="decimal"
              placeholder={`${symbol} ${t(lang, 'cart.manual.price')}`}
              aria-label={t(lang, 'cart.manual.price')}
              aria-invalid={manualError === 'price'}
              aria-describedby={manualError ? 'manual-add-error' : undefined}
              onChange={(event) => changeManual({ price: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') addManual()
              }}
            />
            <input
              value={manual.pct}
              inputMode="numeric"
              placeholder={t(lang, 'cart.field.percent')}
              aria-label={t(lang, 'cart.field.percent')}
              aria-invalid={manualError === 'percent'}
              aria-describedby={manualError ? 'manual-add-error' : undefined}
              onChange={(event) => changeManual({ pct: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') addManual()
              }}
            />
            <input
              value={manual.qty}
              inputMode="numeric"
              placeholder={t(lang, 'cart.field.qty')}
              aria-label={t(lang, 'cart.field.qty')}
              aria-invalid={manualError === 'qty'}
              aria-describedby={manualError ? 'manual-add-error' : undefined}
              onChange={(event) => changeManual({ qty: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') addManual()
              }}
            />
            <button type="button" className="btn btn-soft" onClick={addManual}>
              <PlusIcon size={14} />
              {t(lang, 'cart.manual.add')}
            </button>
          </div>
          {manualError ? (
            <p className="manual-error" id="manual-add-error" role="alert">
              {t(lang, MANUAL_ERROR_KEYS[manualError])}
            </p>
          ) : manualPreview ? (
            <p className="manual-preview" aria-live="polite">
              {manualPreview.discountPercent > 0
                ? t(lang, 'cart.manual.preview', {
                    list: formatMoney(manualPreview.listPrice, currency),
                    pct: formatPercent(manualPreview.discountPercent),
                    paid: formatMoney(manualPreview.price, currency),
                  })
                : t(lang, 'cart.manual.previewPlain', { paid: formatMoney(manualPreview.price, currency) })}
              {previewQty !== null && previewQty > 1
                ? ` · ${t(lang, 'cart.manual.previewQty', {
                    qty: previewQty,
                    paid: formatMoney(manualPreview.price, currency),
                    total: formatMoney(manualPreview.price * previewQty, currency),
                  })}`
                : null}
            </p>
          ) : null}
        </div>

        {pendingImport ? (
          <div
            className="import-confirm"
            ref={importConfirm}
            role="dialog"
            aria-labelledby="import-confirm-title"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                cancelImport()
              }
            }}
          >
            <p className="import-confirm-title" id="import-confirm-title">
              {t(lang, 'import.confirmTitle', { count: pendingImport.itemCount })}
            </p>
            <p className="import-confirm-text">
              {cart.items.length > 0
                ? t(lang, 'import.confirmReplace', { current: cart.items.length })
                : t(lang, 'import.confirmEmpty')}
            </p>
            {pendingImport.droppedItems > 0 ? (
              <p className="import-confirm-note">
                {t(lang, 'import.skipped', { count: pendingImport.droppedItems })}
              </p>
            ) : null}
            <div className="import-confirm-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={cancelImport}>
                {t(lang, 'import.cancel')}
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={applyImport}>
                {t(lang, 'import.apply')}
              </button>
            </div>
          </div>
        ) : null}

        {importError ? (
          <p className="import-error" role="alert">
            {t(lang, importError)}
          </p>
        ) : null}

        <div className="cart-foot">
          <button type="button" className="mini-link danger" onClick={handleClear} disabled={cart.items.length === 0}>
            <TrashIcon size={12} /> {clearArmed ? t(lang, 'cart.clearConfirm') : t(lang, 'cart.clear')}
          </button>
          <span className="sr-only" role="status" aria-live="polite">
            {clearArmed ? t(lang, 'cart.clearConfirm') : ''}
          </span>
          <span className="export-group" role="group" aria-label={t(lang, 'import.group')}>
            <button
              ref={importButton}
              type="button"
              className="mini-link"
              onClick={openImport}
              aria-label={t(lang, 'import.aria')}
              title={t(lang, 'import.aria')}
            >
              <UploadIcon size={12} /> {t(lang, 'import.button')}
            </button>
            <input
              ref={importInput}
              type="file"
              accept="application/json,.json"
              hidden
              tabIndex={-1}
              aria-hidden
              onChange={(event) => void readImport(event)}
            />
          </span>
          <span className="export-group" role="group" aria-label={t(lang, 'export.label')}>
            <button
              type="button"
              className="mini-link"
              onClick={() => onExport('csv')}
              disabled={cart.items.length === 0}
              aria-label={t(lang, 'export.csvAria')}
              title={t(lang, 'export.csvAria')}
            >
              <DownloadIcon size={12} /> CSV
            </button>
            <button
              type="button"
              className="mini-link"
              onClick={() => onExport('json')}
              disabled={cart.items.length === 0}
              aria-label={t(lang, 'export.jsonAria')}
              title={t(lang, 'export.jsonAria')}
            >
              <DownloadIcon size={12} /> JSON
            </button>
          </span>
          <span className="muted">localStorage</span>
        </div>
      </div>
    </section>
  )
}

/** A target as it belongs in the input: whole won, up to two decimals for USD. */
function stringifyAmount(value: number, currency: Currency): string {
  if (!Number.isFinite(value)) return '0'
  return currency === 'KRW' ? String(Math.round(value)) : String(Math.round(value * 100) / 100)
}
