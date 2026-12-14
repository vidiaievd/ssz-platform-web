// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import common from '../../../../messages/en/Common.json';
import exerciseRunner from '../../../../messages/en/ExerciseRunner.json';
import type { WaveTrack } from './dual-wave';
import { growOf, startsSyllable, toneOf } from './sound-tiles';
import { resetWordView, viewsOf, WordView } from './word-view';

const reference: WaveTrack = {
  key: 'reference',
  label: 'Reference',
  peaks: [0.2, 0.9, 0.5],
  lengthMs: 400,
  marks: [
    { symbol: 'ç', atMs: 100, durationMs: 100, weak: false },
    { symbol: 'ɪ', atMs: 200, durationMs: 60, weak: false },
    { symbol: 'n', atMs: 260, durationMs: 200, weak: false },
  ],
};
const attempt: WaveTrack = {
  key: 'try',
  label: 'You',
  peaks: [0.1, 0.7],
  lengthMs: 450,
  marks: [
    { symbol: 'ç', atMs: 100, durationMs: 120, weak: true, accuracy: 30 },
    { symbol: 'ɪ', atMs: 220, durationMs: 80, weak: false, accuracy: 72 },
    { symbol: 'n', atMs: 300, durationMs: 150, weak: false, accuracy: 95 },
  ],
};

function show(props: Partial<React.ComponentProps<typeof WordView>> = {}) {
  return render(
    <NextIntlClientProvider
      locale="en"
      messages={{ Common: common, ExerciseRunner: exerciseRunner }}
    >
      <WordView
        reference={reference}
        attempt={attempt}
        scaleMs={500}
        playing={null}
        position={0}
        onPlay={() => {}}
        {...props}
      />
    </NextIntlClientProvider>,
  );
}

describe('WordView (plan 91, Ф4 / W1)', () => {
  beforeEach(() => resetWordView());
  afterEach(cleanup);

  it('shows the sound tiles by default: the reference row above the learner’s, in order, coloured by score', () => {
    show();
    const ref = within(screen.getByTestId('tiles-reference')).getAllByTestId('sound-tile');
    const mine = within(screen.getByTestId('tiles-try')).getAllByTestId('sound-tile');
    expect(ref.map((t) => t.textContent)).toEqual(['ç', 'ɪ', 'n']);
    expect(mine.map((t) => t.getAttribute('data-tone'))).toEqual(['weak', 'near', 'clear']);
    expect(mine[0]!.textContent).toBe('ç30');
    expect(screen.queryByTestId('dual-wave')).toBeNull();
    const rows = screen.getAllByRole('list');
    expect(rows[0]).toBe(screen.getByTestId('tiles-reference'));
  });

  it('the tile width follows the sound’s length, with a floor', () => {
    expect(growOf({ symbol: 'n', atMs: 0, durationMs: 200, weak: false })).toBe(200);
    expect(growOf({ symbol: 'ɪ', atMs: 0, durationMs: 10, weak: false })).toBe(60);
    expect(toneOf({ symbol: 'x', atMs: 0, durationMs: 1, weak: true })).toBe('weak');
    expect(toneOf({ symbol: 'x', atMs: 0, durationMs: 1, weak: false })).toBe('plain');
  });

  it('a click on a row’s name plays it', () => {
    const onPlay = vi.fn();
    show({ onPlay });
    fireEvent.click(screen.getByTestId('wave-try'));
    expect(onPlay).toHaveBeenCalledWith('try');
  });

  it('switches to the wave, and keeps the choice on the device', () => {
    const first = show();
    fireEvent.click(screen.getByRole('button', { name: 'Wave' }));
    expect(screen.getByTestId('dual-wave')).toBeTruthy();
    expect(window.localStorage.getItem('ssz:pronunciation:word-view')).toBe('wave');
    first.unmount();
    show();
    expect(screen.getByTestId('dual-wave')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sounds' }));
    expect(screen.getByTestId('sound-tiles')).toBeTruthy();
  });

  it('shows only the views there is data for, and no switch for one', () => {
    const noMarks = (t: WaveTrack): WaveTrack => ({ ...t, marks: [] });
    expect(viewsOf({ reference: reference, attempt })).toEqual(['sounds', 'wave']);
    expect(viewsOf({ reference: noMarks(reference), attempt: noMarks(attempt) })).toEqual(['wave']);
    show({ reference: noMarks(reference), attempt: noMarks(attempt) });
    expect(screen.getByTestId('dual-wave')).toBeTruthy();
    expect(screen.queryByTestId('word-view-switch')).toBeNull();
    cleanup();
    show({ reference: { ...reference, peaks: [] }, attempt: { ...attempt, peaks: [] } });
    expect(screen.getByTestId('sound-tiles')).toBeTruthy();
    expect(screen.queryByTestId('word-view-switch')).toBeNull();
  });

  it('a stored choice with no data behind it falls back on the view that has some', () => {
    window.localStorage.setItem('ssz:pronunciation:word-view', 'sounds');
    show({ reference: { ...reference, marks: [] }, attempt: { ...attempt, marks: [] } });
    expect(screen.getByTestId('dual-wave')).toBeTruthy();
  });

  it('a tile opens its sound’s card only when the server named the sound', () => {
    const onOpenSound = vi.fn();
    const named: WaveTrack = {
      ...attempt,
      marks: [{ ...attempt.marks[0]!, atomId: 'nb:kj' }, attempt.marks[1]!],
    };
    show({ attempt: named, onOpenSound });
    const tiles = within(screen.getByTestId('tiles-try')).getAllByTestId('sound-tile');
    expect(within(tiles[1]!).queryByRole('button')).toBeNull();
    fireEvent.click(within(tiles[0]!).getByRole('button'));
    expect(onOpenSound).toHaveBeenCalledWith('nb:kj');
  });

  it('groups the tiles by syllable only when every sound knows its own (F3b)', () => {
    const marks = [
      { ...reference.marks[0]!, syllable: 0 },
      { ...reference.marks[1]!, syllable: 0 },
      { ...reference.marks[2]!, syllable: 1 },
    ];
    expect([0, 1, 2].map((i) => startsSyllable(marks, i))).toEqual([false, false, true]);
    expect(
      [0, 1, 2].map((i) => startsSyllable([marks[0]!, marks[1]!, reference.marks[2]!], i)),
    ).toEqual([false, false, false]);
    show({ reference: { ...reference, marks } });
    const tiles = within(screen.getByTestId('tiles-reference')).getAllByTestId('sound-tile');
    expect(tiles.map((t) => t.hasAttribute('data-syllable-start'))).toEqual([false, false, true]);
  });

  it('a named tile opens the theory on its sound’s tab, the card a link away (Ф6 / T3)', () => {
    const open = vi.fn();
    vi.stubGlobal('open', open);
    const named: WaveTrack = { ...attempt, marks: [{ ...attempt.marks[0]!, atomId: 'nb:kj' }] };
    show({ attempt: named });
    fireEvent.click(within(screen.getByTestId('tiles-try')).getByRole('button'));
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByTestId('theory-frame').getAttribute('src')).toMatch(
      /\/en\.html#konsonanter$/,
    );
    expect(screen.getByTestId('theory-card-link').getAttribute('href')).toBe(
      '/en/student/pronunciation/sound/nb%3Akj',
    );
    vi.unstubAllGlobals();
  });

  it('a tile of a sound the theory does not name opens its card in a new tab', () => {
    const open = vi.fn();
    vi.stubGlobal('open', open);
    const named: WaveTrack = { ...attempt, marks: [{ ...attempt.marks[0]!, atomId: 'nb:ng' }] };
    show({ attempt: named });
    fireEvent.click(within(screen.getByTestId('tiles-try')).getByRole('button'));
    expect(open).toHaveBeenCalledWith(
      '/en/student/pronunciation/sound/nb%3Ang',
      '_blank',
      'noopener',
    );
    expect(screen.queryByTestId('theory-dialog')).toBeNull();
    vi.unstubAllGlobals();
  });
});
