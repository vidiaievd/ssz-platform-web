/**
 * «Download my data» (plan 96, step 19) — operations-service `me/data-export`, as the BFF passes it on.
 */
export type DataExportStatus = 'pending' | 'collecting' | 'ready' | 'failed' | 'expired';

export type DataExport = {
  id: string;
  status: DataExportStatus;
  requestedAt: string;
  finishedAt: string | null;
  /** When the archive and its file links stop working (7 days after it was made). */
  expiresAt: string | null;
  sizeBytes: number | null;
  filesCount: number;
  failureReason: 'sections_missing' | 'archive_not_stored' | 'interrupted' | null;
};

export type MyDataExport = {
  /** The newest request; null before the first. */
  latest: DataExport | null;
  /** When a new request is allowed; null = now. */
  nextAllowedAt: string | null;
};

/** What a link that failed to open tells the security screen (`?dataExport=`). */
export type DataExportLinkProblem = 'expired' | 'not_ready' | 'not_found' | 'file_gone' | 'unavailable';

export const DATA_EXPORT_LINK_PROBLEMS: readonly DataExportLinkProblem[] = [
  'expired',
  'not_ready',
  'not_found',
  'file_gone',
  'unavailable',
];
