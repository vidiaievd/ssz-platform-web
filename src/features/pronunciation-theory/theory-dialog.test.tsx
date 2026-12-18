// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import common from '../../../messages/ru/Common.json';
import { TheoryButton } from './theory-button';
import { useTheory } from './theory-dialog';
import { PRONUNCIATION_THEORY_VERSION } from './version';

vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'dark' }) }));

function withIntl(ui: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="ru" messages={{ Common: common }}>
      {ui}
    </NextIntlClientProvider>,
  );
}

const frameSrc = () => screen.getByTestId('theory-frame').getAttribute('src');

function TileOpener({ atomId }: { atomId: string }) {
  const theory = useTheory();
  return (
    <>
      <button type="button" onClick={() => theory.open({ atomId, withCard: true })}>
        tile
      </button>
      {theory.element}
    </>
  );
}

describe('theory pop-up (plan 91-pronunciation, Ф6 / T3)', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('opens the page of the app language and theme on the tab of the sound', async () => {
    withIntl(<TheoryButton atomId="nb:tone" named />);
    const button = screen.getByRole('button', { name: 'Теория: Тонемы' });
    await userEvent.click(button);
    expect(screen.getByRole('dialog', { name: 'Теория произношения' })).toBeTruthy();
    expect(frameSrc()).toBe(
      `/pronunciation-theory/${PRONUNCIATION_THEORY_VERSION}/ru.html?theme=dark#tonemer`,
    );
    // Opened from the card itself: no link back to it.
    expect(screen.queryByTestId('theory-card-link')).toBeNull();
  });

  it('without a sound opens on the first tab, then where the learner left it', async () => {
    withIntl(<TheoryButton />);
    await userEvent.click(screen.getByRole('button', { name: 'Теория' }));
    expect(frameSrc()).toMatch(/#vokaler$/);
    // The learner moves to «Чтение» inside the page; jsdom does not load the iframe, so the hash is set by hand.
    const frame = screen.getByTestId('theory-frame') as HTMLIFrameElement;
    frame.contentWindow!.location.hash = '#lesing';
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByTestId('theory-dialog')).toBeNull();
    expect(window.localStorage.getItem('ssz:pronunciation:theory-tab')).toBe('lesing');
    await userEvent.click(screen.getByRole('button', { name: 'Теория' }));
    expect(frameSrc()).toMatch(/#lesing$/);
  });

  it('Escape pressed inside the page closes the pop-up too', async () => {
    withIntl(<TheoryButton />);
    await userEvent.click(screen.getByRole('button', { name: 'Теория' }));
    const frame = screen.getByTestId('theory-frame') as HTMLIFrameElement;
    fireEvent.load(frame);
    frame.contentWindow!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await waitFor(() => expect(screen.queryByTestId('theory-dialog')).toBeNull());
  });

  it('a sound tile offers the sound card beside the theory', async () => {
    withIntl(<TileOpener atomId="nb:kj" />);
    await userEvent.click(screen.getByRole('button', { name: 'tile' }));
    expect(frameSrc()).toMatch(/#konsonanter$/);
    expect(screen.getByTestId('theory-card-link').getAttribute('href')).toBe(
      '/ru/student/pronunciation/sound/nb%3Akj',
    );
  });
});
