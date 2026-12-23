import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { UnitContentsResult } from '@/features/learning';
import { enMessages } from '@/lib/i18n/messages';

vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('../hooks/use-grammar-rule-links', () => ({
  useGrammarRuleLinks: () => new Map([['rule-1', '/student/courses/c/u/rule-item']]),
}));

const { RelatedMaterial } = await import('./related-material');

const item = (id: string, contentId: string, title: string | null) => ({
  id,
  contentId,
  contentType: 'EXERCISE',
  title,
});

const CONTENTS = {
  moduleId: 'unit-1',
  sections: [],
  ungroupedItems: [item('i1', 'ex-1', 'Butikken'), item('i2', 'ex-other', 'Elsewhere')],
} as unknown as UnitContentsResult;

function renderRelated(answers: Record<string, unknown>, kind: 'text' | 'rule' = 'text') {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve(new Response(JSON.stringify(answers[url.split('?')[0]!] ?? []))),
    ),
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <RelatedMaterial
          kind={kind}
          materialId="m-1"
          contents={CONTENTS}
          courseId="c"
          unitId="unit-1"
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('RelatedMaterial', () => {
  it('names the grammar of a text, linked where the rule is in the course', async () => {
    renderRelated({
      '/api/content/lessons/m-1/grammar-examples': [
        { atomId: 'a', title: 'Passive', broken: false, rules: [{ ruleId: 'rule-1' }] },
        { atomId: 'b', title: 'Inversion', broken: false, rules: [{ ruleId: 'rule-9' }] },
      ],
    });

    expect(await screen.findByRole('link', { name: 'Passive' })).toHaveAttribute(
      'href',
      '/student/courses/c/u/rule-item',
    );
    expect(screen.getByText('Inversion')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Inversion' })).not.toBeInTheDocument();
  });

  it('links the exercises of a rule that stand in this unit, and no other', async () => {
    renderRelated({ '/api/content/grammar-rules/m-1/pool': [{ exerciseId: 'ex-1' }] }, 'rule');

    expect(await screen.findByRole('link', { name: 'Butikken' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Elsewhere' })).not.toBeInTheDocument();
  });
});
