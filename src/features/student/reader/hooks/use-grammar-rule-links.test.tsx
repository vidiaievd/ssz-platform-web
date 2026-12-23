import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useGrammarRuleLinks } from './use-grammar-rule-links';

const home = vi.hoisted(() => ({ data: undefined as unknown }));

vi.mock('@/features/learning', () => ({
  learningKeys: { unitContents: (id: string) => ['unit', id] },
  useCourseHome: () => home,
}));

const contents = (moduleId: string, ruleId: string) => ({
  moduleId,
  sections: [],
  ungroupedItems: [{ id: `row-${moduleId}`, contentType: 'GRAMMAR_RULE', contentId: ruleId }],
});

function read(unitId: string, ruleIds: string[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const moduleId = url.split('/')[4]!;
      return new Response(JSON.stringify(contents(moduleId, `rule-${moduleId}`)));
    }),
  );
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useGrammarRuleLinks('course', unitId, ruleIds), { wrapper });
}

afterEach(() => vi.unstubAllGlobals());

describe('useGrammarRuleLinks', () => {
  it('links a rule in a course of one level, which has no sections', async () => {
    home.data = { levels: [], units: [{ id: 'm1' }] };
    const { result } = read('m1', ['rule-m1']);

    await waitFor(() =>
      expect(result.current.get('rule-m1')).toBe('/student/courses/course/m1/row-m1'),
    );
  });

  it('stays inside the level of the unit', async () => {
    home.data = {
      levels: [{ units: [{ id: 'm1' }] }, { units: [{ id: 'm2' }] }],
      units: [{ id: 'm1' }, { id: 'm2' }],
    };
    const { result } = read('m1', ['rule-m1', 'rule-m2']);

    await waitFor(() => expect(result.current.has('rule-m1')).toBe(true));
    expect(result.current.has('rule-m2')).toBe(false);
  });
});
