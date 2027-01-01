import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';

import { renderWithProviders } from '@/test/render';

import { MARKETING_FLAGS } from '../flags';
import { CourseCardGrid } from './course-card-grid';
import { faqJsonLd, FaqList } from './faq-list';
import { PlanCard } from './plan-card';
import { PlanTable } from './plan-table';
import { ProductShot } from './product-shot';

vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('PlanCard', () => {
  it('reads the price and the facts from pricing.ts', () => {
    renderWithProviders(<PlanCard plan="plus" features={['Every course in full']} />);
    const card = screen.getByRole('article', { name: 'Plus' });
    expect(within(card).getByText('kr 149')).toBeInTheDocument();
    expect(within(card).getByText('or kr 1,490 a year')).toBeInTheDocument();
    expect(within(card).getByText(/About 5 hours of audio/)).toBeInTheDocument();
    expect(within(card).getByText('VAT included')).toBeInTheDocument();
  });

  it('marks a school price as a guide for early access', () => {
    renderWithProviders(<PlanCard plan="school" features={[]} />);
    const card = screen.getByRole('article', { name: /School/ });
    expect(within(card).getByText('Early access free')).toBeInTheDocument();
    expect(within(card).getByText('excluding VAT · price after early access')).toBeInTheDocument();
    expect(within(card).getByText('Up to 100 students')).toBeInTheDocument();
  });

  it('draws a plan announced for later only while its flag is on', () => {
    const { rerender } = renderWithProviders(<PlanCard plan="exam" features={[]} />);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    rerender(
      <PlanCard plan="exam" features={[]} flags={{ ...MARKETING_FLAGS, examTrack: true }} />,
    );
    expect(screen.getByRole('article', { name: /Exam/ })).toBeInTheDocument();
  });
});

describe('PlanTable', () => {
  it('drops a hidden plan from the columns and names included cells for a screen reader', () => {
    renderWithProviders(
      <PlanTable
        caption="Learner plans"
        plans={['free', 'plus', 'exam']}
        rows={[{ feature: 'Every course', values: { free: false, plus: true, exam: true } }]}
      />,
    );
    const table = screen.getByRole('table', { name: 'Learner plans' });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(2);
    const row = within(table).getByRole('row', { name: /Every course/ });
    expect(within(row).getByText('Not included')).toBeInTheDocument();
    expect(within(row).getByText('Included')).toBeInTheDocument();
  });
});

describe('FaqList', () => {
  it('escapes «<» in its structured data', () => {
    const json = faqJsonLd([{ question: 'Q?', answer: '</script><b>' }]);
    expect(json).not.toContain('<');
    expect(JSON.parse(json).mainEntity[0].acceptedAnswer.text).toBe('</script><b>');
  });

  it('draws nothing without questions', () => {
    const { container } = renderWithProviders(<FaqList items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ProductShot', () => {
  it('stands in a placeholder named by its caption until the screen is shot', () => {
    renderWithProviders(
      <ProductShot shot="assistantAnswer" caption="An answer with the places to fix" />,
    );
    expect(
      screen.getByRole('img', { name: 'An answer with the places to fix' }),
    ).toBeInTheDocument();
  });

  it('shows a light and a dark file of a screen that is shot', () => {
    renderWithProviders(<ProductShot shot="groupProgress" caption="Progress of a group" />);
    const pictures = screen.getAllByRole('img', { name: 'Progress of a group' });
    expect(pictures.map((p) => decodeURIComponent(p.getAttribute('src') ?? ''))).toEqual([
      expect.stringContaining('/marketing/shots/en/groupProgress-light.webp'),
      expect.stringContaining('/marketing/shots/en/groupProgress-dark.webp'),
    ]);
  });
});

describe('CourseCardGrid', () => {
  it('links a course by its slug, and draws nothing without courses', () => {
    const { rerender, container } = renderWithProviders(
      <CourseCardGrid
        courses={[
          {
            id: 'c1',
            slug: 'norsk-it',
            title: 'Norsk for IT',
            targetLanguage: 'nb',
            difficultyLevel: 'B1',
          },
        ]}
      />,
    );
    expect(screen.getByRole('link', { name: /Norsk for IT/ })).toHaveAttribute(
      'href',
      '/catalogue/norsk-it',
    );
    rerender(<CourseCardGrid courses={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('says how many lessons are free, and nothing when none is (OQ-153 (б))', () => {
    const base = { slug: null, targetLanguage: 'nb', difficultyLevel: 'A2' };
    renderWithProviders(
      <CourseCardGrid
        courses={[
          { ...base, id: 'c1', title: 'Course A', freeLessonCount: 3 },
          { ...base, id: 'c2', title: 'Course B', freeLessonCount: 1 },
          { ...base, id: 'c3', title: 'Course C', freeLessonCount: 0 },
          { ...base, id: 'c4', title: 'Course D', freeLessonCount: null },
        ]}
      />,
    );
    expect(screen.getByText('3 lessons free')).toBeInTheDocument();
    expect(screen.getByText('1 lesson free')).toBeInTheDocument();
    expect(screen.queryAllByText(/free$/)).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: /Open the course/ })).toHaveLength(4);
  });
});
