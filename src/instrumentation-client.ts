// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/
//
// Chargement différé (PERF-07, quick 261128-iu1) : le SDK navigateur (~74 Ko gzip) n'est plus dans
// le bundle critique ; il est importé dynamiquement après l'événement `load`, au repos du thread
// principal. Conservé : erreurs, traces (span de pageload rétroactif), logs et filtres de scrub.
// Accepté : les erreurs survenues avant le chargement sont mises en tampon (10 max) puis rejouées ;
// les fils d'Ariane antérieurs à l'init sont perdus.

import { scrubEvent } from "@/utils/sentry-scrub";

type SentryModule = typeof import("@sentry/nextjs");
type SentryOptions = NonNullable<Parameters<SentryModule["init"]>[0]>;

const IS_PROD = process.env.NODE_ENV === "production";

const MAX_EARLY_ERRORS = 10;
const IDLE_TIMEOUT_MS = 4000;
const FALLBACK_DELAY_MS = 2000;

const SENTRY_OPTIONS: SentryOptions = {
  dsn: "https://98f02426bf8db378b4c6978e870ed3ab@o4511076061347840.ingest.de.sentry.io/4511076433264720",

  // ----------------------------------------------------------------
  // Environment & release
  // ----------------------------------------------------------------
  environment: process.env.NODE_ENV ?? "development",

  // ----------------------------------------------------------------
  // Integrations
  // ----------------------------------------------------------------
  // Session Replay and browser profiling were removed from the client bundle (SEO-08):
  // they cost ~850 ms of main-thread script on mobile and blocked LCP/TBT.
  // Errors, traces and logs are still reported.
  integrations: [],

  // ----------------------------------------------------------------
  // Tracing
  // ----------------------------------------------------------------
  // Lower in production to keep quota under control
  tracesSampleRate: IS_PROD ? 0.2 : 1.0,
  tracePropagationTargets: [
    "localhost",
    /^\/api\//,            // same-origin API routes
    /^https:\/\/gecko-cabane/,
  ],

  // ----------------------------------------------------------------
  // Logs  (Sentry structured logging, requires enableLogs: true)
  // ----------------------------------------------------------------
  enableLogs: true,

  // ----------------------------------------------------------------
  // Misc
  // ----------------------------------------------------------------
  sendDefaultPii: true,

  // Les URL partent chez Sentry : masquer tout `token=` (invitation / réinitialisation).
  beforeSend: (event) => scrubEvent(event),
  beforeSendTransaction: (event) => scrubEvent(event),
  beforeBreadcrumb: (breadcrumb) => scrubEvent(breadcrumb),
};

// ----------------------------------------------------------------
// Early-error buffer : erreurs avant que le SDK ne soit chargé
// ----------------------------------------------------------------
const earlyErrors: unknown[] = [];

function bufferError(error: unknown) {
  if (earlyErrors.length < MAX_EARLY_ERRORS) earlyErrors.push(error);
}
function onWindowError(event: ErrorEvent) {
  bufferError(event.error ?? event.message);
}
function onUnhandledRejection(event: PromiseRejectionEvent) {
  bufferError(event.reason);
}

let sentryModule: SentryModule | null = null;
let loading: Promise<void> | null = null;

function loadSentry(): Promise<void> {
  loading ??= import('@sentry/nextjs')
    .then((mod) => {
      mod.init(SENTRY_OPTIONS);
      sentryModule = mod;
      // Les gestionnaires globaux de Sentry prennent le relais.
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
      for (const error of earlyErrors.splice(0)) mod.captureException(error);
    })
    .catch(() => {
      // Échec de chargement : le site doit continuer à fonctionner, sans bruit.
    });
  return loading;
}

function scheduleLoad() {
  const start = () => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(() => void loadSentry(), { timeout: IDLE_TIMEOUT_MS });
    } else {
      setTimeout(() => void loadSentry(), FALLBACK_DELAY_MS);
    }
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}

if (typeof window !== "undefined") {
  window.addEventListener("error", onWindowError);
  window.addEventListener("unhandledrejection", onUnhandledRejection);
  scheduleLoad();
}

// Next appelle ce hook à chaque navigation client ; no-op tant que le SDK n'est pas chargé.
export const onRouterTransitionStart = (href: string, navigationType: string): void => {
  sentryModule?.captureRouterTransitionStart(href, navigationType as "push" | "replace" | "traverse");
};
