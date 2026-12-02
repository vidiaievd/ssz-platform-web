// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../../../../messages/en/Pronunciation.json';
import { TakeRecorder } from './take-recorder';

function renderRecorder(sending: boolean) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ Pronunciation: messages }}>
      <TakeRecorder sending={sending} onCapture={() => undefined} />
    </NextIntlClientProvider>,
  );
}

describe('TakeRecorder', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('says an explanation is on its way when a take is heard for long (1.8-44)', () => {
    const { rerender } = renderRecorder(true);
    expect(screen.getByRole('status').textContent).toBe(messages.record.hearing);
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole('status').textContent).toBe(messages.record.hearingLong);

    // The next take starts from the short line again.
    rerender(
      <NextIntlClientProvider locale="en" messages={{ Pronunciation: messages }}>
        <TakeRecorder sending={false} onCapture={() => undefined} />
      </NextIntlClientProvider>,
    );
    rerender(
      <NextIntlClientProvider locale="en" messages={{ Pronunciation: messages }}>
        <TakeRecorder sending onCapture={() => undefined} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('status').textContent).toBe(messages.record.hearing);
  });
});
