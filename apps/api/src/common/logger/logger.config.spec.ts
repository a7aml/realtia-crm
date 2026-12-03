import { withoutPrivateQuery } from './logger.config.js';

describe('withoutPrivateQuery', () => {
  it('hides search text in the url and the parsed query', () => {
    const logged = withoutPrivateQuery({
      method: 'GET',
      url: '/api/search?q=Clara%20Lee&limit=5',
      query: { q: 'Clara Lee', limit: '5' },
    });
    expect(logged.url).toBe('/api/search?q=%5BREDACTED%5D&limit=5');
    expect(logged.query).toEqual({ q: '[REDACTED]', limit: '5' });
    expect(logged.method).toBe('GET');
  });

  it('hides list searches too, and leaves other requests alone', () => {
    expect(
      withoutPrivateQuery({ url: '/api/clients?search=9123&page=2' }).url,
    ).toBe('/api/clients?search=%5BREDACTED%5D&page=2');
    expect(withoutPrivateQuery({ url: '/api/deals?page=2' }).url).toBe(
      '/api/deals?page=2',
    );
    expect(withoutPrivateQuery({ url: '/health' }).url).toBe('/health');
  });
});
