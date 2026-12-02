import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';

import type { DataExport, DataExportLinkProblem, MyDataExport } from '../types/data-export';
import { DataExportSection } from './data-export-section';

const NOW = new Date('2026-12-02T12:00:00Z');

function renderSection(linkProblem: DataExportLinkProblem | null = null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={enMessages} timeZone="UTC" now={NOW}>
        <DataExportSection linkProblem={linkProblem} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const fetchMock = vi.fn();

function answer(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function item(over: Partial<DataExport>): DataExport {
  return {
    id: 'exp-1',
    status: 'ready',
    requestedAt: '2026-12-02T11:00:00Z',
    finishedAt: '2026-12-02T11:00:20Z',
    expiresAt: '2026-12-09T11:00:20Z',
    sizeBytes: 2_400_000,
    filesCount: 3,
    failureReason: null,
    ...over,
  };
}

function mine(state: MyDataExport) {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
    init?.method === 'POST' ? answer(500, {}) : answer(200, state),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
});

// Plan 96, step 19.
describe('DataExportSection', () => {
  it('offers the button before the first request', async () => {
    mine({ latest: null, nextAllowedAt: null });
    renderSection();

    expect(await screen.findByRole('button', { name: 'Download my data' })).toBeEnabled();
  });

  it('asks for an archive and shows «preparing» while it is collected', async () => {
    let state: MyDataExport = { latest: null, nextAllowedAt: null };
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        state = { latest: item({ status: 'pending', finishedAt: null, expiresAt: null }), nextAllowedAt: '2027-01-01T11:00:00Z' };
        return answer(202, state.latest);
      }
      return answer(200, state);
    });
    renderSection();

    await userEvent.click(await screen.findByRole('button', { name: 'Download my data' }));

    expect(await screen.findByText('Preparing your archive…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download my data' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/security/data-export', { method: 'POST' });
  });

  it('links a ready archive through our route and puts the next date in place of the button', async () => {
    mine({ latest: item({}), nextAllowedAt: '2027-01-01T11:00:00Z' });
    renderSection();

    const link = await screen.findByRole('link', { name: 'Download the archive' });
    expect(link).toHaveAttribute('href', '/api/security/data-export/exp-1/download');
    expect(screen.getByText(/2\.4 MB · available until December 9, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/3 recordings and files are linked from files.json/)).toBeInTheDocument();
    expect(
      screen.getByText('Next export — from January 1, 2027. Need it sooner? Contact support.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download my data' })).not.toBeInTheDocument();
  });

  it('shows no link once the archive has expired, only the next date', async () => {
    mine({ latest: item({ status: 'expired' }), nextAllowedAt: '2027-01-01T11:00:00Z' });
    renderSection();

    expect(await screen.findByText(/Next export — from January 1, 2027/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Download the archive' })).not.toBeInTheDocument();
  });

  it('lets the learner ask again at once after a failed attempt', async () => {
    mine({ latest: item({ status: 'failed', expiresAt: null, failureReason: 'sections_missing' }), nextAllowedAt: null });
    renderSection();

    expect(await screen.findByText('The last attempt failed. You can try again now.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download my data' })).toBeEnabled();
  });

  it('turns a 30-day refusal into the date of the next request', async () => {
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      init?.method === 'POST'
        ? answer(429, { code: 'EXPORT_RATE_LIMITED', nextAllowedAt: '2026-12-20T09:00:00Z' })
        : answer(200, { latest: null, nextAllowedAt: null }),
    );
    renderSection();

    await userEvent.click(await screen.findByRole('button', { name: 'Download my data' }));

    expect(await screen.findByText(/Next export — from December 20, 2026/)).toBeInTheDocument();
  });

  it('says why a link from the archive did not open', async () => {
    mine({ latest: null, nextAllowedAt: null });
    renderSection('expired');

    expect(
      await screen.findByText('That archive is no longer available — archives are kept for 7 days.'),
    ).toBeInTheDocument();
  });

  it('says so when the state cannot be read', async () => {
    fetchMock.mockResolvedValue(answer(502, {}));
    renderSection();

    await waitFor(() =>
      expect(screen.getByText("Couldn't load the state of your data export. Try again later.")).toBeInTheDocument(),
    );
  });
});
