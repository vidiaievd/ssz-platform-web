// @vitest-environment node

import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/test/msw/server';

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: vi.fn(() => ({ value: 'test-token' })),
    set: vi.fn(),
    delete: vi.fn(),
  }),
  headers: async () => new Headers(),
}));

const { saveTutorStepAction } =
  await import('./save-prefs-step');

const VALID_TUTOR_INPUT = {
  teachingLanguages: [{ code: 'nb', proficiency: 'FLUENT' as const }],
  hourlyRate: null,
  specializations: [],
};

const EMPTY_TUTOR_INPUT = {
  teachingLanguages: [],
  hourlyRate: null,
  specializations: [],
};

describe('saveTutorStepAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    server.use(
      http.post('http://profile.test/api/v1/profiles/me/teaching', () => HttpResponse.json({}, { status: 201 })),
      http.post('http://profile.test/api/v1/profiles/me/teaching/languages', () => new HttpResponse(null, { status: 204 })),
    );
  });

  it('POSTs to create the tutor profile on success', async () => {
    let method = '';
    server.use(
      http.post('http://profile.test/api/v1/profiles/me/tutor', ({ request }) => {
        method = request.method;
        return HttpResponse.json({}, { status: 201 });
      }),
    );

    const result = await saveTutorStepAction(VALID_TUTOR_INPUT);

    expect(result.ok).toBe(true);
    expect(method).toBe('POST');
  });

  it('falls back to PATCH when POST returns 409 (profile already exists)', async () => {
    const methods: string[] = [];
    server.use(
      http.post('http://profile.test/api/v1/profiles/me/tutor', () => {
        methods.push('POST');
        return HttpResponse.json({ title: 'Conflict' }, { status: 409 });
      }),
      http.patch('http://profile.test/api/v1/profiles/me/tutor', () => {
        methods.push('PATCH');
        return HttpResponse.json({}, { status: 200 });
      }),
    );

    const result = await saveTutorStepAction(VALID_TUTOR_INPUT);

    expect(result.ok).toBe(true);
    expect(methods).toEqual(['POST', 'PATCH']);
  });

  it('propagates errors other than 409 without retrying', async () => {
    server.use(
      http.post('http://profile.test/api/v1/profiles/me/tutor', () =>
        HttpResponse.json({ title: 'Server error' }, { status: 500 }),
      ),
    );

    const result = await saveTutorStepAction(VALID_TUTOR_INPUT);

    expect(result.ok).toBe(false);
  });

  it('accepts empty teachingLanguages (step is optional)', async () => {
    server.use(
      http.post('http://profile.test/api/v1/profiles/me/tutor', () =>
        HttpResponse.json({}, { status: 201 }),
      ),
    );

    const result = await saveTutorStepAction(EMPTY_TUTOR_INPUT);

    expect(result.ok).toBe(true);
  });

  it('returns validation error for invalid proficiency level without hitting the network', async () => {
    const result = await saveTutorStepAction({
      teachingLanguages: [{ code: 'nb', proficiency: 'INVALID' as never }],
      hourlyRate: null,
      specializations: [],
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('validation');
  });

  it('writes the languages into the teaching profile the profile page reads, on the CEFR scale', async () => {
    const added: unknown[] = [];
    server.use(
      http.post('http://profile.test/api/v1/profiles/me/tutor', () => HttpResponse.json({}, { status: 201 })),
      http.post('http://profile.test/api/v1/profiles/me/teaching', () =>
        HttpResponse.json({ title: 'Conflict' }, { status: 409 }),
      ),
      http.post('http://profile.test/api/v1/profiles/me/teaching/languages', async ({ request }) => {
        added.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const result = await saveTutorStepAction({
      ...VALID_TUTOR_INPUT,
      teachingLanguages: [
        { code: 'nb', proficiency: 'NATIVE' },
        { code: 'en', proficiency: 'ADVANCED' },
      ],
    });

    expect(result.ok).toBe(true);
    expect(added).toEqual([
      { code: 'nb', level: 'C2' },
      { code: 'en', level: 'C1' },
    ]);
  });

  it('takes a language already in the teaching profile as done', async () => {
    server.use(
      http.post('http://profile.test/api/v1/profiles/me/tutor', () => HttpResponse.json({}, { status: 201 })),
      http.post('http://profile.test/api/v1/profiles/me/teaching/languages', () =>
        HttpResponse.json({ title: 'Conflict' }, { status: 409 }),
      ),
    );

    const result = await saveTutorStepAction(VALID_TUTOR_INPUT);

    expect(result.ok).toBe(true);
  });
});
