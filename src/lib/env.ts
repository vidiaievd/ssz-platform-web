import { createEnv } from '@t3-oss/env-nextjs';
import { z } from 'zod';

export const env = createEnv({
  server: {
    NODE_ENV: z.enum(['development', 'test', 'production']),

    // Either an aggregating gateway URL...
    API_GATEWAY_URL: z.string().url().optional(),

    // ...or per-service URLs while the gateway does not yet exist.
    AUTH_SERVICE_URL: z.string().url().optional(),
    PROFILE_SERVICE_URL: z.string().url().optional(),
    CONTENT_SERVICE_URL: z.string().url().optional(),
    EXERCISE_SERVICE_URL: z.string().url().optional(),
    PROGRESS_SERVICE_URL: z.string().url().optional(),
    ENROLLMENT_SERVICE_URL: z.string().url().optional(),
    MEDIA_SERVICE_URL: z.string().url().optional(),
    ORGANIZATION_SERVICE_URL: z.string().url().optional(),
    ANALYTICS_SERVICE_URL: z.string().url().optional(),
    NOTIFICATION_SERVICE_URL: z.string().url().optional(),
    SCHEDULING_SERVICE_URL: z.string().url().optional(),
    SUBSCRIPTION_SERVICE_URL: z.string().url().optional(),
    OPERATIONS_SERVICE_URL: z.string().url().optional(),

    AUTH_COOKIE_SECRET: z.string().min(32),

    // Direct (non-gateway) URL to content-service, used only to call its
    // `/internal/*` routes — those are deliberately not exposed through nginx.
    CONTENT_SERVICE_INTERNAL_URL: z.string().url().optional(),
    // Direct (non-gateway) URL to exercise-engine, for its `/internal/*` routes — the
    // teacher-side review queue, which the gateway deliberately does not expose.
    EXERCISE_SERVICE_INTERNAL_URL: z.string().url().optional(),
    // Direct (non-gateway) URL to organization-service, for its `/internal/*` routes —
    // who may review whose work, which the gateway deliberately does not expose.
    ORGANIZATION_SERVICE_INTERNAL_URL: z.string().url().optional(),
    // Direct (non-gateway) URL to analytics-service, for its `/internal/*` routes — the
    // learner's mastery profile, which the gateway deliberately does not expose.
    ANALYTICS_SERVICE_INTERNAL_URL: z.string().url().optional(),
    // Direct (non-gateway) URL to media-service, for its `/internal/*` routes — signed links
    // to a submission's recordings for its reviewer, which the gateway deliberately does not expose.
    MEDIA_SERVICE_INTERNAL_URL: z.string().url().optional(),
    // Shared secret expected by InternalAuthGuard on the services' `/internal/*` routes.
    INTERNAL_SERVICE_TOKEN: z.string().optional(),

    UPSTREAM_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),

    /**
     * Common path prefix for all upstream API endpoints.
     * Injected automatically by serverFetch — individual paths should NOT include it.
     * Example: /api/v1
     */
    UPSTREAM_API_PREFIX: z.string().default('/api/v1'),

    LOG_UPSTREAM_REQUESTS: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
  },
  client: {
    /** Address the public site asks to write to; unset — the site says it is being set up. */
    NEXT_PUBLIC_CONTACT_EMAIL: z.string().email().optional(),
    NEXT_PUBLIC_ENABLE_DEV_ROUTES: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
  },
  runtimeEnv: {
    NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL || undefined,
    NODE_ENV: process.env.NODE_ENV,
    API_GATEWAY_URL: process.env.API_GATEWAY_URL,
    AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL,
    PROFILE_SERVICE_URL: process.env.PROFILE_SERVICE_URL,
    CONTENT_SERVICE_URL: process.env.CONTENT_SERVICE_URL,
    EXERCISE_SERVICE_URL: process.env.EXERCISE_SERVICE_URL,
    PROGRESS_SERVICE_URL: process.env.PROGRESS_SERVICE_URL,
    ENROLLMENT_SERVICE_URL: process.env.ENROLLMENT_SERVICE_URL,
    MEDIA_SERVICE_URL: process.env.MEDIA_SERVICE_URL,
    ORGANIZATION_SERVICE_URL: process.env.ORGANIZATION_SERVICE_URL,
    ANALYTICS_SERVICE_URL: process.env.ANALYTICS_SERVICE_URL,
    NOTIFICATION_SERVICE_URL: process.env.NOTIFICATION_SERVICE_URL,
    SCHEDULING_SERVICE_URL: process.env.SCHEDULING_SERVICE_URL,
    SUBSCRIPTION_SERVICE_URL: process.env.SUBSCRIPTION_SERVICE_URL,
    OPERATIONS_SERVICE_URL: process.env.OPERATIONS_SERVICE_URL,
    AUTH_COOKIE_SECRET: process.env.AUTH_COOKIE_SECRET,
    CONTENT_SERVICE_INTERNAL_URL: process.env.CONTENT_SERVICE_INTERNAL_URL,
    EXERCISE_SERVICE_INTERNAL_URL: process.env.EXERCISE_SERVICE_INTERNAL_URL,
    ORGANIZATION_SERVICE_INTERNAL_URL: process.env.ORGANIZATION_SERVICE_INTERNAL_URL,
    ANALYTICS_SERVICE_INTERNAL_URL: process.env.ANALYTICS_SERVICE_INTERNAL_URL,
    MEDIA_SERVICE_INTERNAL_URL: process.env.MEDIA_SERVICE_INTERNAL_URL,
    INTERNAL_SERVICE_TOKEN: process.env.INTERNAL_SERVICE_TOKEN,
    UPSTREAM_TIMEOUT_MS: process.env.UPSTREAM_TIMEOUT_MS,
    UPSTREAM_API_PREFIX: process.env.UPSTREAM_API_PREFIX,
    LOG_UPSTREAM_REQUESTS: process.env.LOG_UPSTREAM_REQUESTS,
    NEXT_PUBLIC_ENABLE_DEV_ROUTES: process.env.NEXT_PUBLIC_ENABLE_DEV_ROUTES,
  },
});

if (typeof window === 'undefined' && !env.API_GATEWAY_URL) {
  const missing = (
    ['AUTH_SERVICE_URL', 'PROFILE_SERVICE_URL', 'CONTENT_SERVICE_URL'] as const
  ).filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Either API_GATEWAY_URL must be set, or all per-service URLs must be set. Missing: ${missing.join(', ')}`,
    );
  }
}
