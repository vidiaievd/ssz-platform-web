import { describe, expect, it, vi } from 'vitest';

// The learning barrel reaches the app's navigation, which the unit runner cannot load.
vi.mock('@/lib/i18n/navigation', () => ({ Link: () => null }));

const { parseDialogueLine } = await import('./dialogue-line');

const word = (markdown: string, text: string, id: string) => {
  const start = markdown.indexOf(text);
  return { start, end: start + text.length, vocabularyItemId: id };
};

const marked = (markdown: string, words: ReturnType<typeof word>[]) =>
  parseDialogueLine(markdown, words)!
    .segments.filter((s) => s.itemId !== null)
    .map((s) => [s.text, s.itemId]);

describe('parseDialogueLine', () => {
  it('reads the speaker without the stage direction', () => {
    const line = parseDialogueLine('**Sara (lavt):** Ja.', []);
    expect(line?.speaker).toBe('Sara');
    expect(line?.text).toBe('Ja.');
  });

  it('places both pieces of a split phrase on one item', () => {
    const md = '**Sara:** Du ser ganske trist ut.';
    expect(marked(md, [word(md, 'ser', 'w1'), word(md, 'ut', 'w1')])).toEqual([
      ['ser', 'w1'],
      ['ut', 'w1'],
    ]);
  });

  it('keeps a word in place after emphasis before it', () => {
    const md = '**Sara:** *Å*, så trist.';
    expect(marked(md, [word(md, 'trist', 'w1')])).toEqual([['trist', 'w1']]);
  });

  it('leaves a word unmarked when its place is not in the line', () => {
    expect(marked('**Sara:** Bra!', [{ start: 0, end: 4, vocabularyItemId: 'w1' }])).toEqual([]);
  });

  it('is not a line for a remark or an instruction', () => {
    expect(parseDialogueLine('*Ingrid sover.*', [])).toBeNull();
    expect(parseDialogueLine('Послухайте ще раз.', [])).toBeNull();
  });
});
