import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';

import { renderWithProviders } from '@/test/render';
import { WorkspaceSwitcher } from './workspace-switcher';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('../api/use-workspaces', () => ({
  useWorkspaces: () => ({ data: { contexts: [] }, isLoading: false, isError: false }),
  useActivateWorkspace: () => ({ mutate: vi.fn() }),
  contextToUrl: () => '/',
}));

describe('WorkspaceSwitcher', () => {
  it('names the tutor workspace when the list of contexts has none', () => {
    renderWithProviders(<WorkspaceSwitcher activeContextKey="private_tutor" />);
    expect(screen.getByText('Private tutor')).toBeInTheDocument();
  });

  it('draws nothing for another context that is not listed', () => {
    const { container } = renderWithProviders(<WorkspaceSwitcher activeContextKey="student" />);
    expect(container).toBeEmptyDOMElement();
  });
});
