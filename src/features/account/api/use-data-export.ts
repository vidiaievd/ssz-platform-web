'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keyFactory } from '@/lib/query/keys';

import type { DataExport, MyDataExport } from '../types/data-export';

export const dataExportKeys = keyFactory('data-export', {
  mine: () => ['mine'] as const,
});

/** How often the screen asks again while the archive is being collected (seconds to a minute). */
export const DATA_EXPORT_POLL_MS = 5_000;

export function isCollecting(item: DataExport | null | undefined): boolean {
  return item?.status === 'pending' || item?.status === 'collecting';
}

export function useMyDataExport() {
  return useQuery<MyDataExport>({
    queryKey: dataExportKeys.mine(),
    queryFn: async () => {
      const response = await fetch('/api/security/data-export');
      if (!response.ok) throw new Error('Failed to read the data export');
      return response.json() as Promise<MyDataExport>;
    },
    refetchInterval: (query) => (isCollecting(query.state.data?.latest) ? DATA_EXPORT_POLL_MS : false),
  });
}

/** Refused because the last request was under 30 days ago — the service says from when. */
export class DataExportRateLimitedError extends Error {
  constructor(readonly nextAllowedAt: string | null) {
    super('EXPORT_RATE_LIMITED');
    this.name = 'DataExportRateLimitedError';
  }
}

export function useRequestDataExport() {
  const queryClient = useQueryClient();

  return useMutation<DataExport, Error, void>({
    mutationFn: async () => {
      const response = await fetch('/api/security/data-export', { method: 'POST' });
      if (response.status === 429) {
        const body = (await response.json().catch(() => ({}))) as { nextAllowedAt?: string | null };
        throw new DataExportRateLimitedError(body.nextAllowedAt ?? null);
      }
      if (!response.ok) throw new Error('Failed to request the data export');
      return response.json() as Promise<DataExport>;
    },
    onSuccess: (latest) => {
      // The request itself holds the limit until it fails, so «next» is unknown here — the poll reads it.
      queryClient.setQueryData<MyDataExport>(dataExportKeys.mine(), (prev) => ({
        latest,
        nextAllowedAt: prev?.nextAllowedAt ?? null,
      }));
      void queryClient.invalidateQueries({ queryKey: dataExportKeys.mine() });
    },
    onError: (error) => {
      if (error instanceof DataExportRateLimitedError) {
        void queryClient.invalidateQueries({ queryKey: dataExportKeys.mine() });
      }
    },
  });
}
