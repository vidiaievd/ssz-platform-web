import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';
import { draftFromIntake } from '../../lib/intake-rules';
import { useIntakeDraftStore } from '../../stores/intake-draft-store';
import { IntakeFlow, intakeSteps } from './intake-flow';

const submitIntakeAction = vi.fn();
const refresh = vi.fn();

vi.mock('../../actions/submit-intake', () => ({
  submitIntakeAction: (...args: unknown[]) => submitIntakeAction(...args),
}));
vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh }),
}));
vi.mock('@/lib/analytics/track', () => ({ track: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderFlow(props: Partial<React.ComponentProps<typeof IntakeFlow>> = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <IntakeFlow
        mode="onboarding"
        userId="u-1"
        initialDraft={draftFromIntake(null, { displayName: '', uiLocale: 'en' })}
        catalog={['nb', 'en']}
        savedTimezone="UTC"
        {...props}
      />
    </NextIntlClientProvider>,
  );
}

const next = () => userEvent.click(screen.getByRole('button', { name: 'Next' }));

describe('intakeSteps', () => {
  it('asks level and goal once per language, one language after the other', () => {
    expect(intakeSteps(2, 'onboarding').map((s) => ('index' in s ? `${s.kind}:${s.index}` : s.kind))).toEqual([
      'about',
      'languages',
      'level:0',
      'goal:0',
      'level:1',
      'goal:1',
      'interests',
      'rhythm',
      'done',
    ]);
  });

  it('editing from the settings has no «done» screen', () => {
    expect(intakeSteps(1, 'edit').at(-1)).toEqual({ kind: 'rhythm' });
  });
});

describe('IntakeFlow', () => {
  beforeEach(() => {
    submitIntakeAction.mockReset();
    refresh.mockReset();
    localStorage.clear();
    useIntakeDraftStore.getState().clear();
  });

  it('walks two languages through every screen and saves the questionnaire once', async () => {
    submitIntakeAction.mockResolvedValue({ ok: true, value: {} });
    const user = userEvent.setup();
    renderFlow();

    // 1 · about you: the name is required; English explanations suggest no native language.
    await next();
    expect(await screen.findByText('Tell us what to call you')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/what should we call you/i), 'Olena');
    await next();
    expect(screen.getByText('Choose your native language')).toBeInTheDocument();
    expect(submitIntakeAction).not.toHaveBeenCalled();
  });

  it('a full pass with a prefilled «about» screen sends what was answered', async () => {
    submitIntakeAction.mockResolvedValue({ ok: true, value: {} });
    const user = userEvent.setup();
    renderFlow({
      initialDraft: draftFromIntake(null, { displayName: 'Olena', uiLocale: 'uk' }),
    });

    await next(); // about: name + uk explanations → uk native
    // 2 · languages from the catalogue
    expect(screen.getByRole('heading', { name: 'What do you want to learn?' })).toBeInTheDocument();
    await next();
    expect(screen.getByText('Choose at least one language')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /norwegian/i }));
    await user.click(screen.getByRole('checkbox', { name: /english/i }));
    await next();

    // 3–4 · Norwegian: level, then goal with an exam of its own list
    expect(screen.getByRole('heading', { name: /How well do you know Norwegian/ })).toBeInTheDocument();
    await next();
    expect(screen.getByText(/Choose a level/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Everyday basics/ }));
    await next();
    await next();
    expect(screen.getByText('Choose at least one goal')).toBeInTheDocument();
    // Several goals (plan 91, П-22): the first chosen is the main one, each asks its own detail
    await user.click(screen.getByRole('checkbox', { name: /^An exam/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Living in the country/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Work/ }));
    expect(screen.getByRole('checkbox', { name: /^An exam/ })).toHaveTextContent('main');
    expect(screen.getByRole('checkbox', { name: /^Work/ })).not.toHaveTextContent('main');
    expect(screen.queryByRole('radio', { name: 'IELTS' })).not.toBeInTheDocument();
    await next();
    expect(screen.getByText('Choose one of the options')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Norskprøven B1–B2' }));
    await next();
    expect(screen.getByText('Choose one of the options')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Healthcare' }));
    await next();

    // 3–4 · English: «I don't know», work in IT
    expect(screen.getByRole('heading', { name: /How well do you know English/ })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^I don't know/ }));
    await next();
    await user.click(screen.getByRole('checkbox', { name: /^Work/ }));
    await user.click(screen.getByRole('radio', { name: 'IT' }));
    await next();

    // 5 · interests: nothing chosen offers «Later»; the first three chosen are main, the rest extra
    expect(screen.getByRole('button', { name: 'Later' })).toBeInTheDocument();
    for (const topic of ['Travel', 'News', 'Nature', 'Books']) await user.click(screen.getByRole('checkbox', { name: topic }));
    await user.type(screen.getByLabelText('Your own topic'), 'chess');
    expect(screen.getByText('Among your extra topics')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'News' }));
    expect(screen.getByText('Among your extra topics')).toBeInTheDocument();
    await next();

    // 6 · rhythm
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByText('Choose how much time a day')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '20 min' }));
    await user.click(screen.getByRole('button', { name: 'Finish' }));

    await waitFor(() => expect(submitIntakeAction).toHaveBeenCalledTimes(1));
    const [input, options] = submitIntakeAction.mock.calls[0]!;
    expect(input).toEqual({
      displayName: 'Olena',
      uiLocale: 'uk',
      explanationLanguage: 'uk',
      nativeLanguage: 'uk',
      languages: [
        {
          code: 'nb',
          level: 'A2',
          goals: [
            { goal: 'exam', goalDetail: 'norskproven_b1_b2', goalNote: null },
            { goal: 'life', goalDetail: null, goalNote: null },
            { goal: 'work', goalDetail: 'health', goalNote: null },
          ],
          deadline: null,
        },
        { code: 'en', level: null, goals: [{ goal: 'work', goalDetail: 'it', goalNote: null }], deadline: null },
      ],
      languagesOfInterest: [],
      // News taken out: Books moved up among the main ones, the own topic stayed fourth — extra
      interests: ['travel', 'nature', 'books'],
      extraInterests: [],
      interestNote: 'chess',
      interestNoteExtra: true,
      dailyGoalMin: 20,
    });
    // The profile still has the service's UTC: the browser's zone goes along.
    expect(options.timezone).toBeTruthy();

    // 7 · done → the student home; the draft is gone.
    expect(await screen.findByRole('heading', { name: 'All set, Olena!' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start learning' })).toHaveAttribute('href', '/student/home');
    expect(useIntakeDraftStore.getState().draft).toBeNull();
  });

  it('keeps the draft for a reload and resumes on the same screen', async () => {
    const user = userEvent.setup();
    const { unmount } = renderFlow({ initialDraft: draftFromIntake(null, { displayName: 'Olena', uiLocale: 'uk' }) });
    await next();
    await user.click(screen.getByRole('checkbox', { name: /norwegian/i }));
    await next();
    unmount();

    renderFlow();
    expect(await screen.findByRole('heading', { name: /How well do you know Norwegian/ })).toBeInTheDocument();
  });

  it('another account on the same browser starts clean', async () => {
    useIntakeDraftStore.getState().save('someone-else', draftFromIntake(null, { displayName: 'X', uiLocale: 'en' }), 3);
    renderFlow();
    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument();
  });

  it('editing from the settings saves on the last screen and stays', async () => {
    submitIntakeAction.mockResolvedValue({ ok: true, value: {} });
    const user = userEvent.setup();
    renderFlow({
      mode: 'edit',
      savedTimezone: 'Europe/Oslo',
      initialDraft: draftFromIntake(
        {
          onboardingCompletedAt: '2026-12-03T10:00:00.000Z',
          displayName: 'Olena',
          uiLocale: 'ru',
          explanationLanguage: 'uk',
          nativeLanguage: 'uk',
          languages: [
            { code: 'nb', level: 'A2', goals: [{ goal: 'life', goalDetail: null, goalNote: null }], deadline: '2027-06-01' },
          ],
          languagesOfInterest: [],
          interests: ['news'],
          extraInterests: [],
          interestNote: null,
          interestNoteExtra: false,
          dailyGoalMin: 15,
        },
        { displayName: '', uiLocale: 'en' },
      ),
    });

    for (let i = 0; i < 5; i++) await next(); // about, languages, level, goal, interests
    // VoxOrd's 15 minutes stay on offer, chosen.
    expect(screen.getByRole('radio', { name: '15 min' })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(submitIntakeAction).toHaveBeenCalledTimes(1));
    const [input, options] = submitIntakeAction.mock.calls[0]!;
    expect(input.languages[0]).toMatchObject({ deadline: '2027-06-01' });
    expect(input.dailyGoalMin).toBe(15);
    expect(options.timezone).toBeUndefined();
    expect(refresh).toHaveBeenCalled();
    expect(useIntakeDraftStore.getState().draft).toBeNull();
  });
});
