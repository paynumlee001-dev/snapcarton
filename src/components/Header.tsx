import { t, type Lang } from '../lib/i18n'
import { CartMarkIcon, GithubIcon, KeyIcon } from './icons'

interface HeaderProps {
  lang: Lang
  keyReady: boolean
  onLang: (lang: Lang) => void
  onOpenSettings: () => void
}

export const REPO_URL = 'https://github.com/paynumlee001-dev/snapcarton'

export function Header({ lang, keyReady, onLang, onOpenSettings }: HeaderProps) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <a className="brand" href="#top" aria-label="SnapCartOn">
          <span className="brand-mark">
            <CartMarkIcon size={22} />
          </span>
          <span className="brand-text">
            <span className="brand-name">
              Snap<span>CartOn</span>
            </span>
            <span className="brand-tag">{t(lang, 'brand.tagline')}</span>
          </span>
        </a>

        <div className="header-actions">
          <div className="lang-toggle" role="group" aria-label={t(lang, 'header.langGroup')}>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => onLang('en')}>
              EN
            </button>
            <button type="button" aria-pressed={lang === 'ko'} onClick={() => onLang('ko')}>
              한국어
            </button>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenSettings}
            aria-label={`${t(lang, 'header.settings')} · ${keyReady ? t(lang, 'header.keyReady') : t(lang, 'header.keyMissing')}`}
            title={t(lang, 'header.settings')}
          >
            <KeyIcon size={14} />
            <span className="hide-sm">{t(lang, 'header.settings')}</span>
            <span
              className="status-dot"
              style={{
                width: 6,
                height: 6,
                background: keyReady ? '#22a35a' : 'var(--ink-3)',
                boxShadow: keyReady ? '0 0 0 3px rgba(34,163,90,.16)' : 'none',
              }}
              aria-hidden
            />
          </button>

          <a
            className="btn btn-icon"
            href={REPO_URL}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={t(lang, 'header.repo')}
            title={t(lang, 'header.repo')}
          >
            <GithubIcon />
          </a>
        </div>
      </div>
    </header>
  )
}
