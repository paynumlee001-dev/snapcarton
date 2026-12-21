import { useEffect, useRef, useState } from 'react'
import { t, type Lang } from '../lib/i18n'
import { handleTabTrap } from '../lib/focus'
import { CheckIcon, KeyIcon, LockIcon, XIcon } from './icons'

interface SettingsModalProps {
  lang: Lang
  open: boolean
  apiKey: string
  serverKey: boolean
  model: string
  onClose: () => void
  onSave: (key: string) => void
}

export function SettingsModal({ lang, open, apiKey, serverKey, model, onClose, onSave }: SettingsModalProps) {
  const [value, setValue] = useState(apiKey)
  const inputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  // Kept fresh so the open effect does not restart on every parent render.
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const returnFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    setValue(apiKey)
    returnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const dialog = dialogRef.current
      // Tab stays inside the dialog: the page behind it is not reachable until it closes.
      if (dialog && handleTabTrap(dialog, document.activeElement, event.shiftKey)) {
        event.preventDefault()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      // Hand focus back to the control that opened the dialog.
      const target = returnFocus.current
      returnFocus.current = null
      if (target && document.contains(target)) target.focus()
    }
  }, [open, apiKey])

  if (!open) return null

  const trimmed = value.trim()
  const status = serverKey ? 'server' : apiKey ? 'saved' : 'none'

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="modal-head">
          <span className="step-badge" aria-hidden>
            <KeyIcon size={14} />
          </span>
          <h2 id="settings-title">{t(lang, 'settings.title')}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label={t(lang, 'settings.close')}>
            <XIcon size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p>{t(lang, 'settings.intro')}</p>

          <div className="key-input">
            <input
              ref={inputRef}
              type="password"
              value={value}
              placeholder={t(lang, 'settings.placeholder')}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && trimmed) onSave(trimmed)
              }}
              aria-label={t(lang, 'settings.title')}
            />
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setValue('')
                onSave('')
              }}
              disabled={!apiKey}
            >
              {t(lang, 'settings.remove')}
            </button>
          </div>

          <div className="status-row">
            <span className={`status-dot${status !== 'none' ? ' on' : ''}`} aria-hidden />
            {status === 'server'
              ? t(lang, 'settings.serverOn')
              : status === 'saved'
                ? t(lang, 'settings.saved')
                : t(lang, 'settings.none')}
            <span style={{ marginLeft: 'auto', fontFamily: 'var(--mono)', fontSize: 11 }}>{model}</span>
          </div>

          <div className="note">
            <LockIcon size={13} /> {t(lang, 'settings.note')}
          </div>

          <a href="https://console.x.ai" target="_blank" rel="noreferrer noopener" style={{ fontSize: 12.5 }}>
            {t(lang, 'settings.getKey')} ↗
          </a>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t(lang, 'settings.close')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSave(trimmed)}
            disabled={!trimmed || trimmed === apiKey}
          >
            <CheckIcon size={14} />
            {t(lang, 'settings.save')}
          </button>
        </div>
      </div>
    </div>
  )
}
