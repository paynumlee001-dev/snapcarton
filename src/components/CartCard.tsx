import { useEffect, useRef, useState } from 'react'
import { t, type Lang } from '../lib/i18n'
import {
  TARGET_PRESETS,
  cartTotals,
  targetProgress,
  type CartState,
} from '../lib/cart'
import { formatMoney, formatMoneyShort, formatPercent, moneyInputValue } from '../lib/format'
import { priceAfterDiscount, toNumber, type Currency, type ScanItem } from '../lib/parse'
import type { ExportFormat } from '../lib/export'
import { CheckIcon, DownloadIcon, MinusIcon, PencilIcon, PlusIcon, TrashIcon } from './icons'

interface CartCardProps {
  lang: Lang
  cart: CartState
  onCurrency: (currency: Currency) => void
  onTarget: (value: number) => void
  onQty: (id: string, qty: number) => void
  onRemove: (id: string) => void
  onUpdate: (id: string, patch: Partial<ScanItem>) => void
  onAddManual: (item: ScanItem) => void
  onExport: (format: ExportFormat) => void
  onClear: () => void
}

interface EditDraft {
  name: string
  list: string
  pct: string
  qty: string
}

export function CartCard(props: CartCardProps) {
  const { lang, cart, onCurrency, onTarget, onQty, onRemove, onUpdate, onAddManual, onExport, onClear } = props
  const currency = cart.currency
  const symbol = currency === 'KRW' ? '₩' : '$'

  const [targetDraft, setTargetDraft] = useState(() => String(cart.target))
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<EditDraft>({ name: '', list: '', pct: '', qty: '1' })
  const [manual, setManual] = useState({ name: '', price: '', pct: '' })
  const [clearArmed, setClearArmed] = useState(false)
  const clearTimer = useRef<number | null>(null)

  useEffect(() => {
    setTargetDraft(currency === 'KRW' ? String(Math.round(cart.target)) : String(cart.target))
  }, [cart.target, currency])

  useEffect(() => {
    return () => {
      if (clearTimer.current) window.clearTimeout(clearTimer.current)
    }
  }, [])

  const totals = cartTotals(cart.items, currency)
  const progress = targetProgress(totals.paid, cart.target)

  const commitTarget = () => {
    const parsed = toNumber(targetDraft)
    if (parsed !== null && parsed >= 0) onTarget(parsed)
    else setTargetDraft(String(cart.target))
  }

  const startEdit = (id: string) => {
    const item = cart.items.find((entry) => entry.id === id)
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
    const item = cart.items.find((entry) => entry.id === id)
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
    const name = manual.name.trim()
    const price = toNumber(manual.price)
    if (!name || price === null || price <= 0) return
    const pct = Math.min(100, Math.max(0, toNumber(manual.pct) ?? 0))
    onAddManual({
      name: name.slice(0, 120),
      qty: 1,
      unit: null,
      listPrice: price,
      discountPercent: pct,
      price: pct > 0 ? priceAfterDiscount(price, pct, currency) : price,
    })
    setManual({ name: '', price: '', pct: manual.pct })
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
        <div className="currency-toggle" role="group" aria-label="Currency">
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
                aria-pressed={Math.abs(cart.target - preset) < 0.001}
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
                  : t(lang, 'cart.remaining', { amount: formatMoney(progress.remaining, currency) })}
            </span>
            <span className={`pct${progress.over > 0 ? ' is-over' : ''}`}>{formatPercent(progress.percent)}</span>
          </div>
          {progress.active && progress.reached && progress.over > 0 ? (
            <p className="progress-note is-done">
              <CheckIcon size={13} />
              <span>{t(lang, 'cart.over', { amount: formatMoney(progress.over, currency) })}</span>
            </p>
          ) : null}
        </div>

        <div className="totals">
          <div className="total-main">
            <div className="label">{t(lang, 'cart.total')}</div>
            <div className="value">{formatMoney(totals.paid, currency)}</div>
          </div>
          <div className="total-side">
            {totals.savings > 0 ? (
              <div className="saved">{t(lang, 'cart.saved', { amount: formatMoney(totals.savings, currency) })}</div>
            ) : null}
            <div>{t(lang, 'cart.regular', { amount: formatMoney(totals.list, currency) })}</div>
            <div>{t(lang, 'cart.rows', { rows: totals.rows, units: totals.units })}</div>
          </div>
        </div>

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
            {cart.items.map((item) => {
              const isEditing = editingId === item.id
              return (
                <li className="cart-item" key={item.id}>
                  <div>
                    <div className="item-name">{item.name}</div>
                    <div className="item-meta">
                      {item.unit ? <span>{item.unit}</span> : null}
                      <span>
                        {item.qty > 1 ? `${item.qty} × ` : ''}
                        {formatMoney(item.price, currency)}
                      </span>
                      {item.discountPercent > 0 ? (
                        <span className="badge badge-save">−{formatPercent(item.discountPercent)}</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="item-line">
                    {formatMoney(item.price * item.qty, currency)}
                    {item.discountPercent > 0 ? <small>{formatMoney(item.listPrice * item.qty, currency)}</small> : null}
                  </div>

                  <div className="item-controls">
                    <div className="qty">
                      <button
                        type="button"
                        onClick={() => onQty(item.id, item.qty - 1)}
                        aria-label={`${item.name} −1`}
                      >
                        <MinusIcon size={13} />
                      </button>
                      <span>{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => onQty(item.id, item.qty + 1)}
                        aria-label={`${item.name} +1`}
                      >
                        <PlusIcon size={13} />
                      </button>
                    </div>
                    <button type="button" className="mini-link" onClick={() => startEdit(item.id)}>
                      <PencilIcon size={12} /> {t(lang, 'cart.edit')}
                    </button>
                    <button type="button" className="mini-link danger" onClick={() => onRemove(item.id)}>
                      <TrashIcon size={12} /> {t(lang, 'cart.delete')}
                    </button>
                  </div>

                  {isEditing ? (
                    <div className="edit-row">
                      <div className="field">
                        <label htmlFor={`name-${item.id}`}>{t(lang, 'cart.field.name')}</label>
                        <input
                          id={`name-${item.id}`}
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
              value={manual.name}
              placeholder={t(lang, 'cart.manual.name')}
              aria-label={t(lang, 'cart.manual.name')}
              onChange={(event) => setManual({ ...manual, name: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') addManual()
              }}
            />
            <input
              value={manual.price}
              inputMode="decimal"
              placeholder={`${symbol} ${t(lang, 'cart.manual.price')}`}
              aria-label={t(lang, 'cart.manual.price')}
              onChange={(event) => setManual({ ...manual, price: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') addManual()
              }}
            />
            <input
              value={manual.pct}
              inputMode="numeric"
              placeholder="%"
              aria-label={t(lang, 'cart.field.percent')}
              onChange={(event) => setManual({ ...manual, pct: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') addManual()
              }}
            />
            <button type="button" className="btn btn-soft" onClick={addManual} disabled={!manual.name.trim()}>
              <PlusIcon size={14} />
              {t(lang, 'cart.manual.add')}
            </button>
          </div>
        </div>

        <div className="cart-foot">
          <button type="button" className="mini-link danger" onClick={handleClear} disabled={cart.items.length === 0}>
            <TrashIcon size={12} /> {clearArmed ? t(lang, 'cart.clearConfirm') : t(lang, 'cart.clear')}
          </button>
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
