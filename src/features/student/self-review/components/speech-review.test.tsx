import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EntitlementsProvider } from '@/features/entitlements';
import { enMessages } from '@/lib/i18n/messages';

import { WorkOutcome } from './work-outcome';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const remark = {
  itemId: 'p1',
  sentenceIndex: 0,
  aspect: 'order',
  fragment: 'på fredag vi rullet',
  comment: 'The verb comes right after the time.',
  suggestion: 'på fredag rullet vi',
  disputed: false,
};

const mark = {
  itemKey: 'p1',
  taskKey: 'forstaa.bekrefte',
  result: 'partly',
  reason: 'You repeated the client’s words.',
  disputed: false,
};

const speech = {
  points: 7,
  max: 9,
  criteria: [{ id: 'content', name: 'Innhold', weight: 2, marked: true }],
  prompts: [
    {
      itemId: 'p1',
      status: 'reviewed',
      words: [
        { text: 'nei', agreed: true },
        { text: 'utvidet', agreed: false },
      ],
      marks: [{ criterionId: 'content', mark: 2 }],
      points: 7,
      max: 9,
    },
    { itemId: 'p2', status: 'unclear', words: [], marks: [], points: null, max: null },
  ],
};

const advisory = (over: Record<string, unknown> = {}) => ({
  status: 'ready',
  suggestedRating: 'HARD',
  comment: 'You explained why.',
  remarks: [remark],
  marks: null,
  speech,
  speechMarks: [mark],
  availableAt: null,
  ...over,
});

const attempt = (review: unknown, selfRating: string | null = null) => ({
  status: 'NO_REVIEWER',
  templateCode: 'read_aloud',
  key: null,
  selfRating,
  selfRatedAt: null,
  advisory: review,
});

function stub(review: unknown, selfRating: string | null = null) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith('/api/speech-tasks')) {
      return json(200, { tasks: [{ key: 'forstaa.bekrefte', title: 'Confirm what was meant' }] });
    }
    if (init?.method === 'PUT') {
      return json(200, advisory({ remarks: [{ ...remark, disputed: true }] }));
    }
    return json(200, attempt(review, selfRating));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const onRedo = vi.fn();
const onTakesShown = vi.fn();

function mount() {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <EntitlementsProvider entitlements={null}>
        <WorkOutcome
          exerciseId="ex-1"
          attemptId="att-1"
          revision="unread"
          speech={{
            language: 'nb',
            prompts: [
              { id: 'p1', label: 'Who got the change?', partner: 'Fikk alle den?' },
              { id: 'p2', label: 'End the call', partner: null },
            ],
            renderTake: (itemId) => <span>take {itemId}</span>,
            onRedo,
            onTakesShown,
          }}
        />
      </EntitlementsProvider>
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the AI review of a live answer', () => {
  it('draws each prompt: what was heard, the task, the remarks and the take', async () => {
    stub(advisory());
    mount();

    const first = await screen.findByRole('article', { name: 'Who got the change?' });
    expect(within(first).getByText('take p1')).toBeTruthy();
    expect(within(first).getByText('utvidet').className).toContain('border-dotted');
    expect(within(first).getByText('nei', { exact: false })).toBeTruthy();
    expect(await within(first).findByText('Confirm what was meant')).toBeTruthy();
    expect(within(first).getByText('Half done')).toBeTruthy();
    expect(within(first).getByText('på fredag rullet vi')).toBeTruthy();
    expect(within(first).getByText('Innhold: 2 of 3, counts twice')).toBeTruthy();
    expect(screen.getByText('7 of 9 points')).toBeTruthy();

    const second = screen.getByRole('article', { name: 'End the call' });
    expect(within(second).getByText('no score')).toBeTruthy();
    await userEvent.click(within(second).getByRole('button', { name: 'Record again' }));
    expect(onRedo).toHaveBeenCalled();
    expect(onTakesShown).toHaveBeenLastCalledWith(true);
  });

  it('withdraws a remark by its place in the list', async () => {
    const fetchMock = stub(advisory());
    mount();

    await userEvent.click(await screen.findByRole('button', { name: 'I said something else' }));

    expect(await screen.findByRole('button', { name: 'Restore the remark' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/exercises/ex-1/attempts/att-1/advisory/remarks/0',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ disputed: true }) }),
    );
  });

  it('offers no withdrawing once the work is rated; the mark can still be disputed', async () => {
    stub(advisory(), 'GOOD');
    mount();

    expect(await screen.findByRole('button', { name: 'I disagree' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'I said something else' })).toBeNull();
  });

  it('says the speech could not be made out when no prompt was', async () => {
    stub(
      advisory({
        suggestedRating: null,
        remarks: [],
        speechMarks: [],
        speech: { ...speech, points: 0, max: 0, prompts: [speech.prompts[1]] },
      }),
    );
    mount();

    expect(await screen.findByText('Could not make out the speech')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I managed' })).toBeTruthy();
    await waitFor(() => expect(onTakesShown).toHaveBeenLastCalledWith(false));
  });

  it('names the date the reviews come back when the month is spent', async () => {
    stub({ status: 'unavailable', availableAt: '2027-01-14T12:00:00.000Z' });
    mount();

    expect(await screen.findByText(/New ones arrive on January 14/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I managed' })).toBeTruthy();
  });

  it('says AI is listening while the review is on its way', async () => {
    stub({ status: 'pending' });
    mount();

    expect(await screen.findByText(/AI is listening to your recordings/)).toBeTruthy();
  });
});

describe('the AI review of a written work', () => {
  it('shows the task mark and lets a remark be called no mistake', async () => {
    const written = advisory({ speech: null, speechMarks: [{ ...mark, itemKey: null }] });
    const fetchMock = stub(written);
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <EntitlementsProvider entitlements={null}>
          <WorkOutcome exerciseId="ex-1" attemptId="att-1" revision="unread" />
        </EntitlementsProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText('Confirm what was meant')).toBeTruthy();
    expect(screen.getByText('Half done')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Not my mistake' }));
    expect(await screen.findByRole('button', { name: 'Restore the remark' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/exercises/ex-1/attempts/att-1/advisory/remarks/0',
      expect.objectContaining({ method: 'PUT' }),
    );
  });
});
