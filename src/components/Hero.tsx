import { t, type Lang } from '../lib/i18n'
import { SparkIcon } from './icons'

interface HeroProps {
  lang: Lang
  model: string
  demoOnly: boolean
}

export function Hero({ lang, model, demoOnly }: HeroProps) {
  return (
    <section className="hero">
      <div>
        <span className="eyebrow">
          <span className="dot" aria-hidden />
          {t(lang, 'hero.eyebrow')}
        </span>
        <h1>
          {t(lang, 'hero.title1')}
          <br />
          <em>{t(lang, 'hero.title2')}</em>
        </h1>
        <p className="lede">{t(lang, 'hero.lede')}</p>

        <ol className="hero-steps">
          <li>
            <span className="n">1</span>
            {t(lang, 'hero.step1')}
          </li>
          <li className="arrow" aria-hidden>
            →
          </li>
          <li>
            <span className="n">2</span>
            {t(lang, 'hero.step2')}
          </li>
          <li className="arrow" aria-hidden>
            →
          </li>
          <li>
            <span className="n">3</span>
            {t(lang, 'hero.step3')}
          </li>
        </ol>
      </div>

      <div className="hero-aside">
        <span className="model-chip">
          <SparkIcon size={13} />
          <span>
            Grok Vision · <b>{model}</b>
          </span>
        </span>
        {demoOnly ? <span>{t(lang, 'hero.demoReady')}</span> : null}
      </div>
    </section>
  )
}
