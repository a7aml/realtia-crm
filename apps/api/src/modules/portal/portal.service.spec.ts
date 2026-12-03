import { streetOnly } from './portal.service.js';

describe('streetOnly', () => {
  it('never shows a unit number in public', () => {
    expect(streetOnly('10 Orchard Road')).toBe('10 Orchard Road');
    expect(streetOnly('10 Orchard Road #12-03')).toBe('10 Orchard Road');
    expect(streetOnly('Blk 123 Ang Mo Kio Ave 3, #05-11A')).toBe(
      'Blk 123 Ang Mo Kio Ave 3',
    );
    expect(streetOnly('Unit 4, 8 Marina Way')).toBe('8 Marina Way');
    expect(streetOnly('Apt 2B 1 Holland Road')).toBe('1 Holland Road');
  });
});
