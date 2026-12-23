import type { GrammarCatalog, GrammarCatalogAtom } from '@/features/content/types';

const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** `-1` for no level or one outside the scale. */
function rank(level: string | undefined | null): number {
  return CEFR.indexOf((level ?? '').toUpperCase());
}

/** How many steps the atom's level is above the material's; 0 when either is unknown or lower. */
export function stepsAbove(atomLevel: string | undefined, materialLevel: string | undefined) {
  const atom = rank(atomLevel);
  const material = rank(materialLevel);
  return atom < 0 || material < 0 ? 0 : Math.max(0, atom - material);
}

export function catalogAtomsById(
  catalog: GrammarCatalog | undefined,
): Map<string, GrammarCatalogAtom> {
  return new Map(
    (catalog?.topics ?? []).flatMap((topic) => topic.atoms.map((atom) => [atom.atomId, atom])),
  );
}

/** `nb:passive.s-form` → `passive-s-form`, a key a course atom may carry. */
export function courseKeyOf(catalogAtomId: string): string {
  return catalogAtomId.slice(catalogAtomId.indexOf(':') + 1).replace(/\./g, '-');
}
