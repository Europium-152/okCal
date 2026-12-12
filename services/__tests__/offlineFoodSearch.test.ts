import { searchOfflineFoods } from '../offlineFoodSearch';

describe('searchOfflineFoods', () => {
  it('searches the Italian database when selected', () => {
    const [first] = searchOfflineFoods('farro perlato, crudo', 'IT');

    expect(first).toEqual({
      description: 'Farro perlato, crudo',
      energy: 353,
      fat: 2.4,
      carb: 69.3,
      protein: 14.6,
    });
  });

  it('has accented Italian names spelled correctly', () => {
    const names = searchOfflineFoods('ragù alla bolognese', 'IT').map((food) => food.description);

    expect(names).toContain('Pasta al ragù alla bolognese');
  });

  it('ignores accents in both the search and the food names', () => {
    const names = (query: string, database: 'IT' | 'PT') =>
      searchOfflineFoods(query, database).map((food) => food.description);

    expect(names('pasta ragu', 'IT')).toContain('Pasta al ragù alla bolognese');
    expect(names('OLEO de coco', 'PT')).toContain('Óleo de coco');
    expect(names('óleo de côco', 'PT')).toContain('Óleo de coco');
  });

  it('does not mix databases', () => {
    expect(searchOfflineFoods('farro perlato', 'US')).toEqual([]);
  });
});
