// @vitest-environment node

import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/test/msw/server';

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'ssz_at' ? { value: 'test-token' } : undefined),
    set: () => undefined,
    delete: () => undefined,
  }),
  headers: async () => new Headers(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

const { createReadAloudAction } = await import('./read-aloud');
const { createMinimalPairsAction } = await import('./minimal-pairs');
const { createInformationTransferAction } = await import('./information-transfer');
const { createInflectionTableAction } = await import('./inflection-table');
const { defaultInstructionAction } = await import('./default-instruction');
const { __resetExerciseTemplateCache } = await import('../lib/exercise-templates');

const TEMPLATES = ['read_aloud', 'minimal_pairs', 'information_transfer', 'inflection_table'].map(
  (code) => ({ id: `tpl-${code}`, code }),
);

function stubContentService(baseLanguage: string) {
  const sent: {
    body?: Record<string, unknown>;
    instruction?: Record<string, unknown>;
    item?: Record<string, unknown>;
  } = {};
  server.use(
    http.get('http://content.test/api/v1/exercise-templates', () => HttpResponse.json(TEMPLATES)),
    http.get('http://content.test/api/v1/containers/:id', () =>
      HttpResponse.json({ id: 'ctr-1', baseLanguage }),
    ),
    http.post('http://content.test/api/v1/exercises', async ({ request }) => {
      sent.body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({ exerciseId: 'ex-1' }, { status: 201 });
    }),
    http.post('http://content.test/api/v1/exercises/:id/instructions', async ({ request }) => {
      sent.instruction = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({}, { status: 201 });
    }),
    http.get('http://content.test/api/v1/containers/:id/versions', () =>
      HttpResponse.json({ items: [{ id: 'ver-1', status: 'draft' }] }),
    ),
    http.post(
      'http://content.test/api/v1/containers/:id/versions/:versionId/items',
      async ({ request }) => {
        sent.item = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ itemId: 'item-1' }, { status: 201 });
      },
    ),
  );
  return sent;
}

beforeEach(() => {
  vi.clearAllMocks();
  __resetExerciseTemplateCache();
});

describe('a new exercise is instructed in the language its course is explained in', () => {
  it.each([
    ['read aloud', createReadAloudAction, 'Прочитайте вголос.'],
    ['minimal pairs', createMinimalPairsAction, 'Послухайте й оберіть.'],
    ['information transfer', createInformationTransferAction, 'Заповніть форму.'],
    // 1.8-183: the paradigm pack is Norwegian only, so asking it for `uk` sent an empty line.
    ['inflection table', createInflectionTableAction, 'Заповніть форми слів.'],
  ])('%s', async (_name, create, line) => {
    const sent = stubContentService('uk');

    const result = await create('ctr-1', 'nb', 'A2', 'private', '');

    expect(result).toMatchObject({ ok: true, value: { itemId: 'item-1' } });
    expect(sent.body).toMatchObject({ sourceLanguage: 'uk' });
    expect(sent.instruction).toEqual({ instructionText: line });
    expect(sent.item).toMatchObject({ itemType: 'exercise', itemId: 'ex-1' });
  });

  it('gives the picker the generic line in the course language', async () => {
    stubContentService('nb');
    expect(await defaultInstructionAction('ctr-1')).toEqual({ ok: true, value: 'Løs oppgaven.' });
  });

  it('falls back to Ukrainian, what the server labels an unnamed language', async () => {
    stubContentService('');
    expect(await defaultInstructionAction('ctr-1')).toEqual({
      ok: true,
      value: 'Виконайте вправу.',
    });
  });
});
