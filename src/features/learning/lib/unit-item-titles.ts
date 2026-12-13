import type { UnitContentsItem, UnitContentsResult } from '../types';

/**
 * Names the untitled exercises of a unit by their template (plan 91, 1.8-72).
 *
 * The unit read model leaves `title: null` on an exercise its author did not name and sends
 * its `templateCode`; the name of the template comes in the reader's language from
 * `typeName`. An unknown template (`typeName` → null) keeps `title: null`, as before. Items
 * that carry a title are returned untouched, and so is the whole result when nothing changes.
 */
export function withTemplateTitles(
  contents: UnitContentsResult,
  typeName: (templateCode: string) => string | null,
): UnitContentsResult {
  let changed = false;
  const name = (item: UnitContentsItem): UnitContentsItem => {
    if (item.title !== null || !item.templateCode) return item;
    const title = typeName(item.templateCode);
    if (title === null) return item;
    changed = true;
    return { ...item, title };
  };
  const sections = contents.sections.map((section) => ({
    ...section,
    items: section.items.map(name),
  }));
  const ungroupedItems = contents.ungroupedItems.map(name);
  return changed ? { ...contents, sections, ungroupedItems } : contents;
}
