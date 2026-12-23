import { nearBest } from './name-match.repository.js';

describe('nearBest', () => {
  it('keeps, per type, only the names nearly as close as the best', () => {
    const rows = [
      {
        type: 'client' as const,
        id: '1',
        label: 'Hafiz Ismail',
        similarity: 0.59,
      },
      {
        type: 'client' as const,
        id: '2',
        label: 'Rajesh Ismail',
        similarity: 0.5,
      },
      { type: 'owner' as const, id: '3', label: 'Grace Ho', similarity: 0.5 },
      {
        type: 'client' as const,
        id: '4',
        label: 'Hafiz Tan',
        similarity: 0.55,
      },
    ];
    expect(nearBest(rows).map((row) => row.label)).toEqual([
      'Hafiz Ismail',
      'Grace Ho',
      'Hafiz Tan',
    ]);
  });
});
