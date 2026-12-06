import { t, type Lang } from '../lib/i18n'
import { CheckIcon, InfoIcon, SparkIcon, WarningIcon } from './icons'

export function WhyCard({ lang }: { lang: Lang }) {
  return (
    <section className="card">
      <div className="card-head">
        <span className="step-badge" aria-hidden>
          <SparkIcon size={14} />
        </span>
        <div>
          <h2>{t(lang, 'why.title')}</h2>
        </div>
      </div>
      <div className="card-body">
        <ul className="info-list">
          <li>
            <span className="info-icon">
              <CheckIcon size={15} />
            </span>
            <div>
              <b>{t(lang, 'why.one.t')}</b>
              <span>{t(lang, 'why.one.d')}</span>
            </div>
          </li>
          <li>
            <span className="info-icon">
              <InfoIcon size={15} />
            </span>
            <div>
              <b>{t(lang, 'why.two.t')}</b>
              <span>{t(lang, 'why.two.d')}</span>
            </div>
          </li>
          <li>
            <span className="info-icon">
              <WarningIcon size={15} />
            </span>
            <div>
              <b>{t(lang, 'why.three.t')}</b>
              <span>{t(lang, 'why.three.d')}</span>
            </div>
          </li>
        </ul>
        <p className="note" style={{ marginTop: 14, marginBottom: 0 }}>
          {t(lang, 'why.privacy')}
        </p>
      </div>
    </section>
  )
}
