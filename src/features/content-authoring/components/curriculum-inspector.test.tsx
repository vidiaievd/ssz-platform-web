import { render, screen, fireEvent, act } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';

import type { CurriculumTreeItemNode, CurriculumTreeModuleNode } from '@/features/content/types';

import type { CurriculumTreeSelection } from '../types';

vi.mock('../actions/container', () => ({
  renameContainerAction: vi.fn(),
  setContainerLearningGoalsAction: vi.fn(),
  setContainerTitleEnAction: vi.fn(),
}));
vi.mock('../actions/section', () => ({ renameSectionAction: vi.fn() }));
vi.mock('../actions/rename-item', () => ({ renameItemAction: vi.fn() }));
vi.mock('../actions/container-item', () => ({ assignItemSectionAction: vi.fn() }));
// Fetches the container's sections through react-query; the inspector's job is
// only to hand it the container and section the row belongs to.
vi.mock('./section-assign-select', () => ({
  SectionAssignSelect: ({
    containerId,
    containerItemId,
    sectionId,
  }: {
    containerId: string;
    containerItemId: string;
    sectionId?: string | null;
  }) => (
    <div
      data-testid="section-select"
      data-container={containerId}
      data-item={containerItemId}
      data-section={sectionId ?? ''}
    />
  ),
}));
// Pulls in the publish server action, which cannot be imported client-side.
vi.mock('./module-publish-block', () => ({ ModulePublishBlock: () => null }));
// Counts the module through react-query; what the inspector owes it is the
// container id of the node in hand, which is what this stub records.
vi.mock('./module-coverage-tab', () => ({
  ModuleCoverageTab: ({ containerId }: { containerId: string }) => (
    <div data-testid="coverage-strip" data-container={containerId} />
  ),
}));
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

const { CurriculumInspector } = await import('./curriculum-inspector');
const { renameContainerAction, setContainerLearningGoalsAction, setContainerTitleEnAction } =
  await import('../actions/container');
const { renameSectionAction } = await import('../actions/section');
const { renameItemAction } = await import('../actions/rename-item');

function renderInspector(
  selection: CurriculumTreeSelection | null,
  onChanged = vi.fn(),
  onDelete = vi.fn(),
) {
  render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <CurriculumInspector
        selection={selection}
        courseContainerId="course-1"
        workspaceId="my-school"
        onChanged={onChanged}
        onDelete={onDelete}
      />
    </NextIntlClientProvider>,
  );
  return onChanged;
}

function moduleNode(overrides: Partial<CurriculumTreeModuleNode> = {}): CurriculumTreeModuleNode {
  return {
    id: 'item-module-1',
    containerId: 'module-1',
    versionId: 'module-version-1',
    title: 'Samfunn og kultur',
    titleEn: null,
    learningGoals: [],
    position: 0,
    isRequired: true,
    sections: [],
    publishState: 'draft',
    ungroupedItems: [],
    ...overrides,
  };
}

function itemNode(overrides: Partial<CurriculumTreeItemNode> = {}): CurriculumTreeItemNode {
  return {
    id: 'item-1',
    itemType: 'lesson',
    refId: 'lesson-1',
    title: 'En vanlig arbeidsdag',
    position: 0,
    isRequired: true,
    lessonKind: 'text',
    state: 'published',
    isLive: true,
    pendingChange: null,
    durationMinutes: null,
    xpReward: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.mocked(renameContainerAction).mockReset();
  vi.mocked(renameSectionAction).mockReset();
  vi.mocked(setContainerTitleEnAction).mockReset();
  vi.mocked(renameItemAction).mockReset();
});

function itemSelection(
  item: CurriculumTreeItemNode,
  extra: { sectionTitle?: string | null; sectionId?: string | null; containerId?: string } = {},
): CurriculumTreeSelection {
  return {
    kind: 'item',
    item,
    sectionTitle: extra.sectionTitle ?? null,
    sectionId: extra.sectionId ?? null,
    // The module that places the row, not the course the tree was opened on.
    containerId: extra.containerId ?? 'module-1',
  };
}

describe('CurriculumInspector', () => {
  it('shows the empty-selection prompt when nothing is selected', () => {
    renderInspector(null);
    expect(
      screen.getByText('Select an item to inspect and edit its settings.'),
    ).toBeInTheDocument();
  });

  it('shows level contextual help with an editable title', () => {
    renderInspector({
      kind: 'level',
      level: { id: 'level-a1', title: 'A1 — Beginner', position: 0, modules: [], items: [] },
    });
    expect(screen.getByDisplayValue('A1 — Beginner')).toBeInTheDocument();
    expect(
      screen.getByText('Levels group modules and map to CEFR bands students see in the reader.'),
    ).toBeInTheDocument();
  });

  it('shows a plain (non-editable) title for the single-level placeholder (no level id)', () => {
    renderInspector({
      kind: 'level',
      level: { id: null, title: 'All content', position: 0, modules: [], items: [] },
    });
    expect(screen.getByText('All content')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows module title and its editable English subtitle', () => {
    renderInspector({ kind: 'module', module: moduleNode({ titleEn: 'Society and culture' }) });
    expect(screen.getByDisplayValue('Samfunn og kultur')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Society and culture')).toBeInTheDocument();
  });

  it("sums a module's blocks into an estimated duration, and counts them", () => {
    renderInspector({
      kind: 'module',
      module: moduleNode({
        sections: [
          {
            id: 'section-1',
            title: 'Read',
            position: 0,
            items: [itemNode({ id: 'i-1', durationMinutes: 6 })],
          },
        ],
        ungroupedItems: [itemNode({ id: 'i-2', durationMinutes: 4 })],
      }),
    });

    expect(screen.getByText('10 min')).toBeInTheDocument();
    // Two blocks across one section plus the ungrouped bucket.
    expect(screen.getByText('Blocks').parentElement).toHaveTextContent('2');
  });

  it('reads the module code the panel derives from its place, and offers no stub fields', () => {
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <CurriculumInspector
          selection={{ kind: 'module', module: moduleNode() }}
          courseContainerId="course-1"
          workspaceId="my-school"
          onChanged={vi.fn()}
          onDelete={vi.fn()}
          moduleCode="2C"
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Code').parentElement).toHaveTextContent('2C');
    expect(screen.queryByLabelText(/not available yet/)).toBeNull();
    // Decided against rather than still to come (plan 76, B5): no switch for them.
    expect(screen.queryByText('Homework by default')).toBeNull();
    expect(screen.queryByText('Include in SRS')).toBeNull();
  });

  it('counts what the whole course trains, whatever is selected', () => {
    // Nothing is counted per module or per exercise, so the tab says the same
    // thing for a module as for no selection at all.
    renderInspector({ kind: 'module', module: moduleNode() });

    // A tab away from the form, and the form is what opens: the numbers are for
    // reading, the fields are what the author came to change (plan 64, phase 3).
    expect(screen.queryByTestId('coverage-strip')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Coverage' }));
    expect(screen.getByTestId('coverage-strip')).toHaveAttribute('data-container', 'course-1');
  });

  it('keeps the form on screen while the numbers are a tab away', () => {
    renderInspector({ kind: 'module', module: moduleNode() });

    expect(screen.getByLabelText('Learning goals')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Coverage' }));
    expect(screen.queryByLabelText('Learning goals')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Fields' }));
    expect(screen.getByLabelText('Learning goals')).toBeInTheDocument();
  });

  it("deletes the selected module through the panel's confirmation", () => {
    const onDelete = vi.fn();
    renderInspector(
      { kind: 'module', module: moduleNode({ ungroupedItems: [itemNode({ id: 'i-1' })] }) },
      vi.fn(),
      onDelete,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(onDelete).toHaveBeenCalledWith({
      kind: 'module',
      id: 'item-module-1',
      title: 'Samfunn og kultur',
      blockCount: 1,
    });
  });

  it('shows lesson metadata: type label, duration, xp and state', () => {
    renderInspector(
      itemSelection(itemNode({ durationMinutes: 6, xpReward: 10 }), {
        sectionTitle: 'Reinforce & read',
      }),
    );
    expect(screen.getByText('En vanlig arbeidsdag')).toBeInTheDocument();
    expect(screen.getByText('6 min')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('Students see this')).toBeInTheDocument();
    // Twice: the kind above the title, and the (unchangeable) block-type field.
    expect(screen.getAllByText(/Reading/)).toHaveLength(2);
  });

  it('renames the material a block points at, addressing the module that holds it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(renameItemAction).mockResolvedValue({ ok: true, value: undefined } as never);
    const onChanged = renderInspector(itemSelection(itemNode()));

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'En travel dag' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });

    expect(renameItemAction).toHaveBeenCalledWith(
      'lesson',
      'lesson-1',
      'module-1',
      'En travel dag',
    );
    expect(onChanged).toHaveBeenCalled();
    vi.useRealTimers();
  });

  // Plan 39, B8: an exercise's title is optional. The field holds only what the
  // author wrote; the label the row falls back to is the placeholder.
  it('names an unnamed exercise, its fallback label standing in as the placeholder', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(renameItemAction).mockResolvedValue({ ok: true, value: undefined } as never);
    renderInspector(
      itemSelection(
        itemNode({ itemType: 'exercise', refId: 'exercise-1', title: 'Gap fill', ownTitle: null }),
      ),
    );

    const field = screen.getByLabelText('Title');
    expect(field).toHaveValue('');
    expect(field).toHaveAttribute('placeholder', 'Gap fill');

    fireEvent.change(field, { target: { value: 'Kjønn på substantiv' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });

    expect(renameItemAction).toHaveBeenCalledWith(
      'exercise',
      'exercise-1',
      'module-1',
      'Kjønn på substantiv',
    );
    vi.useRealTimers();
  });

  it('clears an exercise title when the field is saved blank', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(renameItemAction).mockResolvedValue({ ok: true, value: undefined } as never);
    renderInspector(
      itemSelection(
        itemNode({
          itemType: 'exercise',
          refId: 'exercise-1',
          title: 'Kjønn på substantiv',
          ownTitle: 'Kjønn på substantiv',
        }),
      ),
    );

    const field = screen.getByLabelText('Title');
    expect(field).toHaveValue('Kjønn på substantiv');
    fireEvent.change(field, { target: { value: '' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });

    expect(renameItemAction).toHaveBeenCalledWith('exercise', 'exercise-1', 'module-1', '');
    vi.useRealTimers();
  });

  it('shows no row-level check settings, points or visibility switch on any block', () => {
    // They live in the exercise document (plan 76, Q4) or are what publishing
    // decides (B2); the inspector used to draw them as unmovable stubs.
    const { unmount } = render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <CurriculumInspector
          selection={itemSelection(itemNode({ itemType: 'exercise', refId: 'exercise-1' }))}
          courseContainerId="course-1"
          workspaceId="my-school"
          onChanged={vi.fn()}
          onDelete={vi.fn()}
        />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByText('Auto-grade')).toBeNull();
    expect(screen.queryByText('Points')).toBeNull();
    expect(screen.queryByText(/not available yet/)).toBeNull();
    unmount();

    renderInspector(itemSelection(itemNode()));
    expect(screen.queryByText('Visible to students')).toBeNull();
    expect(screen.queryByLabelText(/not available yet/)).toBeNull();
  });

  it('reads the publish state of a block without offering to switch it', () => {
    renderInspector(itemSelection(itemNode({ isLive: true, pendingChange: null })));

    const segment = screen.getByTestId('publish-state-segment');
    expect(segment).toHaveAccessibleName('Publish state: Published');
    expect(segment.querySelector('button, [role="button"], [tabindex]')).toBeNull();
  });

  it('points the section select and the editor link at the container that places the row', () => {
    renderInspector(itemSelection(itemNode(), { sectionId: 'section-1', containerId: 'module-7' }));

    const select = screen.getByTestId('section-select');
    expect(select).toHaveAttribute('data-container', 'module-7');
    expect(select).toHaveAttribute('data-section', 'section-1');
    // The editor opens under the course, where the level's grammar rules can be read.
    expect(screen.getByRole('link', { name: 'Open editor' })).toHaveAttribute(
      'href',
      '/w/my-school/content/course-1/lessons/item-1',
    );
  });

  it('says an item is awaiting publish when the live version does not place it', () => {
    renderInspector(
      // Variant published, item not live: exactly the case the old badge lied about.
      itemSelection(itemNode({ isLive: false, durationMinutes: 6, xpReward: 10 }), {
        sectionTitle: 'Reinforce & read',
      }),
    );

    expect(screen.getByText('Awaiting publish')).toBeInTheDocument();
    expect(screen.queryByText('Students see this')).not.toBeInTheDocument();
  });

  it('shows a placeholder dash for missing duration/xp', () => {
    renderInspector(
      itemSelection(
        itemNode({
          id: 'item-2',
          itemType: 'vocabulary_list',
          refId: 'vocab-1',
          title: 'Ord 1',
          lessonKind: null,
          state: null,
          isLive: false,
        }),
      ),
    );
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
  });

  describe('renaming', () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => vi.useRealTimers());

    it('renames a level when save is pressed and reports the change', async () => {
      vi.mocked(renameSectionAction).mockResolvedValue({ ok: true, value: undefined } as never);
      const onChanged = renderInspector({
        kind: 'level',
        level: { id: 'level-a1', title: 'A1 — Beginner', position: 0, modules: [], items: [] },
      });

      fireEvent.change(screen.getByDisplayValue('A1 — Beginner'), {
        target: { value: 'A1 — Nybegynner' },
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      });

      expect(renameSectionAction).toHaveBeenCalledWith('course-1', 'level-a1', 'A1 — Nybegynner');
      expect(onChanged).toHaveBeenCalled();
    });

    it('renames a module when save is pressed and reports the change', async () => {
      vi.mocked(renameContainerAction).mockResolvedValue({ ok: true, value: undefined } as never);
      const onChanged = renderInspector({ kind: 'module', module: moduleNode() });

      fireEvent.change(screen.getByDisplayValue('Samfunn og kultur'), {
        target: { value: 'Samfunn' },
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      });

      expect(renameContainerAction).toHaveBeenCalledWith('module-1', 'Samfunn');
      expect(onChanged).toHaveBeenCalled();
    });

    it('creates the English subtitle when the module has none', async () => {
      vi.mocked(setContainerTitleEnAction).mockResolvedValue({
        ok: true,
        value: undefined,
      } as never);
      renderInspector({ kind: 'module', module: moduleNode({ titleEn: null }) });

      fireEvent.change(screen.getByLabelText('Title (English)'), {
        target: { value: 'Society and culture' },
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Save subtitle' }));
      });

      // `false` is the create-vs-update decision: the tree reports null when no
      // localization row exists for the module.
      expect(setContainerTitleEnAction).toHaveBeenCalledWith(
        'module-1',
        'Society and culture',
        false,
      );
    });

    it("shows the module's learning goals one per line", () => {
      renderInspector({
        kind: 'module',
        module: moduleNode({ learningGoals: ['Bestille mat', 'Spørre om prisen'] }),
      });

      expect(screen.getByLabelText('Learning goals')).toHaveValue('Bestille mat\nSpørre om prisen');
    });

    it('saves the goals as a list, trimmed and without blank lines', async () => {
      vi.mocked(setContainerLearningGoalsAction).mockResolvedValue({
        ok: true,
        value: undefined,
      } as never);
      const onChanged = renderInspector({ kind: 'module', module: moduleNode() });

      fireEvent.change(screen.getByLabelText('Learning goals'), {
        target: { value: '  Bestille mat \n\n Spørre om prisen\n' },
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Save goals' }));
      });

      expect(setContainerLearningGoalsAction).toHaveBeenCalledWith('module-1', [
        'Bestille mat',
        'Spørre om prisen',
      ]);
      expect(screen.getByLabelText('Learning goals')).toHaveValue('Bestille mat\nSpørre om prisen');
      expect(onChanged).toHaveBeenCalled();
    });

    it('does not send a goal longer than the server keeps', async () => {
      vi.mocked(setContainerLearningGoalsAction).mockClear();
      renderInspector({ kind: 'module', module: moduleNode() });

      fireEvent.change(screen.getByLabelText('Learning goals'), {
        target: { value: 'x'.repeat(301) },
      });
      expect(screen.getByText('Each goal fits in 300 characters.')).toBeInTheDocument();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Save goals' }));
      });

      expect(setContainerLearningGoalsAction).not.toHaveBeenCalled();
    });
  });
});

// Plan 90, Q17 (a): the course is open for viewing — the fields are there to read, not to change.
describe('CurriculumInspector — a rename made elsewhere', () => {
  function view(selection: CurriculumTreeSelection) {
    return (
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <CurriculumInspector
          selection={selection}
          courseContainerId="course-1"
          workspaceId="my-school"
          onChanged={vi.fn()}
          onDelete={vi.fn()}
        />
      </NextIntlClientProvider>
    );
  }
  const exercise = (ownTitle: string | null) =>
    itemSelection(
      itemNode({ itemType: 'exercise', refId: 'exercise-1', title: ownTitle ?? 'Gap fill', ownTitle }),
    );

  it('shows a block renamed inline in the tree without reselecting it', () => {
    const { rerender } = render(view(exercise('Kjønn')));
    expect(screen.getByLabelText('Title')).toHaveValue('Kjønn');

    rerender(view(exercise('Kjønn på substantiv')));
    expect(screen.getByLabelText('Title')).toHaveValue('Kjønn på substantiv');

    // An undo of the first naming clears the title; the fallback is the placeholder again.
    rerender(view(exercise(null)));
    expect(screen.getByLabelText('Title')).toHaveValue('');
    expect(screen.getByLabelText('Title')).toHaveAttribute('placeholder', 'Gap fill');
  });

  it('shows a module renamed inline in the tree without reselecting it', () => {
    const { rerender } = render(view({ kind: 'module', module: moduleNode() }));
    rerender(view({ kind: 'module', module: moduleNode({ title: 'Samfunn' }) }));
    expect(screen.getByDisplayValue('Samfunn')).toBeInTheDocument();
  });

  it('keeps an edit in progress when the server value changes under it', () => {
    const { rerender } = render(view(exercise('Kjønn')));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Mitt utkast' } });

    rerender(view(exercise('Kjønn på substantiv')));
    expect(screen.getByLabelText('Title')).toHaveValue('Mitt utkast');
  });
});

describe('CurriculumInspector — open for viewing', () => {
  it('switches the fields off and draws no delete button', async () => {
    const { CourseReadOnlyProvider } = await import('./course-read-only');
    const onDelete = vi.fn();
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <CourseReadOnlyProvider readOnly>
          <CurriculumInspector
            selection={{ kind: 'module', module: moduleNode() }}
            courseContainerId="course-1"
            workspaceId="my-school"
            onChanged={vi.fn()}
            onDelete={onDelete}
          />
        </CourseReadOnlyProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByLabelText('Learning goals')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    // The editor is not offered at all (live check s26): a disabled button, no link.
    expect(screen.queryByRole('link', { name: /open/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open editor' })).toBeDisabled();
  });
});
