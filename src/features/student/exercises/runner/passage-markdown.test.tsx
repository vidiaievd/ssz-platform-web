import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PassageMarkdown } from './passage-markdown';

// Plan 91, finding 1.8-10: the 1A passage of a true/false table was printed raw, `>` and `**` included.
describe('PassageMarkdown', () => {
  const text = [
    'Taras leser annonsen.',
    '',
    '> **Vi ønsker at du:**',
    '> - kan SQL — det er fint om du',
    '>   har vært borti det',
    '> - trives i team',
    '',
    '**Erik:** Søk *uansett*!',
  ].join('\n');

  it('renders quotes, lists and emphasis instead of their markers', () => {
    const { container } = render(<PassageMarkdown text={text} />);

    expect(container.textContent).not.toMatch(/[>*]/);
    expect(container.querySelector('blockquote')).not.toBeNull();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'kan SQL — det er fint om du har vært borti det',
      'trives i team',
    ]);
    expect(screen.getByText('Erik:').tagName).toBe('STRONG');
    expect(screen.getByText('uansett').tagName).toBe('EM');
  });
});
