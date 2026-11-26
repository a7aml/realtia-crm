import { normalizePhone, phoneDigits } from './phone.js';

describe('normalizePhone', () => {
  it.each([
    ['9123 4567', '+6591234567'],
    ['+65 9123-4567', '+6591234567'],
    ['(+65) 91234567', '+6591234567'],
    ['  +65 9123 4567  ', '+6591234567'],
    ['+60 12-345 6789', '+60123456789'],
  ])('normalizes %j to %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(['12', 'not a phone', '+65 1234', ''])('refuses %j', (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});

describe('phoneDigits', () => {
  it('keeps only digits', () => {
    expect(phoneDigits('+65 9123-45')).toBe('65912345');
  });
});
