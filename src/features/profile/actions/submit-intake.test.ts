// @vitest-environment node

import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/test/msw/server';
import type { StudentIntakeInput } from '../types/intake';

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: vi.fn(() => ({ value: 'token' })), set: vi.fn(), delete: vi.fn() }),
  headers: async () => new Headers(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const { submitIntakeAction } = await import('./submit-intake');

const INTAKE = 'http://profile.test/api/v1/profiles/me/student/intake';
const PROFILE = 'http://profile.test/api/v1/profiles/me';

const input: StudentIntakeInput = {
  displayName: 'Olena',
  uiLocale: 'ru',
  explanationLanguage: 'uk',
  nativeLanguage: 'uk',
  languages: [
    {
      code: 'nb',
      level: 'A2',
      goals: [
        { goal: 'exam', goalDetail: 'norskproven_a2_b1', goalNote: null },
        { goal: 'life', goalDetail: null, goalNote: null },
      ],
      deadline: null,
    },
  ],
  languagesOfInterest: [],
  interests: ['news'],
  extraInterests: ['books'],
  interestNote: null,
  interestNoteExtra: false,
  dailyGoalMin: 10,
};

describe('submitIntakeAction', () => {
  beforeEach(() => vi.clearAllMocks());

  it('puts the whole questionnaire in one request', async () => {
    let body: unknown;
    server.use(
      http.put(INTAKE, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...input, onboardingCompletedAt: '2026-12-03T10:00:00.000Z' });
      }),
    );

    const result = await submitIntakeAction(input);

    expect(result.ok).toBe(true);
    expect(body).toEqual(input);
  });

  it('sends the browser zone when asked; a failure there does not undo the save', async () => {
    let zone: unknown;
    server.use(
      http.put(INTAKE, () => HttpResponse.json({ ...input, onboardingCompletedAt: 'x' })),
      http.patch(PROFILE, async ({ request }) => {
        zone = ((await request.json()) as { timezone: unknown }).timezone;
        return HttpResponse.json({ message: 'down' }, { status: 503 });
      }),
    );

    const result = await submitIntakeAction(input, { timezone: 'Europe/Oslo' });

    expect(result.ok).toBe(true);
    expect(zone).toBe('Europe/Oslo');
  });

  it('accepts the invitation that brought the learner here', async () => {
    let accepted = false;
    server.use(
      http.put(INTAKE, () => HttpResponse.json({ ...input, onboardingCompletedAt: 'x' })),
      http.post('http://organization.test/api/v1/schools/invitations/inv-1/accept', () => {
        accepted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await submitIntakeAction(input, { inviteToken: 'inv-1' });

    expect(accepted).toBe(true);
  });

  it('refuses a broken questionnaire without calling the service', async () => {
    const result = await submitIntakeAction({
      ...input,
      languages: [{ ...input.languages[0]!, goals: [{ goal: 'exam', goalDetail: 'ielts', goalNote: null }] }],
    });
    expect(result.ok).toBe(false);
  });

  it('passes the service’s refusal on', async () => {
    server.use(
      http.put(INTAKE, () =>
        HttpResponse.json({ error: { code: 'LEVEL_UNKNOWN', field: 'languages[0].level' } }, { status: 422 }),
      ),
    );
    const result = await submitIntakeAction(input);
    expect(result.ok).toBe(false);
  });
});
