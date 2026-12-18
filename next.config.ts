import { withSentryConfig } from '@sentry/nextjs';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/lib/i18n/request.ts');

const nextConfig = {
  // The pronunciation theory pages sit under a versioned path (pronunciation-theory/scripts/build.py):
  // a new build is a new path, so a file there never changes and may be cached for good.
  async headers() {
    return [
      {
        source: '/pronunciation-theory/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
};

export default withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  // Only upload source maps when SENTRY_AUTH_TOKEN is present (i.e. in CI).
  silent: !process.env.SENTRY_AUTH_TOKEN,
  // Disable the Sentry telemetry call on every build.
  telemetry: false,
  // Tree-shake Sentry debug code in production bundles.
  webpack: { treeshake: { removeDebugLogging: true } },
});
