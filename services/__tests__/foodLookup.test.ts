import { searchOFFFoods } from '../foodLookup';

const fetchMock = jest.fn();

// The search rate limiter waits between requests, so advance past it
const search = async (...args: Parameters<typeof searchOFFFoods>) => {
  const result = searchOFFFoods(...args);
  await jest.runAllTimersAsync();
  return result;
};

const requestedQuery = () =>
  new URL(fetchMock.mock.calls[0][0]).searchParams.get('q');

describe('searchOFFFoods', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ hits: [] }) });
    global.fetch = fetchMock;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('filters by the countries field for a region', async () => {
    await search('apple', 'en:portugal');
    expect(requestedQuery()).toBe('apple AND countries:"en:portugal"');
  });

  it('applies no country filter worldwide', async () => {
    await search('apple', 'WORLD');
    expect(requestedQuery()).toBe('apple');
  });

  it('removes query syntax from the search text', async () => {
    await search('oat milk: "barista" (1L)', 'WORLD');
    expect(requestedQuery()).toBe('oat milk barista 1L');
  });

  it('maps a search hit to a food item', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        hits: [
          {
            code: '123',
            product_name: 'Hazelnut Spread',
            brands: ['xx:Ferrero'],
            nutriments: { 'energy-kcal_100g': 539 },
            environmental_score_grade: 'D',
            allergens: ['en:milk', 'en:nuts'],
          },
        ],
      }),
    });

    const [food] = await search('hazelnut');

    expect(food).toMatchObject({
      id: '123',
      brandName: 'Ferrero',
      calories: 539,
      ecoScore: 'd',
      allergens: 'milk, nuts',
    });
  });
});
