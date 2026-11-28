/**
 * PERF-07 (quick 261128-iu1) : le SDK Sentry navigateur ne doit plus être dans le bundle critique.
 * Les deux fichiers client le chargent par import dynamique ; les filtres de scrub restent câblés.
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (f: string) => readFileSync(join(root, f), 'utf-8')

const CLIENT_FILES = ['src/instrumentation-client.ts', 'src/app/global-error.tsx']
const STATIC_VALUE_IMPORT = /^import\s+(?!type\b).*['"]@sentry\/nextjs['"]/m

describe('Sentry client différé', () => {
  for (const file of CLIENT_FILES) {
    it(`${file} : pas d'import statique de @sentry/nextjs`, () => {
      expect(read(file)).not.toMatch(STATIC_VALUE_IMPORT)
    })
    it(`${file} : import dynamique de @sentry/nextjs`, () => {
      expect(read(file)).toContain("import('@sentry/nextjs')")
    })
  }

  it('instrumentation-client conserve la config et les filtres de scrub', () => {
    const src = read('src/instrumentation-client.ts')
    for (const needle of [
      'sentry-scrub',
      'beforeSend:',
      'beforeSendTransaction:',
      'beforeBreadcrumb:',
      'o4511076061347840.ingest.de.sentry.io/4511076433264720',
      'tracesSampleRate',
      'enableLogs: true',
      'export const onRouterTransitionStart',
    ]) {
      expect(src).toContain(needle)
    }
  })
})
