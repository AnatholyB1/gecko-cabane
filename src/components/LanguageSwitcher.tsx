'use client'

import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useCanonicalPathname } from '@/i18n/navigation'
import { switcherTargetsForKey, toSeoLocale } from '@/utils/seo'

const BASE =
  'inline-flex items-center min-h-12 px-[5px] sm:px-3.5 font-raleway text-[11px] sm:text-[12px] tracking-[0.08em] sm:tracking-[0.15em] uppercase border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gc-gold'

/**
 * Slug-aware switcher (D-05): only offers locales in which the current page is
 * published, each link going to that locale's own slug. Hidden below 2 targets.
 */
export default function LanguageSwitcher() {
  const pathname = useCanonicalPathname()
  const locale = toSeoLocale(useLocale())
  const t = useTranslations('language')
  const targets = switcherTargetsForKey(pathname, locale)

  if (targets.length < 2) return null

  return (
    <nav aria-label={t('changeLanguage')} className="flex items-center gap-0 sm:gap-1">
      {targets.map((target) => {
        // WCAG 2.5.3: the accessible name starts with the visible text (e.g. "EN")
        const label = `${target.locale.toUpperCase()} - ${t('switchTo', { language: t(target.locale) })}`
        return target.current ? (
          <span
            key={target.locale}
            lang={target.locale}
            aria-current="true"
            aria-label={label}
            className={`${BASE} border-gc-gold text-gc-gold`}
          >
            {target.locale.toUpperCase()}
          </span>
        ) : (
          <Link
            prefetch={false}
            key={target.locale}
            href={target.href}
            hrefLang={target.locale}
            lang={target.locale}
            aria-label={label}
            className={`${BASE} border-transparent text-gc-ivory/65 hover:text-gc-gold transition-colors`}
          >
            {target.locale.toUpperCase()}
          </Link>
        )
      })}
    </nav>
  )
}
