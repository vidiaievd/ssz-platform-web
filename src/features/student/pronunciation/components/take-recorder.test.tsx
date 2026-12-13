// @vitest-environment jsdom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createMockRecorder,
  type Capture,
  type MockRecorder,
} from '@/features/student/exercises/recorder';
import { AUTO_STOP_POLL_MS } from '@/features/student/pronunciation-trainer/auto-stop';

import messages from '../../../../../messages/en/Pronunciation.json';
import { useTakeRecorder } from '../use-take-recorder';
import { TakeRecorder } from './take-recorder';

let clock = 0;

function Harness({
  sending = false,
  mic,
  onCapture = () => undefined,
}: {
  sending?: boolean;
  mic: MockRecorder;
  onCapture?: (c: Capture) => void;
}) {
  const recorder = useTakeRecorder({ onCapture, createPort: () => mic, now: () => clock });
  return <TakeRecorder sending={sending} recorder={recorder} />;
}

function renderRecorder(props: {
  sending?: boolean;
  mic: MockRecorder;
  onCapture?: (c: Capture) => void;
}) {
  const ui = (p: typeof props) => (
    <NextIntlClientProvider locale="en" messages={{ Pronunciation: messages }}>
      <Harness {...p} />
    </NextIntlClientProvider>
  );
  const view = render(ui(props));
  return { ...view, rerenderWith: (p: typeof props) => view.rerender(ui(p)) };
}

async function hear(mic: MockRecorder, level: number, ms: number) {
  mic.hear(level);
  for (let at = 0; at < ms; at += AUTO_STOP_POLL_MS) {
    clock += AUTO_STOP_POLL_MS;
    await act(async () => {
      vi.advanceTimersByTime(AUTO_STOP_POLL_MS);
      await Promise.resolve();
    });
  }
}

async function record() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: messages.record.record }));
    await Promise.resolve();
  });
}

describe('TakeRecorder', () => {
  beforeEach(() => {
    clock = 0;
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('says an explanation is on its way when a take is heard for long (1.8-44)', () => {
    const mic = createMockRecorder();
    const { rerenderWith } = renderRecorder({ sending: true, mic });
    expect(screen.getByRole('status').textContent).toBe(messages.record.hearing);
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole('status').textContent).toBe(messages.record.hearingLong);

    // The next take starts from the short line again.
    rerenderWith({ sending: false, mic });
    rerenderWith({ sending: true, mic });
    expect(screen.getByRole('status').textContent).toBe(messages.record.hearing);
  });

  it('says «speak» until voice is heard, then «listening», and stops after the frame by itself (plan 91, П-24)', async () => {
    const mic = createMockRecorder();
    const onCapture = vi.fn();
    renderRecorder({ mic, onCapture });
    await record();

    await hear(mic, 0.05, 400);
    expect(screen.getByText(messages.record.speak)).toBeTruthy();

    await hear(mic, 0.8, 1_500);
    expect(screen.getByText(messages.record.listening)).toBeTruthy();
    expect(onCapture).not.toHaveBeenCalled();

    await hear(mic, 0.05, 2_000);
    expect(onCapture).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('take-listening')).toBeNull();
  });

  it('throws a take with no voice away unsent', async () => {
    const mic = createMockRecorder();
    const onCapture = vi.fn();
    renderRecorder({ mic, onCapture });
    await record();

    await hear(mic, 0.05, 7_500);
    expect(onCapture).not.toHaveBeenCalled();
    expect(mic.calls.cancel).toBe(1);
    expect(screen.getByRole('alert').textContent).toBe(messages.record.nothingHeard);
  });
});
