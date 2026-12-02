'use client';

import { useFormatter, useNow, useTranslations } from 'next-intl';
import { Download, Loader2 } from 'lucide-react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

import {
  DataExportRateLimitedError,
  isCollecting,
  useMyDataExport,
  useRequestDataExport,
} from '../api/use-data-export';
import type { DataExport, DataExportLinkProblem } from '../types/data-export';

type Props = {
  /** Set when a link to the archive or one of its files could not be opened (the BFF sends the browser back here). */
  linkProblem?: DataExportLinkProblem | null;
};

/**
 * «Download my data» (plan 96, step 19; GDPR art. 15 / 20). One request per 30 days: the button,
 * then «preparing…» while operations-service collects the archive, then a link that lives 7 days.
 * Until the next request is allowed the button gives way to the date — sooner only through support.
 */
export function DataExportSection({ linkProblem = null }: Props) {
  const t = useTranslations('Account.security.dataExport');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 }).getTime();
  const mine = useMyDataExport();
  const request = useRequestDataExport();

  const longDate = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'long' });
  const latest = mine.data?.latest ?? null;
  const rateLimitedUntil =
    request.error instanceof DataExportRateLimitedError ? request.error.nextAllowedAt : null;
  const nextAllowedAt = rateLimitedUntil ?? mine.data?.nextAllowedAt ?? null;
  const waiting = nextAllowedAt !== null && new Date(nextAllowedAt).getTime() > now;
  const collecting = isCollecting(latest);
  const ready = latest?.status === 'ready' && !isPast(latest.expiresAt, now);

  return (
    <section className="space-y-3 max-w-xl" aria-labelledby="data-export-title">
      <h2 id="data-export-title" className="text-base font-semibold">
        {t('title')}
      </h2>
      <p className="text-sm text-(--ssz-text-muted)">{t('body')}</p>

      {linkProblem && <Alert variant="warning">{t(`linkProblem.${linkProblem}`)}</Alert>}

      {mine.isPending ? null : mine.isError ? (
        <Alert variant="error">{t('loadError')}</Alert>
      ) : collecting ? (
        <p className="flex items-center gap-2 text-sm" role="status" aria-live="polite">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t('preparing')}
        </p>
      ) : (
        <>
          {ready && latest && <ReadyArchive item={latest} longDate={longDate} />}
          {latest?.status === 'failed' && !waiting && <Alert variant="warning">{t('failed')}</Alert>}
          {waiting && nextAllowedAt ? (
            <p className="text-sm text-(--ssz-text-muted)">{t('nextAllowed', { date: longDate(nextAllowedAt) })}</p>
          ) : (
            <Button
              variant="outline"
              onClick={() => request.mutate()}
              loading={request.isPending}
              disabled={request.isPending}
            >
              <Download className="size-4 mr-2" aria-hidden />
              {t('request')}
            </Button>
          )}
          {request.isError && !(request.error instanceof DataExportRateLimitedError) && (
            <Alert variant="error">{t('requestError')}</Alert>
          )}
        </>
      )}
    </section>
  );
}

function ReadyArchive({ item, longDate }: { item: DataExport; longDate: (iso: string) => string }) {
  const t = useTranslations('Account.security.dataExport');
  const format = useFormatter();
  const size = item.sizeBytes === null ? null : formatSize(item.sizeBytes, format.number);

  return (
    <div className="space-y-2 rounded-lg border border-border p-4">
      <Button asChild>
        {/* Our route signs a fresh one-hour storage link on every click and redirects there. */}
        <a href={`/api/security/data-export/${item.id}/download`}>
          <Download className="size-4 mr-2" aria-hidden />
          {t('download')}
        </a>
      </Button>
      <p className="text-xs text-(--ssz-text-muted)">
        {[size, item.expiresAt ? t('availableUntil', { date: longDate(item.expiresAt) }) : null]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {item.filesCount > 0 && (
        <p className="text-xs text-(--ssz-text-muted)">{t('filesNote', { count: item.filesCount })}</p>
      )}
    </div>
  );
}

function isPast(iso: string | null, now: number): boolean {
  return iso !== null && new Date(iso).getTime() <= now;
}

type NumberFormat = ReturnType<typeof useFormatter>['number'];

export function formatSize(bytes: number, number: NumberFormat): string {
  if (bytes >= 1_000_000) {
    return number(bytes / 1_000_000, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 });
  }
  return number(Math.max(1, Math.round(bytes / 1_000)), { style: 'unit', unit: 'kilobyte' });
}
