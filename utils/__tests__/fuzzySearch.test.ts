import { fuzzyMatchScore, sortByRelevance } from '../fuzzySearch';

describe('fuzzyMatchScore', () => {
  it('ignores accents in both the query and the text', () => {
    expect(fuzzyMatchScore('Ragù', 'ragu')).toBe(fuzzyMatchScore('Ragu', 'ragu'));
    expect(fuzzyMatchScore('Pure de maca', 'puré de maçã')).not.toBeNull();
  });

  it('does not treat an accented letter as a word break', () => {
    // "leo" starts no word in "Óleo", so this must rank below a real word match
    expect(fuzzyMatchScore('Óleo de coco', 'leo')!).toBeLessThan(
      fuzzyMatchScore('Sopa de leo', 'leo')!
    );
  });
});

describe('sortByRelevance', () => {
  it('finds accented names typed without accents', () => {
    const names = ['Arroz de pato', 'Feijão à transmontana'];

    expect(sortByRelevance(names, 'feijao', (name) => name)).toEqual(['Feijão à transmontana']);
  });
});
